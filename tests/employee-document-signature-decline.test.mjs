import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canDeclineRequest, canSignRequest, sanitizeDeclineReason, SIGNATURE_ERRORS} from '../lib/employee-documents/signatures-policy.ts';
import {declinedReminder, remindersFor} from '../lib/employee-documents/signature-reminders.ts';
import {P, employeeDb, failure, realPostgres, uid} from './helpers/employee-modules-db.mjs';

const MIGRATIONS = ['20261113190000_employee_documents.sql', '20261113200000_employee_document_signatures.sql', '20261226100000_employee_document_signature_decline.sql'];
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sha = 'a'.repeat(64), REASON = 'El horario no coincide con lo acordado';
const seed = (n, kind = 'SIGN') => `insert into public.emp_doc_files(id,organization_id,owner_user_id,object_path,filename,mime_type,byte_size,sha256,uploaded_by,uploaded_by_role,visibility)
 values('${uid(100 + n)}','${P.orgA}','${P.ana}','p${n}','contrato.pdf','application/pdf',10,'${sha}','${P.lead}','MANAGER','EMPLOYEE_VISIBLE');
 insert into public.emp_doc_signature_requests(id,organization_id,signer_user_id,file_id,kind,title,file_name,file_sha256,requested_by,requested_by_role)
 values('${uid(200 + n)}','${P.orgA}','${P.ana}','${uid(100 + n)}','${kind}','Contrato','contrato.pdf','${sha}','${P.lead}','MANAGER');`;
const decline = (n, signer = P.ana, org = P.orgA, reason = REASON) => `select public.emp_doc_decline_signature('${org}','${uid(200 + n)}','${signer}','${reason}','learner');`;
const sign = n => `select public.emp_doc_complete_signature('${P.orgA}','${uid(200 + n)}','${P.ana}','Ana','Ana López','2026-11-13','Acepto',null,null,'learner');`;

test('política: solo la propia persona, solo pendiente, y el motivo mide de 5 a 500', () => {
  assert.equal(canDeclineRequest('SELF', P.ana, P.ana, 'PENDING'), true);
  assert.equal(canDeclineRequest('ADMIN', P.admin, P.admin, 'PENDING'), true, 'un admin rechaza lo suyo');
  assert.equal(canDeclineRequest('ADMIN', P.admin, P.ana, 'PENDING'), false);
  assert.equal(canDeclineRequest('MANAGER', P.lead, P.ana, 'PENDING'), false);
  for (const s of ['COMPLETED', 'CANCELLED', 'DECLINED']) assert.equal(canDeclineRequest('SELF', P.ana, P.ana, s), false);
  assert.equal(canSignRequest('SELF', P.ana, P.ana), true);
  assert.equal(sanitizeDeclineReason('  no  '), null);
  assert.equal(sanitizeDeclineReason('     '), null);
  assert.equal(sanitizeDeclineReason('x'.repeat(501)), null, 'no se recorta en silencio');
  assert.equal(sanitizeDeclineReason(' ' + 'x'.repeat(500) + ' ').length, 500);
  assert.equal(sanitizeDeclineReason(undefined), null);
  assert.ok(SIGNATURE_ERRORS.SIGNATURE_REASON_REQUIRED);
});

test('recordatorios: al rechazar se detienen, y el aviso no lleva el motivo', () => {
  const r = {id: uid(201), organizationId: P.orgA, signerId: P.ana, requesterId: P.lead, kind: 'SIGN', title: 'Contrato', status: 'DECLINED', requestedDay: '2026-12-01', dueOn: '2026-12-02'};
  assert.deepEqual(remindersFor(r, '2026-12-26'), []);
  const n = declinedReminder(r);
  assert.equal(n.recipient, 'REQUESTER');
  assert.equal(n.dedupeKey, 'docsig:declined:' + r.id);
  assert.match(n.title, /Rechazaron una firma/);
  assert.match(n.href, /^\/[A-Za-z0-9/_?=&.%-]*$/);
});

