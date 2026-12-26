import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spendFailure} from '../lib/expenses/policy.ts';
import {budgetLines, instantToLocal, isTimeZone, itemInput, localToInstant, tripInput} from '../lib/trips/policy.ts';
import {P, employeeDb, failure, migration, realPostgres, rollback, uid} from './helpers/employee-modules-db.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const MIGRATIONS = ['20261226103000_expenses.sql', '20261226104000_trips.sql'];
const CAT = uid(700), q = v => v === null ? 'null' : `'${v}'`, json = o => `'${JSON.stringify(o)}'::jsonb`;
const TRIP = {destination: 'Monterrey', purpose: 'Visita a cliente', starts_on: '2027-01-12', ends_on: '2027-01-15', budget_minor: 1200000, currency: 'MXN'};
const save = (who, key, o, org = P.orgA) => `select public.trip_save('${org}','${who}',null,null,'${uid(key)}',${json({...TRIP, ...o})}) v`;
const edit = (who, id, version, o, org = P.orgA) => `select public.trip_save('${org}','${who}','${id}',${version},null,${json({...TRIP, ...o})}) v`;
const move = (who, id, version, action, reason = null, org = P.orgA) => `select public.trip_transition('${org}','${who}','${id}',${version},'${action}',${q(reason)}) v`;
const ITEM = {kind: 'FLIGHT', provider: 'Aerolínea', confirmation_code: 'ABC123', starts_at: '2027-01-12T13:00:00Z', starts_tz: 'America/Mexico_City', ends_at: '2027-01-12T14:30:00Z', ends_tz: 'America/Monterrey', cost_minor: 350000, currency: 'MXN', note: null};
const item = (who, trip, key, o, org = P.orgA) => `select public.trip_item_save('${org}','${who}','${trip}',null,null,'${uid(key)}',${json({...ITEM, ...o})}) v`;
const expense = (who, key, trip, o) => `select public.expense_save('${P.orgA}','${who}',null,null,'${uid(key)}',${json({concept: 'Comida', category_id: CAT, spent_on: '2026-12-01', amount_minor: 1000, currency: 'MXN', merchant: null, note: null, trip_id: trip, ...o})}) v`;
const category = `insert into public.expense_categories(id,organization_id,name) values('${CAT}','${P.orgA}','Prueba');`;
async function db() {
  const d = await employeeDb(MIGRATIONS); await d.exec(category);
  const v = async s => (await d.query(s)).rows[0].v;
  const approved = async (who, key) => { const t = await v(save(who, key)); await v(move(who, t.id, 1, 'submit')); await v(move(P.admin, t.id, 2, 'approve')); return t.id; };
  return Object.assign(d, {v, approved, row: async id => (await d.query(`select *, starts_on::text s from public.trips where id='${id}'`)).rows[0]});
}

test('solicitud: campos, fechas y presupuesto en unidades menores', () => {
  const ok = {destination: ' Ciudad  Juárez ', purpose: 'Auditoría anual', startsOn: '2027-01-12', endsOn: '2027-01-12', budget: '12,000.50', currency: 'MXN'};
  assert.deepEqual(tripInput(ok), {destination: 'Ciudad Juárez', purpose: 'Auditoría anual', starts_on: '2027-01-12', ends_on: '2027-01-12', budget_minor: 1200050, currency: 'MXN'});
  for (const [patch, error] of [[{destination: 'x'}, 'TRIP_DESTINATION'], [{purpose: 'abc'}, 'TRIP_PURPOSE'], [{endsOn: '2027-01-11'}, 'TRIP_DATES'], [{endsOn: '2028-02-12'}, 'TRIP_DATES'], [{startsOn: '2027-02-30'}, 'TRIP_DATES'], [{currency: 'XXX'}, 'EXPENSE_CURRENCY'], [{budget: '0'}, 'TRIP_BUDGET'], [{budget: '12.000,00'}, 'TRIP_BUDGET']])
    assert.equal(tripInput({...ok, ...patch}).error, error);
  assert.deepEqual(spendFailure('TRIP_STALE'), {error: 'EXPENSE_STALE', status: 409}); assert.deepEqual(spendFailure('TRIP_SELF_APPROVAL'), {error: 'EXPENSE_SELF_APPROVAL', status: 403});
  assert.equal(spendFailure('TRIP_FILE_EXISTS').error, 'TRIP_FILE_EXISTS'); assert.equal(spendFailure('TRIP_NOT_FOUND').status, 404);
});

