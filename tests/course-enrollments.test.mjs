import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ENROLLMENT_DONE, ENROLLMENT_ERRORS, enrollmentErrorCode, enrollmentView} from '../lib/course-enrollments.ts';
import {P, employeeDb, failure, realPostgres, uid} from './helpers/employee-modules-db.mjs';
import {CO, CO_B, CO_DRAFT, COMPANY_SEED, COURSE, COURSE_BASE, COURSE_MIGRATIONS, DRAFT, VERSION, assign, assignCompany} from './helpers/course-enrollments-base.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const enroll = (u, c = COURSE) => `select public.course_enroll('${u}','${c}') v`, withdraw = (u, c = COURSE) => `select public.course_withdraw('${u}','${c}') v`;
const co = (fn, u, c = CO, org = P.orgA) => `select public.company_course_${fn}('${org}','${u}','${c}') v`;
const open = (u, on = true, c = CO, org = P.orgA) => `select public.company_course_set_open('${org}','${u}','${c}',${on})`;
const mark = (u, l, on = true) => `select public.company_course_own_mark('${P.orgA}','${u}','${CO}',${l},${on})`;

test('estado: asignado no admite baja, y quien ya tenía avance aparece en «Mis cursos» sin inscribirse', () => {
  const f = {enrolled: false, assigned: false, everEnrolled: false, read: 0};
  assert.deepEqual(enrollmentView(f), {mine: false, badge: null, action: 'enroll'});
  assert.deepEqual(enrollmentView({...f, read: 2}), {mine: true, badge: null, action: 'enroll'});
  assert.deepEqual(enrollmentView({...f, enrolled: true, everEnrolled: true}), {mine: true, badge: 'enrolled', action: 'withdraw'});
  assert.deepEqual(enrollmentView({...f, enrolled: true, everEnrolled: true, assigned: true}), {mine: true, badge: 'assigned', action: null});
  assert.deepEqual(enrollmentView({...f, everEnrolled: true, read: 2}), {mine: false, badge: null, action: 'enroll'}, 'tras la baja sale de Mis cursos');
  assert.equal(enrollmentErrorCode('x ASSIGNED_BY_COMPANY y'), 'ASSIGNED_BY_COMPANY');
  assert.equal(enrollmentErrorCode(undefined), 'ENROLLMENT_FAILED');
  assert.ok(ENROLLMENT_ERRORS.ASSIGNED_BY_COMPANY && ENROLLMENT_DONE.withdraw);
});