test('SQL: rechazar cierra la solicitud, deja bitácora con motivo y nunca crea evidencia', async () => {
  const db = await employeeDb(MIGRATIONS);
  await db.exec(seed(1) + seed(2, 'ACKNOWLEDGE') + seed(3));
  // Aislamiento y permisos
  assert.match(await failure(db.exec(decline(1, P.lead))), /EMP_DOC_SIGNATURE_NOT_FOUND/, 'quien la pidió no rechaza por la persona');
  assert.match(await failure(db.exec(decline(1, P.ana, P.orgB))), /EMP_DOC_SIGNATURE_NOT_FOUND/, 'otra empresa');
  assert.match(await failure(db.exec(decline(1, P.ana, P.orgA, 'no'))), /REASON_REQUIRED/);
  assert.match(await failure(db.exec(decline(1, P.ana, P.orgA, 'x'.repeat(501)))), /REASON_REQUIRED/);
  await db.exec(decline(1)); await db.exec(decline(2));
  const row = (await db.query(`select status,decline_reason,declined_at from public.emp_doc_signature_requests where id='${uid(201)}'`)).rows[0];
  assert.equal(row.status, 'DECLINED'); assert.equal(row.decline_reason, REASON); assert.ok(row.declined_at);
  assert.equal((await db.query('select count(*)::int n from public.emp_doc_signatures')).rows[0].n, 0);
  const log = (await db.query(`select actor_id,detail from public.emp_doc_activity where action='SIGNATURE_DECLINED' order by created_at`)).rows;
  assert.equal(log.length, 2); assert.equal(log[0].actor_id, P.ana); assert.equal(log[0].detail.reason, REASON);
  // Doble envío y transición inválida
  assert.match(await failure(db.exec(decline(1))), /NOT_PENDING/);
  assert.match(await failure(db.exec(sign(1))), /NOT_PENDING/);
  // Final e inmutable, incluso para service_role
  for (const set of ["decline_reason='Otro motivo cualquiera'", 'declined_at=now()+interval \'1 day\'', "status='PENDING',declined_at=null,decline_reason=null", "status='CANCELLED',cancelled_at=now(),declined_at=null,decline_reason=null"])
    assert.match(await failure(db.exec(`update public.emp_doc_signature_requests set ${set} where id='${uid(201)}'`)), /EMP_DOC_SIGREQ_FINAL/);
  assert.match(await failure(db.exec(`insert into public.emp_doc_signatures(request_id,organization_id,signer_user_id,file_id,kind,file_sha256,signer_display_name,typed_name,consent_version,consent_text,method)
    values('${uid(201)}','${P.orgA}','${P.ana}','${uid(101)}','SIGN','${sha}','Ana','Ana López','v','t','SESSION_CONFIRMATION')`)), /EMP_DOC_SIGNATURE_NOT_PENDING/);
  // Una solicitud pendiente no puede llevar motivo, y DECLINED no puede ir sin él
  assert.ok(await failure(db.exec(`update public.emp_doc_signature_requests set decline_reason='${REASON}' where id='${uid(203)}'`)));
  assert.ok(await failure(db.exec(`update public.emp_doc_signature_requests set status='DECLINED',declined_at=now() where id='${uid(203)}'`)));
  // Firmar sigue funcionando y se puede pedir de nuevo el mismo documento
  await db.exec(sign(3));
  await db.exec(`insert into public.emp_doc_signature_requests(organization_id,signer_user_id,file_id,kind,title,file_name,file_sha256,requested_by,requested_by_role) values('${P.orgA}','${P.ana}','${uid(101)}','SIGN','Contrato','contrato.pdf','${sha}','${P.lead}','MANAGER')`);
  // Sin acceso directo desde el navegador
  for (const role of ['anon', 'authenticated']) {
    await db.exec('set role ' + role);
    assert.match(await failure(db.exec(decline(3))), /permission denied/);
    assert.match(await failure(db.query('select 1 from public.emp_doc_signature_requests')), /permission denied/);
    await db.exec('set role service_role');
  }
  await db.close();
});

test('carrera real: firmar y rechazar a la vez deja un solo resultado', async t => {
  const pg = realPostgres(MIGRATIONS);
  if (!pg) return t.skip('PostgreSQL no está instalado en este equipo');
  try {
    await pg.setup();
    const N = 12;
    const seeded = await pg.run('set role service_role;' + Array.from({length: N}, (_, i) => seed(i + 1)).join('\n'));
    assert.ok(seeded.ok, seeded.err);
    const jobs = Array.from({length: N}, (_, i) => [sign(i + 1), decline(i + 1), decline(i + 1)]).flat();
    const results = await pg.all(jobs.map((sql, i) => `set role service_role;begin;${i % 3 === (Math.floor(i / 3) % 2) ? '' : 'select pg_sleep(0.02);'}${sql}select pg_sleep(0.05);commit;`));
    assert.equal(results.filter(r => r.ok).length, N, 'exactamente una operación gana por solicitud');
    for (const r of results.filter(r => !r.ok)) assert.match(r.err, /EMP_DOC_SIGNATURE_NOT_PENDING/);
    const bad = await pg.run(`select count(*) from public.emp_doc_signature_requests r left join public.emp_doc_signatures s on s.request_id=r.id where r.status='PENDING' or (r.status='DECLINED')=(s.id is not null)`);
    assert.equal(bad.out, '0');
    const logs = await pg.run(`select count(*) from public.emp_doc_activity`);
    assert.equal(logs.out, String(N));
  } finally { pg.stop(); }
});

test('contratos: la ruta valida la acción, el servidor no registra cancelaciones que no ocurrieron y la pantalla confirma', () => {
  const server = read('lib/employee-documents/signatures-server.ts'), route = read('app/api/v1/documents/signatures/[id]/route.ts'), panel = read('app/documentos/signatures-panel.tsx');
  assert.match(route, /action === "decline"[\s\S]{0,120}declineSignature\(a, id, \{reason: body\.reason\}\)/);
  assert.match(server, /rpc\("emp_doc_decline_signature"/);
  assert.match(server, /if \(!closed\?\.length\) return fail\("SIGNATURE_NOT_PENDING", 409\)/);
  assert.match(panel, /Confirmar rechazo/); assert.match(panel, /Pedir de nuevo/);
  assert.match(read('lib/employee-documents/server.ts'), /\["PENDING", "COMPLETED", "DECLINED"\]/);
});