test('itinerario: hora del lugar con su zona, ida y vuelta exacta', () => {
  assert.equal(localToInstant('2027-01-12T07:00', 'America/Mexico_City'), '2027-01-12T13:00:00.000Z'); assert.equal(localToInstant('2027-07-12T07:00', 'Europe/Madrid'), '2027-07-12T05:00:00.000Z', 'horario de verano');
  assert.equal(instantToLocal('2027-07-12T05:00:00+00:00', 'Europe/Madrid'), '2027-07-12T07:00');
  for (const [a, b] of [['2027-02-30T07:00', 'Europe/Madrid'], ['2027-01-12T25:00', 'Europe/Madrid'], ['2027-01-12', 'Europe/Madrid'], ['2027-01-12T07:00', 'Marte/Base'], ['2027-01-12T07:00', '']]) assert.equal(localToInstant(a, b), null);
  assert.equal(isTimeZone('America/Tijuana'), true); assert.equal(isTimeZone("x'; drop"), false);
  const ok = {kind: 'FLIGHT', provider: 'Aerolínea', code: '', startsAt: '2027-01-12T23:00', startsTz: 'Asia/Tokyo', endsAt: '2027-01-12T17:00', endsTz: 'America/Los_Angeles', cost: '', currency: 'MXN', note: ''};
  const out = itemInput(ok); assert.equal(out.error, undefined, 'llega «antes» en hora local pero después en tiempo real'); assert.equal(out.cost_minor, null); assert.equal(out.currency, null);
  assert.equal(itemInput({...ok, endsTz: 'Asia/Tokyo'}).error, 'TRIP_TIMES'); assert.equal(itemInput({...ok, cost: 'x'}).error, 'TRIP_COST'); assert.equal(itemInput({...ok, cost: '0'}).cost_minor, 0); assert.equal(itemInput({...ok, provider: ''}).error, 'TRIP_PROVIDER');
  assert.equal(itemInput({...ok, endsAt: ''}).ends_tz, null);
});

test('presupuesto contra gasto: por moneda y sin mezclar', () => {
  const lines = budgetLines({minor: 1000, currency: 'MXN'}, [{currency: 'USD', status: 'APPROVED', items: 1, total_minor: '99999'}, {currency: 'MXN', status: 'APPROVED', items: 1, total_minor: '1200'}, {currency: 'MXN', status: 'SUBMITTED', items: 1, total_minor: '50'}, {currency: 'MXN', status: 'DRAFT', items: 1, total_minor: '7'}]);
  assert.deepEqual(lines, [{currency: 'MXN', budget: '1000', approved: '1200', submitted: '50', pending: '7', difference: '-200', over: true}, {currency: 'USD', budget: null, approved: '99999', submitted: '0', pending: '0', difference: null, over: false}]);
  assert.equal(budgetLines({minor: 1000, currency: 'MXN'}, [])[0].difference, '1000');
});

