import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CURRENCIES, FILE_ACCEPT, MAX_FILE_BYTES, SPEND_ERROR, actionsFor, expenseInput, fileRequest, formatMoney, minorToDecimal, parseMinor, spendFailure, verifiedMime, xmlLooksSafe} from '../lib/expenses/policy.ts';
import {P, employeeDb, failure, migration, realPostgres, rollback, uid} from './helpers/employee-modules-db.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const MIGRATIONS = ['20261226103000_expenses.sql'];
const CAT = uid(700), SHA = c => c.repeat(64);
const SEED = org => `select public.expense_ensure_defaults('${org}');`;
const data = (o = {}) => `'${JSON.stringify({concept: 'Taxi al cliente', category_id: CAT, spent_on: '2026-12-01', amount_minor: 12550, currency: 'MXN', merchant: 'Taxi', note: null, trip_id: null, ...o})}'::jsonb`;
const save = (who, key, o, org = P.orgA) => `select public.expense_save('${org}','${who}',null,null,'${uid(key)}',${data(o)}) v`;
const edit = (who, id, version, o, org = P.orgA) => `select public.expense_save('${org}','${who}','${id}',${version},null,${data(o)}) v`;
const move = (who, id, version, action, reason = null, org = P.orgA) => `select public.expense_transition('${org}','${who}','${id}',${version},'${action}',${reason ? `'${reason}'` : 'null'}) v`;
const pend = (who, id, key, org = P.orgA) => `insert into public.spend_pending_uploads(id,organization_id,user_id,target,target_id,object_path,filename,declared_mime,declared_size) values('${uid(key)}','${org}','${who}','EXPENSE','${id}','${org}/${who}/${uid(key)}','r.pdf','application/pdf',10)`;
const attach = (who, key, sha, org = P.orgA) => `select public.expense_receipt_add('${org}','${who}','${uid(key)}','application/pdf',10,'${sha}') v`;
const category = `insert into public.expense_categories(id,organization_id,name) values('${CAT}','${P.orgA}','Prueba');`;
async function db() {
  const d = await employeeDb(MIGRATIONS); await d.exec(category);
  const v = async q => (await d.query(q)).rows[0].v;
  return Object.assign(d, {v, row: async id => (await d.query(`select * from public.expenses where id='${id}'`)).rows[0]});
}

test('montos: enteros exactos, sin decimales flotantes y sin adivinar formatos ambiguos', () => {
  assert.equal(parseMinor('1,234.50', 'MXN'), 123450); assert.equal(parseMinor('0.29', 'USD'), 29); assert.equal(parseMinor('1.1', 'MXN'), 110);
  assert.equal(parseMinor('1500', 'JPY'), 1500); assert.equal(parseMinor('1500.5', 'JPY'), null);
  assert.equal(parseMinor('9999999999.99', 'MXN'), 999999999999); assert.equal(parseMinor('10000000000', 'MXN'), null);
  for (const bad of ['', '0', '-5', '1.234,56', '1,5', '50.000', '12,34', '1e3', 'NaN', '$100', ' ', '1.', '٣', 12.5, null]) assert.equal(parseMinor(bad, 'MXN'), null, String(bad));
  assert.equal(minorToDecimal(5, 'MXN'), '0.05'); assert.equal(minorToDecimal('90071992547409931', 'MXN'), '900719925474099.31', 'exacto arriba de 2^53');
  assert.equal(minorToDecimal(1500, 'JPY'), '1500'); assert.equal(minorToDecimal(-1205, 'USD'), '-12.05');
  assert.equal(formatMoney(123450, 'MXN'), 'MXN 1,234.50'); assert.equal(formatMoney('90071992547409931', 'USD'), 'USD 900,719,925,474,099.31');
  assert.ok(Object.values(CURRENCIES).every(n => n === 0 || n === 2));
});