test('cursos publicados: una inscripción activa, la baja conserva el avance y la asignación la bloquea', async () => {
  const db = await employeeDb(COURSE_MIGRATIONS, COURSE_BASE);
  const one = async q => (await db.query(q)).rows[0].v;
  const first = await one(enroll(P.ana));
  assert.equal(await one(enroll(P.ana)), first, 'doble clic: misma inscripción');
  await db.exec(`select public.mark_course_lesson_read('${P.ana}','${VERSION}',0,0)`);
  assert.equal(await one(withdraw(P.ana)), true);
  assert.equal(await one(withdraw(P.ana)), false, 'segunda baja no hace nada');
  assert.equal((await db.query(`select count(*)::int n from public.course_lesson_reads where user_id='${P.ana}'`)).rows[0].n, 1);
  assert.notEqual(await one(enroll(P.ana)), first);
  assert.equal((await db.query('select count(*)::int n from public.course_enrollments')).rows[0].n, 2, 'el historial se conserva');
  // Leer no exige inscripción
  await db.exec(`select public.mark_course_lesson_read('${P.beto}','${VERSION}',0,0)`);
  // Asignado por la empresa
  await db.exec(assign(P.ana));
  assert.match(await failure(db.query(withdraw(P.ana))), /ASSIGNED_BY_COMPANY/);
  await db.exec(assign(P.beto));
  assert.match(await failure(db.query(enroll(P.beto))), /ASSIGNED_BY_COMPANY/);
  await db.exec(`update public.organization_course_assignments set revoked_at=now() where user_id='${P.ana}'`);
  assert.equal(await one(withdraw(P.ana)), true, 'retirada la asignación, la baja vuelve a ser voluntaria');
  // Una asignación de una empresa donde ya no está activa no cuenta
  await db.exec(assign(P.gone));
  assert.ok(await one(enroll(P.gone)));
  assert.match(await failure(db.query(enroll(P.ana, DRAFT))), /COURSE_UNAVAILABLE/);
  await db.exec(`update public.profiles set status='suspended' where id='${P.bruno}'`);
  assert.match(await failure(db.query(enroll(P.bruno))), /FORBIDDEN/);
  // Historial inmutable
  assert.match(await failure(db.exec(`update public.course_enrollments set withdrawn_at=null where withdrawn_at is not null`)), /COURSE_ENROLLMENT_FINAL/);
  assert.match(await failure(db.exec(`update public.course_enrollments set user_id='${P.beto}'`)), /COURSE_ENROLLMENT_FINAL/);
  assert.match(await failure(db.exec('delete from public.course_enrollments')), /permission denied/);
  for (const role of ['anon', 'authenticated']) {
    await db.exec('set role ' + role);
    assert.match(await failure(db.query(enroll(P.ana))), /permission denied/);
    for (const t of ['course_enrollments', 'company_course_enrollments', 'company_course_own_reads']) assert.match(await failure(db.query('select 1 from public.' + t)), /permission denied/);
    await db.exec('set role service_role');
  }
  await db.close();
});

test('cursos de empresa: cerrado por defecto, lo abre quien lo administra y nadie cruza de empresa', async () => {
  const db = await employeeDb(COURSE_MIGRATIONS, COURSE_BASE);
  await db.exec(COMPANY_SEED);
  const one = async q => (await db.query(q)).rows[0].v;
  assert.match(await failure(db.query(co('enroll', P.ana))), /ENROLLMENT_CLOSED/);
  assert.match(await failure(db.exec(open(P.ana))), /FORBIDDEN/, 'empleado');
  assert.match(await failure(db.exec(open(P.other))), /FORBIDDEN/, 'otra líder que no es autora');
  assert.match(await failure(db.exec(open(P.ownerB))), /FORBIDDEN/, 'otra empresa');
  assert.match(await failure(db.exec(open(P.owner, true, CO_B))), /NOT_FOUND/, 'curso de otra empresa');
  await db.exec(open(P.lead)); await db.exec(open(P.lead)); await db.exec(open(P.admin, false)); await db.exec(open(P.admin));
  assert.equal((await db.query(`select count(*)::int n from public.organization_audit_log where action like 'company_course_enrollment_%'`)).rows[0].n, 3, 'repetir no duplica la bitácora');
  await db.exec(open(P.lead, true, CO_DRAFT));
  assert.match(await failure(db.query(co('enroll', P.ana, CO_DRAFT))), /ENROLLMENT_CLOSED/, 'un borrador no admite inscripciones');
  assert.match(await failure(db.query(co('enroll', P.bruno))), /FORBIDDEN/, 'persona de otra empresa');
  assert.match(await failure(db.query(co('enroll', P.gone))), /FORBIDDEN/, 'exmiembro');
  assert.match(await failure(db.exec(mark(P.ana, 0))), /FORBIDDEN/, 'sin inscripción no se marca');
  const id = await one(co('enroll', P.ana));
  assert.equal(await one(co('enroll', P.ana)), id);
  await db.exec(mark(P.ana, 0)); await db.exec(mark(P.ana, 1)); await db.exec(mark(P.ana, 1, false)); await db.exec(mark(P.ana, 2));
  assert.match(await failure(db.exec(mark(P.ana, 3))), /INVALID_LESSON/);
  // Cerrar no expulsa
  await db.exec(open(P.admin, false));
  await db.exec(mark(P.ana, 1));
  // La asignación recibe el avance y bloquea la baja
  await db.exec(assignCompany(P.ana));
  const reads = async () => (await db.query(`select lesson_index i from public.company_course_lesson_reads r join public.company_course_assignments a on a.id=r.assignment_id where a.user_id='${P.ana}' and a.revoked_at is null order by 1`)).rows.map(r => r.i);
  assert.deepEqual(await reads(), [0, 1, 2]);
  assert.match(await failure(db.query(co('withdraw', P.ana))), /ASSIGNED_BY_COMPANY/);
  const a = (await db.query(`select id from public.company_course_assignments where user_id='${P.ana}'`)).rows[0].id;
  await db.exec(`select public.company_course_mark('${P.orgA}','${P.ana}','${a}',2,false)`);
  await db.exec(`select public.company_course_revoke('${P.orgA}','${P.lead}','${a}')`);
  const own = async () => (await db.query(`select lesson_index i from public.company_course_own_reads where user_id='${P.ana}' order by 1`)).rows.map(r => r.i);
  assert.deepEqual(await own(), [0, 1], 'al retirar la asignación el avance vuelve tal como iba');
  assert.equal(await one(co('withdraw', P.ana)), true);
  assert.deepEqual(await own(), [0, 1]);
  await db.exec(open(P.lead)); await one(co('enroll', P.ana));
  assert.deepEqual(await own(), [0, 1]);
  await db.close();
});