test('SQL: ciclo, doble envío, transiciones inválidas y regreso a aprobación', async () => {
  const d = await db();
  const a = await d.v(save(P.ana, 1)); assert.equal((await d.v(save(P.ana, 1))).id, a.id, 'doble clic al crear');
  assert.match(await failure(d.query(move(P.ana, a.id, 1, 'cancel'))), /INVALID_TRANSITION/);
  assert.equal((await d.v(move(P.ana, a.id, 1, 'submit'))).changed, true); assert.equal((await d.v(move(P.ana, a.id, 1, 'submit'))).changed, false);
  assert.match(await failure(d.query(edit(P.ana, a.id, 2, {budget_minor: 1}))), /NOT_EDITABLE/);
  assert.match(await failure(d.query(move(P.lead, a.id, 2, 'reject'))), /REASON_REQUIRED/);
  await d.v(move(P.lead, a.id, 2, 'return', 'Ajusta las fechas')); assert.equal((await d.v(edit(P.ana, a.id, 3, {ends_on: '2027-01-14'}))).reapproval, false);
  await d.v(move(P.ana, a.id, 4, 'submit')); await d.v(move(P.lead, a.id, 5, 'approve')); assert.equal((await d.v(move(P.lead, a.id, 5, 'approve'))).changed, false);
  assert.match(await failure(d.query(move(P.ana, a.id, 6, 'cancel'))), /INVALID_TRANSITION/);
  // Ajustar solo el motivo conserva la aprobación
  assert.deepEqual(await d.v(edit(P.ana, a.id, 6, {ends_on: '2027-01-14', purpose: 'Visita a dos clientes'})), {id: a.id, version: 7, status: 'APPROVED', reapproval: false});
  assert.equal((await d.v(edit(P.ana, a.id, 7, {ends_on: '2027-01-14', purpose: 'Visita a dos clientes'}))).version, 7, 'sin cambios no pasa nada');
  let version = 7, now = {ends_on: '2027-01-14', purpose: 'Visita a dos clientes'};
  for (const patch of [{destination: 'Saltillo'}, {starts_on: '2027-01-11'}, {ends_on: '2027-01-13'}, {budget_minor: 1}, {currency: 'USD'}]) {
    now = {...now, ...patch};
    const r = await d.v(edit(P.ana, a.id, version, now)); assert.equal(r.reapproval, true, JSON.stringify(patch)); assert.equal(r.status, 'SUBMITTED');
    const row = await d.row(a.id); assert.equal(row.decided_by, null);
    assert.match(await failure(d.query(edit(P.ana, a.id, r.version, {}))), /NOT_EDITABLE/);
    version = (await d.v(move(P.lead, a.id, r.version, 'approve'))).version;
  }
  assert.match(await failure(d.exec(`update public.trips set budget_minor=5,version=version+1 where id='${a.id}'`)), /INVALID_TRANSITION/, 'ni el servidor cambia lo aprobado en silencio');
  assert.match(await failure(d.exec(`delete from public.trips where id='${a.id}'`)), /NOT_EDITABLE/);
  assert.equal((await d.query(`select count(*)::int n from public.trip_events where action='REAPPROVAL'`)).rows[0].n, 5);
  for (const s of ["update public.trip_events set reason='x'", 'delete from public.trip_events', 'truncate public.trip_events']) assert.match(await failure(d.exec(s)), /permission denied|APPEND_ONLY/);
  await d.close();
});

test('SQL: aislamiento entre empresas, líder fuera del equipo y autoaprobación', async () => {
  const d = await db(), a = await d.v(save(P.ana, 1));
  assert.match(await failure(d.query(move(P.lead, a.id, 1, 'approve'))), /NOT_FOUND/, 'borrador ajeno');
  await d.v(move(P.ana, a.id, 1, 'submit'));
  for (const [who, org] of [[P.other, P.orgA], [P.beto, P.orgA], [P.gone, P.orgA], [P.ownerB, P.orgB], [P.ownerB, P.orgA], [P.owner, P.orgB]]) assert.match(await failure(d.query(move(who, a.id, 2, 'approve', null, org))), /NOT_FOUND/);
  for (const s of [edit(P.admin, a.id, 2, {}), move(P.lead, a.id, 2, 'cancel'), item(P.lead, a.id, 5), item(P.ownerB, a.id, 5, {}, P.orgB)]) assert.match(await failure(d.query(s)), /NOT_FOUND/);
  for (const who of [P.lead, P.admin, P.owner]) { const own = await d.v(save(who, 2)); await d.v(move(who, own.id, 1, 'submit')); assert.match(await failure(d.query(move(who, own.id, 2, 'approve'))), /SELF_APPROVAL/); }
  const b = await d.v(save(P.ownerB, 3, {}, P.orgB)); assert.match(await failure(d.query(move(P.ownerB, b.id, 1, 'submit', null, P.orgB))), /NO_APPROVER/);
  for (const role of ['anon', 'authenticated']) {
    await d.exec('set role ' + role);
    for (const t of ['trips', 'trip_items', 'trip_events']) assert.match(await failure(d.query('select 1 from public.' + t)), /permission denied/);
    assert.match(await failure(d.query(save(P.ana, 9))), /permission denied/); await d.exec('set role service_role');
  }
  await d.close();
});