test('formulario: campos obligatorios, fecha no futura y opcionales vacíos', () => {
  const ok = {concept: ' Comida  con cliente ', categoryId: CAT, spentOn: '2026-12-01', amount: '250', currency: 'MXN', merchant: ' ', note: ''};
  const out = expenseInput(ok, '2026-12-26');
  assert.deepEqual(out, {concept: 'Comida con cliente', category_id: CAT, spent_on: '2026-12-01', amount_minor: 25000, currency: 'MXN', merchant: null, note: null, trip_id: null});
  for (const [patch, error] of [[{concept: 'ab'}, 'EXPENSE_CONCEPT'], [{categoryId: 'x'}, 'EXPENSE_CATEGORY'], [{spentOn: '2026-12-28'}, 'EXPENSE_DATE'], [{spentOn: '2026-02-30'}, 'EXPENSE_DATE'], [{currency: 'BTC'}, 'EXPENSE_CURRENCY'], [{currency: 'toString'}, 'EXPENSE_CURRENCY'],
    [{amount: '12,5'}, 'EXPENSE_AMOUNT'], [{note: 'x'.repeat(501)}, 'EXPENSE_NOTE'], [{merchant: 'x'.repeat(121)}, 'EXPENSE_MERCHANT'], [{tripId: 'x'}, 'EXPENSE_TRIP']]) assert.equal(expenseInput({...ok, ...patch}, '2026-12-26').error, error);
});

test('acciones por persona y estado', () => {
  assert.deepEqual(actionsFor('SUBMITTED', {isOwner: false, canDecide: true}), ['approve', 'return', 'reject']);
  assert.deepEqual(actionsFor('SUBMITTED', {isOwner: true, canDecide: true}), ['cancel'], 'ni siendo admin decide lo propio');
  for (const s of ['APPROVED', 'REJECTED', 'CANCELLED']) assert.deepEqual([actionsFor(s, {isOwner: true, canDecide: true}), actionsFor(s, {isOwner: false, canDecide: true})], [[], []]);
  assert.deepEqual(spendFailure('EXPENSE_SELF_APPROVAL'), {error: 'EXPENSE_SELF_APPROVAL', status: 403});
  assert.deepEqual(spendFailure('relation secreta no existe'), {error: 'UNAVAILABLE', status: 503});
  assert.deepEqual(spendFailure('duplicate key … expense_categories_name_key'), {error: 'EXPENSE_CATEGORY_EXISTS', status: 409});
});

test('archivos: contenido real, tamaño y XML como dato no confiable', () => {
  const b = s => new TextEncoder().encode(s), pdf = b('%PDF-1.7 x'), png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
  assert.equal(verifiedMime(pdf, 'a.pdf'), 'application/pdf'); assert.equal(verifiedMime(png, 'a.png'), 'image/png');
  assert.equal(verifiedMime(new Uint8Array([0xff, 0xd8, 0xff, 1]), 'foto.JPG'), 'image/jpeg');
  assert.equal(verifiedMime(b('MZ ejecutable'), 'a.pdf'), null, 'archivo falso'); assert.equal(verifiedMime(png, 'a.pdf'), null, 'extensión distinta');
  assert.equal(verifiedMime(new Uint8Array([0x50, 0x4b, 3, 4]), 'a.docx'), null, 'Word no se admite aquí');
  assert.equal(fileRequest('r.pdf', MAX_FILE_BYTES + 1).error, 'FILE_TOO_LARGE'); assert.equal(fileRequest('r.pdf', 0).error, 'EMPTY_FILE');
  for (const n of ['r.exe', 'r.svg', 'r.html', 'r.docx', 'r', 'r.constructor']) assert.equal(fileRequest(n, 10).error, 'UNSUPPORTED_FILE', n);
  assert.equal(fileRequest('../../x.xml', 10).filename, 'x.xml'); assert.ok(FILE_ACCEPT.includes('.xml'));
  const cfdi = '\ufeff<?xml version="1.0" encoding="UTF-8"?>\n<!-- c --><cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Total="10"><cfdi:Emisor Nombre="Ñandú"/></cfdi:Comprobante>\n';
  assert.equal(xmlLooksSafe(b(cfdi)), true); assert.equal(xmlLooksSafe(b('<a/>')), true); assert.equal(xmlLooksSafe(b('<a>1</a ><!-- fin -->')), true);
  for (const [why, bad] of Object.entries({
    xxe: '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>', bomba: '<!doctype lolz><lolz/>', estilo: '<?xml-stylesheet href="x.xsl"?><a/>',
    codificacion: '<?xml version="1.0" encoding="UTF-16"?><a/>', html: '<html><body/></html>', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>', script: '<a><script>1</script></a>',
    xhtml: '<a xmlns:h="http://www.w3.org/1999/xhtml"><h:b/></a>', texto: 'hola', vacio: '  ', cortado: '<a><b></b>', cola: '<a></a><b></b>', comentario: '<!-- <a></a>', nulo: '<a>\u0000</a>'}))
    assert.equal(xmlLooksSafe(b(bad)), false, why);
  assert.equal(xmlLooksSafe(new Uint8Array([0xff, 0xfe, 0x3c, 0, 0x61, 0])), false, 'UTF-16'); assert.equal(xmlLooksSafe(new Uint8Array([0x3c, 0x61, 0xc3, 0x28])), false, 'UTF-8 inválido');
  const t = performance.now(); xmlLooksSafe(b('<!--a-->'.repeat(500_000) + 'x')); assert.ok(performance.now() - t < 2000, 'sin retroceso exponencial');
});