test('avance de una asignación anterior a esta función se recupera al inscribirse', async () => {
  const db = await employeeDb(COURSE_MIGRATIONS.slice(0, 3), COURSE_BASE);
  await db.exec(COMPANY_SEED + assignCompany(P.beto));
  const a = (await db.query('select id from public.company_course_assignments')).rows[0].id;
  await db.exec(`select public.company_course_mark('${P.orgA}','${P.beto}','${a}',1,true);select public.company_course_revoke('${P.orgA}','${P.lead}','${a}');reset role;` + read('supabase/migrations/' + COURSE_MIGRATIONS[3]) + ';set role service_role;' + open(P.lead));
  await db.query(co('enroll', P.beto));
  assert.deepEqual((await db.query('select lesson_index i from public.company_course_own_reads')).rows, [{i: 1}]);
  await db.close();
});

test('carrera real: muchos clics crean una sola inscripción activa', async t => {
  const pg = realPostgres(COURSE_MIGRATIONS, COURSE_BASE);
  if (!pg) return t.skip('PostgreSQL no está instalado en este equipo');
  try {
    await pg.setup();
    assert.ok((await pg.run('set role service_role;' + COMPANY_SEED + open(P.lead) + ';')).ok);
    const jobs = [...Array(8).fill(enroll(P.ana)), ...Array(8).fill(co('enroll', P.ana))];
    const r = await pg.all(jobs.map(q => `set role service_role;${q};`));
    assert.ok(r.every(x => x.ok), r.find(x => !x.ok)?.err);
    assert.equal((await pg.run('select (select count(*) from public.course_enrollments)||\',\'||(select count(*) from public.company_course_enrollments)')).out, '1,1');
    const w = await pg.all(Array(6).fill(`set role service_role;${withdraw(P.ana)};`));
    assert.equal(w.filter(x => x.out === 't').length, 1);
  } finally { pg.stop(); }
});

test('contratos: la identidad sale de la sesión y los talleres no se duplican', () => {
  const route = read('app/api/courses/enroll/route.ts'), company = read('app/api/teams/company-courses/route.ts');
  assert.match(route, /isTrustedBrowserRequest/); assert.match(route, /p_actor:session\.user\.id/); assert.doesNotMatch(route, /form\.get\('(user|actor|course_id)/);
  assert.match(company, /company_course_own_mark',\{p_org:org,p_actor:session\.user\.id/);
  assert.match(read('app/courses/page.tsx'), /Asignado por tu empresa/);
  assert.doesNotMatch(read('supabase/migrations/20261226101000_course_enrollments.sql'), /workshop_(register|participants)/);
});