test('SQL: gastos ligados solo a un viaje propio y aprobado', async () => {
  const d = await db(), draft = await d.v(save(P.ana, 1)), mine = await d.approved(P.ana, 2), theirs = await d.approved(P.beto, 3);
  for (const t of [draft.id, theirs, uid(999)]) assert.match(await failure(d.query(expense(P.ana, 10, t))), /EXPENSE_TRIP/);
  const e = await d.v(expense(P.ana, 11, mine)); await d.v(expense(P.ana, 12, mine, {currency: 'USD', amount_minor: 500}));
  assert.deepEqual((await d.query(`select * from public.trip_spend('${P.orgA}','${mine}',array['DRAFT'])`)).rows.map(r => [r.currency, r.total_minor]), [['MXN', '1000'], ['USD', '500']]);
  assert.equal((await d.query(`select * from public.trip_spend('${P.orgB}','${mine}',array['DRAFT'])`)).rows.length, 0);
  // Si el viaje vuelve a aprobación, lo ya ligado sigue siendo editable y no se ligan gastos nuevos
  await d.v(edit(P.ana, mine, 3, {budget_minor: 5})); assert.match(await failure(d.query(expense(P.ana, 13, mine))), /EXPENSE_TRIP/);
  const kept = await d.v(`select public.expense_save('${P.orgA}','${P.ana}','${e.id}',1,null,${json({concept: 'Comida y propina', category_id: CAT, spent_on: '2026-12-01', amount_minor: 1100, currency: 'MXN', merchant: null, note: null, trip_id: mine})}) v`); assert.equal(kept.version, 2);
  await d.exec('reset role'); await d.exec(`delete from public.organization_memberships where user_id='${P.ana}'`); assert.equal(await d.row(mine), undefined); await d.exec(`delete from public.organizations where id='${P.orgA}'`);
  await d.close();
});

test('SQL: itinerario y archivos', async () => {
  const d = await db(), id = await d.approved(P.ana, 1), i = await d.v(item(P.ana, id, 20));
  assert.equal((await d.v(item(P.ana, id, 20))).id, i.id, 'doble clic'); assert.equal((await d.row(id)).status, 'APPROVED', 'el itinerario no reabre la aprobación');
  assert.match(await failure(d.query(item(P.ana, id, 21, {ends_at: '2027-01-12T12:00:00Z'}))), /check/i);
  const upd = version => `select public.trip_item_save('${P.orgA}','${P.ana}','${id}','${i.id}',${version},null,${json({...ITEM, provider: 'Otra'})}) v`;
  await d.v(upd(1)); assert.match(await failure(d.query(upd(1))), /STALE/);
  const pend = (key, who = P.ana) => `insert into public.spend_pending_uploads(id,organization_id,user_id,target,target_id,object_path,filename,declared_mime,declared_size) values('${uid(key)}','${P.orgA}','${who}','TRIP_ITEM','${i.id}','${P.orgA}/${who}/${uid(key)}','v.pdf','application/pdf',10)`;
  const attach = (who, key) => `select public.trip_item_attach('${P.orgA}','${who}','${uid(key)}','application/pdf',10,'${'a'.repeat(64)}') v`;
  await d.exec(pend(30)); assert.match(await failure(d.query(attach(P.beto, 30))), /NOT_FOUND/); await d.v(attach(P.ana, 30));
  await d.exec(pend(31)); assert.match(await failure(d.query(attach(P.ana, 31))), /FILE_EXISTS/);
  await d.exec(pend(32, P.beto)); assert.match(await failure(d.query(attach(P.beto, 32))), /NOT_FOUND/, 'reservación de otra persona');
  const rm = (who, only) => `select public.trip_item_remove('${P.orgA}','${who}','${i.id}',${only}) v`;
  assert.match(await failure(d.query(rm(P.lead, true))), /NOT_FOUND/); assert.equal(await d.v(rm(P.ana, true)), `${P.orgA}/${P.ana}/${uid(30)}`); assert.match(await failure(d.query(rm(P.ana, true))), /NOT_FOUND/);
  assert.equal(await d.v(rm(P.ana, false)), null);
  // Cerrado: ya no se toca. Borrador: se borra con sus archivos.
  const c = await d.v(save(P.ana, 2)); await d.v(item(P.ana, c.id, 22)); await d.v(move(P.ana, c.id, 1, 'submit')); await d.v(move(P.ana, c.id, 2, 'cancel')); assert.match(await failure(d.query(item(P.ana, c.id, 23))), /NOT_EDITABLE/);
  const b = await d.v(save(P.ana, 3)); await d.v(item(P.ana, b.id, 24)); assert.match(await failure(d.query(`select public.trip_delete_draft('${P.orgA}','${P.beto}','${b.id}')`)), /NOT_FOUND/);
  await d.query(`select public.trip_delete_draft('${P.orgA}','${P.ana}','${b.id}')`); assert.equal(await d.row(b.id), undefined); assert.match(await failure(d.query(`select public.trip_delete_draft('${P.orgA}','${P.ana}','${id}')`)), /INVALID_TRANSITION/);
  await d.close();
});