test('SQL: ciclo completo, versión y doble envío', async () => {
  const d = await db();
  const a = await d.v(save(P.ana, 1)); assert.equal(a.created, true);
  assert.deepEqual(await d.v(save(P.ana, 1)), {id: a.id, version: 1, created: false}, 'doble clic al crear');
  assert.equal((await d.v(edit(P.ana, a.id, 1, {amount_minor: 200}))).version, 2);
  assert.match(await failure(d.query(edit(P.ana, a.id, 1, {amount_minor: 300}))), /EXPENSE_STALE/);
  assert.equal((await d.v(edit(P.ana, a.id, 2, {amount_minor: 200}))).version, 2, 'guardar sin cambios no crea versión');
  assert.match(await failure(d.query(move(P.ana, a.id, 2, 'cancel'))), /INVALID_TRANSITION/, 'un borrador se borra, no se cancela');
  assert.deepEqual(await d.v(move(P.ana, a.id, 2, 'submit')), {version: 3, changed: true, status: 'SUBMITTED'});
  assert.equal((await d.v(move(P.ana, a.id, 2, 'submit'))).changed, false, 'doble clic al enviar');
  assert.match(await failure(d.query(edit(P.ana, a.id, 3, {amount_minor: 1}))), /NOT_EDITABLE/);
  assert.match(await failure(d.query(move(P.lead, a.id, 3, 'return'))), /REASON_REQUIRED/);
  assert.match(await failure(d.query(move(P.lead, a.id, 2, 'approve'))), /STALE/);
  await d.v(move(P.lead, a.id, 3, 'return', 'Falta el recibo'));
  let r = await d.row(a.id); assert.equal(r.decision_reason, 'Falta el recibo'); assert.equal(r.decided_by, P.lead);
  await d.v(edit(P.ana, a.id, 4, {note: 'Listo'})); await d.v(move(P.ana, a.id, 5, 'submit'));
  r = await d.row(a.id); assert.equal(r.decided_by, null);
  assert.deepEqual(await d.v(move(P.lead, a.id, 6, 'approve')), {version: 7, changed: true, status: 'APPROVED'});
  assert.equal((await d.v(move(P.lead, a.id, 6, 'approve'))).changed, false, 'doble clic al aprobar');
  for (const q of [edit(P.ana, a.id, 7, {}), move(P.ana, a.id, 7, 'cancel'), move(P.lead, a.id, 7, 'reject', 'Me arrepentí'), move(P.admin, a.id, 7, 'return', 'Me arrepentí')])
    assert.match(await failure(d.query(q)), /NOT_EDITABLE|INVALID_TRANSITION/);
  assert.match(await failure(d.exec(`update public.expenses set amount_minor=1,version=version+1 where id='${a.id}'`)), /NOT_EDITABLE/, 'ni el servidor edita lo aprobado');
  assert.match(await failure(d.exec(`delete from public.expenses where id='${a.id}'`)), /NOT_EDITABLE/);
  const ev = (await d.query('select action,actor_id,reason from public.expense_events order by id')).rows;
  assert.deepEqual(ev.map(e => e.action), ['CREATED', 'UPDATED', 'SUBMITTED', 'RETURNED', 'UPDATED', 'SUBMITTED', 'APPROVED'], 'los dobles clics no duplican la bitácora');
  assert.equal(ev[3].reason, 'Falta el recibo');
  for (const q of ["update public.expense_events set reason='x'", 'delete from public.expense_events', 'truncate public.expense_events']) assert.match(await failure(d.exec(q)), /permission denied|APPEND_ONLY/);
  const c = await d.v(save(P.ana, 2)); await d.v(move(P.ana, c.id, 1, 'submit')); await d.v(move(P.ana, c.id, 2, 'cancel'));
  assert.match(await failure(d.query(move(P.lead, c.id, 3, 'approve'))), /INVALID_TRANSITION/);
  await d.close();
});