test('rollback: se detiene con viajes en uso y permite volver a aplicar', async () => {
  const sql = rollback('20261226104000_trips.down.sql'), d = await db(); await d.approved(P.ana, 1); await d.exec('reset role'); assert.match(await failure(d.exec(sql)), /TRIPS_IN_USE/); await d.close();
  const c = await db(); await c.v(save(P.ana, 1)); await c.exec('reset role'); await c.exec(sql); await c.exec(migration(MIGRATIONS[1])); await c.close();
});

test('carrera real: una sola decisión, y aprobar contra cambiar el presupuesto nunca aprueba algo distinto', async t => {
  const pg = realPostgres(MIGRATIONS);
  if (!pg) return t.skip('PostgreSQL no está instalado en este equipo');
  const as = s => `set role service_role;${s};`, one = async s => JSON.parse((await pg.run(as(s))).out);
  try {
    await pg.setup(); assert.ok((await pg.run(as(category))).ok);
    for (let i = 10; i < 15; i++) {
      const {id} = await one(save(P.ana, i));
      const sent = await pg.all(Array(3).fill(as(move(P.ana, id, 1, 'submit')))); assert.equal(sent.filter(r => r.ok && JSON.parse(r.out).changed).length, 1);
      const r = await pg.all([as(move(P.lead, id, 2, 'approve')), as(move(P.admin, id, 2, 'reject', 'No corresponde')), as(move(P.ana, id, 2, 'cancel'))]); assert.equal(r.filter(x => x.ok).length, 1);
      const {id: b} = await one(save(P.ana, i + 100)); await one(move(P.ana, b, 1, 'submit')); await one(move(P.lead, b, 2, 'approve'));
      const link = await pg.all([as(edit(P.ana, b, 3, {budget_minor: 9})), as(expense(P.ana, i + 200, b))]); assert.ok(link[0].ok); assert.ok(link[1].ok || /EXPENSE_TRIP/.test(link[1].err));
      assert.equal((await pg.run(`select status||budget_minor from public.trips where id='${b}'`)).out, 'SUBMITTED9');
    }
  } finally { pg.stop(); }
});

test('contratos: sin proveedores, sin dinero, ausencias solo de lectura y avisos sin datos', () => {
  const server = read('lib/trips/server.ts'), code = migration(MIGRATIONS[1]).replace(/^--.*$/gm, '') + server;
  assert.doesNotMatch(code, /tt_payroll|stripe|payout|fetch\(/i); assert.doesNotMatch(migration(MIGRATIONS[1]).replace(/^--.*$/gm, ''), /leave_requests/);
  assert.match(server, /from\("leave_requests"\)\.select\("id"\)/); assert.doesNotMatch(server, /from\("leave_requests"\)\.(insert|update|delete|upsert)/);
  const ui = ['app/viajes/page.tsx', 'app/viajes/nuevo/page.tsx', 'app/viajes/[id]/page.tsx', 'app/viajes/itinerary-panel.tsx', 'app/viajes/trip-form.tsx'].map(read).join('\n');
  assert.doesNotMatch(ui, /\b(Reservar|Comprar|Buscar vuelos?|Buscar hoteles?|Pagar)\b/);
  for (const r of ['app/api/v1/trips/route.ts', 'app/api/v1/trips/files/route.ts']) { assert.match(read(r), /mutating: true/); assert.doesNotMatch(read(r), /userId|body\.user/); }
});