test('SQL: aislamiento entre empresas, líder fuera del equipo y autoaprobación', async () => {
  const d = await db();
  const a = await d.v(save(P.ana, 1));
  assert.match(await failure(d.query(move(P.lead, a.id, 1, 'approve'))), /NOT_FOUND/, 'borrador ajeno invisible');
  await d.v(move(P.ana, a.id, 1, 'submit'));
  for (const [who, org] of [[P.other, P.orgA], [P.beto, P.orgA], [P.gone, P.orgA], [P.ownerB, P.orgB], [P.ownerB, P.orgA], [P.owner, P.orgB]])
    assert.match(await failure(d.query(move(who, a.id, 2, 'approve', null, org))), /NOT_FOUND/, who);
  for (const q of [edit(P.beto, a.id, 2, {}), edit(P.admin, a.id, 2, {}), move(P.admin, a.id, 2, 'cancel')]) assert.match(await failure(d.query(q)), /NOT_FOUND/, 'solo la persona edita o cancela lo suyo');
  // Nadie decide lo propio, tampoco líder, admin ni dueña
  for (const who of [P.lead, P.admin, P.owner]) {
    const own = await d.v(save(who, 5)); await d.v(move(who, own.id, 1, 'submit'));
    assert.match(await failure(d.query(move(who, own.id, 2, 'approve'))), /SELF_APPROVAL/);
  }
  assert.match(await failure(d.exec(`update public.expenses set status='APPROVED',version=version+1,decided_by=user_id,decided_at=now() where id='${a.id}'`)), /check|violates/i);
  // Le toca a: líder; sin líder o con líder inválido → admins; nunca a quien pide
  const turn = async who => (await d.query(`select public.spend_approvers('${P.orgA}','${who}') u`)).rows.map(r => r.u).sort();
  assert.deepEqual(await turn(P.ana), [P.lead]); assert.deepEqual(await turn(P.solo), [P.owner, P.admin].sort()); assert.deepEqual(await turn(P.owner), [P.admin]);
  await d.exec('reset role'); await d.exec(`update public.organization_memberships set reports_to='${P.ana}' where user_id='${P.ana}'; update public.organization_memberships set reports_to='${P.solo}' where user_id='${P.beto}'`); await d.exec('set role service_role');
  assert.deepEqual(await turn(P.ana), [P.owner, P.admin].sort(), 'es su propio líder'); assert.deepEqual(await turn(P.beto), [P.owner, P.admin].sort(), 'su líder no tiene rol para aprobar');
  assert.match(await failure(d.query(move(P.lead, a.id, 2, 'approve'))), /NOT_FOUND/, 'dejó de ser su líder');
  assert.equal((await d.v(move(P.admin, a.id, 2, 'approve'))).changed, true);
  // Única administradora: no hay quién apruebe
  const cat = uid(701); await d.exec(`insert into public.expense_categories(id,organization_id,name) values('${cat}','${P.orgB}','Cat B')`);
  
  const b = await d.v(save(P.ownerB, 9, {category_id: cat}, P.orgB));
  assert.match(await failure(d.query(move(P.ownerB, b.id, 1, 'submit', null, P.orgB))), /NO_APPROVER/);
  assert.match(await failure(d.query(save(P.bruno, 10, {}, P.orgB))), /EXPENSE_CATEGORY/, 'categoría de otra empresa');
  assert.match(await failure(d.query(save(P.ana, 11, {trip_id: uid(1)}))), /expenses_trip_disabled/);
  for (const role of ['anon', 'authenticated']) {
    await d.exec('set role ' + role);
    for (const t of ['expenses', 'expense_receipts', 'expense_events', 'expense_settings', 'expense_categories', 'spend_pending_uploads']) assert.match(await failure(d.query('select 1 from public.' + t)), /permission denied/, t);
    assert.match(await failure(d.query(save(P.ana, 12))), /permission denied/); await d.exec('set role service_role');
  }
  await d.close();
});

test('SQL: recibos, recibo obligatorio, borrado de borrador, categorías y totales por moneda', async () => {
  const d = await db();
  await d.exec(SEED(P.orgA) + SEED(P.orgA));
  assert.equal((await d.query(`select count(*)::int n from public.expense_categories where organization_id='${P.orgA}'`)).rows[0].n, 8);
  const cfg = (who, action, {cat = null, name = null, flag = null} = {}, org = P.orgA) => `select public.expense_configure('${org}','${who}','${action}',${cat ? `'${cat}'` : 'null'},${name ? `'${name}'` : 'null'},${flag})`;
  for (const who of [P.lead, P.ana, P.ownerB]) assert.match(await failure(d.query(cfg(who, 'receipt_required', {flag: true}))), /NOT_FOUND/);
  await d.query(cfg(P.admin, 'receipt_required', {flag: true}));
  const a = await d.v(save(P.ana, 1));
  assert.match(await failure(d.query(move(P.ana, a.id, 1, 'submit'))), /RECEIPT_REQUIRED/);
  await d.exec(pend(P.ana, a.id, 101)); assert.match(await failure(d.query(attach(P.beto, 101, SHA('a')))), /NOT_FOUND/);
  await d.v(attach(P.ana, 101, SHA('a')));
  await d.exec(pend(P.ana, a.id, 102)); assert.match(await failure(d.query(attach(P.ana, 102, SHA('a')))), /RECEIPT_REPEATED/);
  for (let i = 2; i <= 10; i++) { await d.exec(pend(P.ana, a.id, 100 + i + 1)); await d.v(attach(P.ana, 100 + i + 1, SHA(String(i % 10)))); }
  await d.exec(pend(P.ana, a.id, 150)); assert.match(await failure(d.query(attach(P.ana, 150, SHA('f')))), /RECEIPT_LIMIT/);
  assert.match(await failure(d.query(`select public.expense_receipt_remove('${P.orgA}','${P.lead}','${uid(101)}')`)), /NOT_FOUND/);
  await d.v(move(P.ana, a.id, 1, 'submit'));
  assert.match(await failure(d.query(`select public.expense_receipt_remove('${P.orgA}','${P.ana}','${uid(101)}')`)), /NOT_EDITABLE/);
  assert.match(await failure(d.query(attach(P.ana, 150, SHA('f')))), /NOT_EDITABLE/, 'subida que termina después de enviar');
  assert.match(await failure(d.query(`select public.expense_delete_draft('${P.orgA}','${P.ana}','${a.id}')`)), /INVALID_TRANSITION/);
  // Borrador: se borra con sus recibos y queda en la bitácora
  const b = await d.v(save(P.ana, 2)); await d.exec(pend(P.ana, b.id, 160)); await d.v(attach(P.ana, 160, SHA('a')));
  assert.match(await failure(d.query(`select public.expense_delete_draft('${P.orgA}','${P.beto}','${b.id}')`)), /NOT_FOUND/);
  assert.deepEqual(await d.v(`select public.expense_delete_draft('${P.orgA}','${P.ana}','${b.id}') v`), [`${P.orgA}/${P.ana}/${uid(160)}`]);
  assert.equal(await d.row(b.id), undefined);
  assert.equal((await d.query(`select count(*)::int n from public.expense_events where expense_id='${b.id}'`)).rows[0].n, 3);
  // Categorías
  await d.query(cfg(P.owner, 'category_create', {name: 'Gasolina'})); assert.match(await failure(d.query(cfg(P.owner, 'category_create', {name: 'GASOLINA'}))), /expense_categories_name_key/);
  assert.match(await failure(d.query(cfg(P.ownerB, 'category_active', {cat: CAT, flag: false}, P.orgB))), /NOT_FOUND/);
  await d.query(cfg(P.admin, 'category_active', {cat: CAT, flag: false}));
  assert.match(await failure(d.query(save(P.beto, 3))), /EXPENSE_CATEGORY/, 'categoría inactiva');
  // Totales: nunca mezclan monedas
  await d.query(cfg(P.admin, 'category_active', {cat: CAT, flag: true}));
  await d.v(save(P.beto, 4, {amount_minor: 1000, currency: 'USD'})); await d.v(save(P.beto, 5, {amount_minor: 500, currency: 'USD'})); await d.v(save(P.beto, 6, {amount_minor: 700}));
  const totals = (await d.query(`select * from public.expense_totals('${P.orgA}',array['${P.beto}']::uuid[],array['DRAFT'])`)).rows.map(r => [r.currency, Number(r.items), r.total_minor]);
  assert.deepEqual(totals, [['MXN', 1, '700'], ['USD', 2, '1500']]);
  assert.equal((await d.query(`select * from public.expense_totals('${P.orgB}',null,array['DRAFT','SUBMITTED'])`)).rows.length, 0);
  // Quitar la membresía arrastra sus gastos sin que el candado lo impida
  await d.exec('reset role'); await d.exec(`delete from public.organization_memberships where user_id='${P.ana}'`); assert.equal(await d.row(a.id), undefined);
  await d.exec(`delete from public.organizations where id='${P.orgA}'`);
  await d.close();
});

test('rollback: se detiene con gastos enviados y limpia si solo hay borradores', async () => {
  const d = await db(), sql = rollback('20261226103000_expenses.down.sql');
  const a = await d.v(save(P.ana, 1)); await d.v(move(P.ana, a.id, 1, 'submit')); await d.exec('reset role');
  assert.match(await failure(d.exec(sql)), /EXPENSES_IN_USE/); await d.close();
  const c = await db(); await c.exec('reset role'); await c.exec(sql); await c.exec('delete from storage.buckets'); await c.exec(migration(MIGRATIONS[0])); await c.close();
});

test('carrera real: aprobar y rechazar, enviar dos veces y cancelar contra aprobar dejan una sola decisión', async t => {
  const pg = realPostgres(MIGRATIONS);
  if (!pg) return t.skip('PostgreSQL no está instalado en este equipo');
  const as = q => `set role service_role;${q};`;
  try {
    await pg.setup(); assert.ok((await pg.run(as(category))).ok);
    const made = await pg.all(Array(6).fill(as(save(P.ana, 1)))); assert.equal(new Set(made.map(r => JSON.parse(r.out).id)).size, 1, 'un solo gasto');
    for (let i = 10; i < 16; i++) {
      const id = JSON.parse((await pg.run(as(save(P.ana, i)))).out).id;
      const sent = await pg.all([as(move(P.ana, id, 1, 'submit')), as(move(P.ana, id, 1, 'submit'))]);
      assert.equal(sent.filter(r => r.ok && JSON.parse(r.out).changed).length, 1); assert.ok(sent.every(r => r.ok));
      const r = await pg.all([as(move(P.lead, id, 2, 'approve')), as(move(P.admin, id, 2, 'reject', 'No corresponde')), as(move(P.ana, id, 2, 'cancel'))]);
      assert.equal(r.filter(x => x.ok).length, 1); assert.ok(r.filter(x => !x.ok).every(x => /INVALID_TRANSITION|STALE/.test(x.err)));
      assert.equal((await pg.run(`select count(*) from public.expense_events where expense_id='${id}'`)).out, '3');
    }
  } finally { pg.stop(); }
});

test('contratos: sesión, sin dinero ni nómina, avisos sin montos y bucket privado', () => {
  const sql = migration(MIGRATIONS[0]), server = read('lib/expenses/server.ts'), files = read('lib/expenses/files.ts');
  assert.doesNotMatch(sql.replace(/^--.*$/gm, '') + server + files, /tt_payroll|stripe|reimburs|payout|bank_/i);
  assert.match(sql, /'expense-receipts', 'expense-receipts', false, 10485760/);
  for (const m of server.matchAll(/title: "([^"]+)"/g)) assert.doesNotMatch(m[1], /\d|\$/);
  assert.match(files, /download: filename/); assert.match(files, /createHash\("sha256"\)/);
  for (const r of ['app/api/v1/expenses/route.ts', 'app/api/v1/expenses/settings/route.ts', 'app/api/v1/expenses/receipts/route.ts']) { assert.match(read(r), /mutating: true/); assert.doesNotMatch(read(r), /userId|body\.user/); }
  assert.ok(Object.values(SPEND_ERROR).every(Boolean));
});
