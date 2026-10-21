// Learner + enterprise journey on a local PostgreSQL built from every repo migration.
// Each step calls the same RPCs, in the same order and with the same role, as the Next.js routes.
import pg from 'pg';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const conn = {host: process.env.PGHOST ?? '/var/tmp/garciloga-pg', port: Number(process.env.PGPORT ?? 54329), user: 'postgres', database: 'garciloga'};

const db = new pg.Client(conn);
await db.connect();
const results = [];
async function step(id, name, fn) {
  try { const note = await fn(); results.push({id, name, ok: true, note: note ?? ''}); console.log('PASS', id, name, note ?? ''); }
  catch (e) { results.push({id, name, ok: false, note: e.message}); console.log('FAIL', id, name, '→', e.message); }
}
// Runs fn inside a transaction as a PostgREST role; authenticated calls carry the user's JWT subject.
async function as(role, user, fn) {
  await db.query('begin');
  try {
    await db.query(`select set_config('role',$1,true), set_config('request.jwt.claims',$2,true)`,
      [role, JSON.stringify(user ? {sub: user, role} : {role})]);
    const r = await fn(); await db.query('commit'); return r;
  } catch (e) { await db.query('rollback'); throw e; }
}
const svc = (sql, args = []) => as('service_role', null, () => db.query(sql, args));
const user = (id, sql, args = []) => as('authenticated', id, () => db.query(sql, args));
const one = async p => (await p).rows[0];

// Synthetic accounts, created the way GoTrue does: a row in auth.users fires the profile trigger.
const A = randomUUID(), B = randomUUID(), PRO = randomUUID(), ADMIN_A = randomUUID(), ADMIN_B = randomUUID(), MEMBER_A = randomUUID(), MEMBER_B = randomUUID();
const accounts = {A, B, PRO, ADMIN_A, ADMIN_B, MEMBER_A, MEMBER_B};
const OWNER = '00000000-0000-4000-8000-0000000000aa';

await step('ACC-01', 'alta de 7 cuentas sintéticas con perfil automático', async () => {
  for (const [name, id] of Object.entries(accounts))
    await db.query(`insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,$2,now(),$3)`,
      [id, `${name.toLowerCase().replace('_', '-')}@garciloga-qa.test`, JSON.stringify({full_name: 'QA ' + name})]);
  const r = await db.query(`select id,role,plan_name,status from public.profiles where id = any($1)`, [Object.values(accounts)]);
  assert.equal(r.rows.length, 7, 'perfiles creados');
  for (const p of r.rows) { assert.equal(p.status, 'active'); assert.equal(p.plan_name, 'free'); assert.notEqual(p.role, 'owner'); }
  await db.query(`update public.profiles set plan_name='pro' where id=$1`, [PRO]);
  return '7 perfiles activos, plan free, sin rol privilegiado';
});

await step('SEC-01', 'una cuenta no puede leer ni escalar el perfil de otra', async () => {
  const seen = await user(A, `select id from public.profiles`);
  assert.deepEqual(seen.rows.map(r => r.id), [A]);
  await assert.rejects(user(A, `update public.profiles set full_name='x' where id=$1`, [B]), /permission denied/);
  await assert.rejects(user(A, `update public.profiles set role='owner', plan_name='pro' where id=$1`, [A]));
  const me = await one(db.query(`select role,plan_name from public.profiles where id=$1`, [A]));
  assert.deepEqual([me.role, me.plan_name], ['user', 'free']);
  return 'lectura propia únicamente; role/plan no editables por el usuario';
});

// Same plan + unlock rules as lib/learning-rules.ts, with passed levels scoped to the core course (#86).
const plan = (n, p, role) => role === 'owner' || role === 'admin' || ['starter', 'pro', 'enterprise'].includes(p) || n === 1;
async function passedLevels(id) {
  const r = await user(id, `select distinct v.level_number from public.exam_attempts a join public.level_exams e on e.id=a.exam_id
    join public.levels v on v.id=e.level_id join public.courses c on c.id=v.course_id where a.passed and c.slug='codezero'`);
  return new Set(r.rows.map(x => x.level_number));
}
async function canAccess(id, n) {
  const p = await one(user(id, `select role,plan_name,status from public.profiles where id=$1`, [id]));
  if (!p || p.status !== 'active' || !plan(n, p.plan_name, p.role)) return false;
  const passed = await passedLevels(id);
  for (let i = 1; i < n; i++) if (!passed.has(i)) return false;
  return true;
}
const levelRow = n => one(svc(`select v.id,v.level_number from public.levels v join public.courses c on c.id=v.course_id where c.slug='codezero' and v.level_number=$1`, [n]));
const lessonsOf = levelId => svc(`select id,slug from public.lessons where level_id=$1 and status='published' order by sort_order,id`, [levelId]).then(r => r.rows);
const solution = ex => one(svc(`select x.kind,s.correct_answer,s.correct_sequence from public.exercises x join public.exercise_solutions s on s.exercise_id=x.id where x.id=$1`, [ex]));
const wrongAnswer = s => s.kind === 'order_steps' ? (s.correct_sequence === 'ABCD' ? 'DCBA' : 'ABCD') : ['A', 'B', 'C', 'D'].find(x => x !== s.correct_answer);
const submit = (u, ex, ans) => one(svc(`select public.submit_graded_lesson_attempt($1,$2,$3) r`, [u, ex, ans])).then(x => x.r);
const complete = (u, lesson) => one(svc(`select public.complete_verified_lesson($1,$2) r`, [u, lesson])).then(x => x.r);

async function finishLevel(u, n) {
  const level = await levelRow(n);
  for (const lesson of await lessonsOf(level.id)) {
    const exercises = (await svc(`select id from public.exercises where lesson_id=$1 and status='published' order by sort_order,id`, [lesson.id])).rows;
    for (const {id} of exercises) {
      const s = await solution(id);
      assert.equal((await submit(u, id, s.kind === 'order_steps' ? s.correct_sequence : s.correct_answer)).result, 'correct');
    }
    assert.equal(await complete(u, lesson.id), 'completed');
  }
  return level;
}
async function takeExam(u, levelId, correctRatio) {
  const exam = await one(svc(`select id,passing_score from public.level_exams where level_id=$1 and status='published'`, [levelId]));
  const qs = (await svc(`select q.id,s.correct_answer from public.exam_questions q join public.exam_solutions s on s.question_id=q.id where q.exam_id=$1 order by q.id`, [exam.id])).rows;
  const sitting = randomUUID();
  await svc(`insert into public.exam_sittings(id,user_id,exam_id,variant) values($1,$2,$3,$4)`, [sitting, u, exam.id, JSON.stringify({questions: [], mapping: {}})]);
  const right = Math.round(qs.length * correctRatio);
  const answers = Object.fromEntries(qs.map((q, i) => [String(q.id), i < right ? q.correct_answer : ['A', 'B', 'C', 'D'].find(x => x !== q.correct_answer)]));
  const score = Math.round(right / qs.length * 100), passed = score >= exam.passing_score;
  const r = (await one(svc(`select public.finish_exam_sitting($1,$2,$3,$4,$5) r`, [u, sitting, score, passed, JSON.stringify(answers)]))).r;
  return {exam, sitting, score, passed, r};
}

let level1;
await step('LRN-01', 'alumno free: ve solo el nivel 1 del catálogo', async () => {
  const levels = await user(A, `select level_number from public.levels order by level_number`);
  assert.deepEqual(levels.rows.map(r => r.level_number), [1]);
  assert.equal(await canAccess(A, 1), true); assert.equal(await canAccess(A, 2), false);
  level1 = await levelRow(1);
  const lessons = await user(A, `select id from public.lessons where level_id=$1`, [level1.id]);
  assert.ok(lessons.rows.length > 0);
  return `nivel 1 visible con ${lessons.rows.length} lecciones; nivel 2 bloqueado por plan`;
});

await step('LRN-02', 'lección: no se completa sin ejercicios correctos ni fuera de orden', async () => {
  const [first, second] = await lessonsOf(level1.id);
  assert.equal(await complete(A, second.id), 'locked');
  assert.equal(await complete(A, first.id), 'blocked');
  return 'segunda lección locked, primera blocked sin respuestas';
});

await step('LRN-03', 'ejercicio: respuesta incorrecta, réplica y correcta se califican en servidor', async () => {
  const [first] = await lessonsOf(level1.id);
  const ex = (await svc(`select id from public.exercises where lesson_id=$1 and status='published' order by sort_order,id limit 1`, [first.id])).rows[0].id;
  const s = await solution(ex);
  const bad = await submit(A, ex, wrongAnswer(s));
  assert.equal(bad.result, 'incorrect');
  assert.equal((await submit(A, ex, wrongAnswer(s))).replay, true);
  await assert.rejects(submit(A, ex, 'Z'), /INVALID_ANSWER/);
  assert.equal((await submit(A, ex, s.kind === 'order_steps' ? s.correct_sequence : s.correct_answer)).result, 'correct');
  const own = await user(A, `select count(*)::int n from public.exercise_attempts`);
  const other = await user(B, `select count(*)::int n from public.exercise_attempts`);
  assert.equal(own.rows[0].n, 2); assert.equal(other.rows[0].n, 0);
  await assert.rejects(user(A, `insert into public.exercise_attempts(user_id,exercise_id,answer,is_correct) values($1,$2,'A',true)`, [A, ex]));
  return 'incorrecta → réplica idempotente → correcta; inserción directa del alumno rechazada';
});

await step('LRN-04', 'nivel 1 completo: todas las lecciones verificadas', async () => {
  await finishLevel(A, 1);
  const r = await user(A, `select count(*)::int n from public.lesson_progress where status='completed'`);
  const total = (await lessonsOf(level1.id)).length;
  assert.equal(r.rows[0].n, total);
  return `${total}/${total} lecciones completadas`;
});

await step('LRN-05', 'examen free: aprobado, reenvío no duplica, sesión ajena rechazada', async () => {
  const pass = await takeExam(A, level1.id, 1);
  assert.equal(pass.r.status, 'submitted'); assert.equal(pass.passed, true);
  const replay = (await one(svc(`select public.finish_exam_sitting($1,$2,100,true,'{}') r`, [A, pass.sitting]))).r;
  assert.equal(replay.status, 'replay');
  const attempts = await user(A, `select count(*)::int n from public.exam_attempts`);
  assert.equal(attempts.rows[0].n, 1);
  await assert.rejects(svc(`select public.finish_exam_sitting($1,$2,100,true,'{}')`, [B, pass.sitting]), /SITTING_UNAVAILABLE/);
  return `aprobado ${pass.score}%; réplica sin duplicar; sesión ajena rechazada`;
});

await step('LRN-05b', 'examen free: tras reprobar, el reintento del mes queda en límite', async () => {
  await finishLevel(B, 1);
  const fail = await takeExam(B, level1.id, 0.2);
  assert.equal(fail.passed, false);
  const retry = await takeExam(B, level1.id, 1);
  assert.equal(retry.r.status, 'limit');
  return `reprobado ${fail.score}%; segundo intento → limit (plan free: 1 examen al mes)`;
});

await step('LRN-06', 'progreso: plan free sigue sin nivel 2 aunque apruebe el 1', async () => {
  assert.deepEqual([...await passedLevels(A)], [1]);
  assert.equal(await canAccess(A, 2), false);
  return 'nivel 1 aprobado; nivel 2 exige plan de pago';
});

await step('LRN-07', 'diploma del bloque 1 emitido una sola vez', async () => {
  const d1 = await one(svc(`select id from public.issue_workspace_diploma($1,1)`, [A]));
  const d2 = await one(svc(`select id from public.issue_workspace_diploma($1,1)`, [A]));
  assert.equal(d1.id, d2.id);
  await assert.rejects(svc(`select public.issue_workspace_diploma($1,1)`, [B]));
  const seen = await user(B, `select count(*)::int n from public.issued_block_diplomas`);
  assert.equal(seen.rows[0].n, 0);
  return 'idempotente; alumno sin requisitos rechazado; B no ve el diploma de A';
});

await step('LRN-08', 'plan pro: nivel 2 se desbloquea solo tras aprobar el 1', async () => {
  assert.equal(await canAccess(PRO, 2), false);
  const l1 = await finishLevel(PRO, 1);
  assert.equal((await takeExam(PRO, l1.id, 0.2)).passed, false);
  assert.equal(await canAccess(PRO, 2), false);
  assert.equal((await takeExam(PRO, l1.id, 1)).passed, true);
  assert.equal(await canAccess(PRO, 2), true);
  assert.equal(await canAccess(PRO, 3), false);
  return 'reprobado → nivel 2 cerrado; aprobado → nivel 2 abierto, nivel 3 cerrado';
});

await step('LRN-09', 'persistencia: el progreso sobrevive a una nueva sesión (nueva conexión)', async () => {
  const fresh = new pg.Client(conn);
  await fresh.connect();
  try {
    await fresh.query('begin');
    await fresh.query(`select set_config('role','authenticated',true), set_config('request.jwt.claims',$1,true)`, [JSON.stringify({sub: A, role: 'authenticated'})]);
    const r = await fresh.query(`select (select count(*) from public.lesson_progress where status='completed')::int lessons,(select count(*) from public.exam_attempts where passed)::int passed`);
    await fresh.query('rollback');
    assert.ok(r.rows[0].lessons > 0); assert.equal(r.rows[0].passed, 1);
    return `${r.rows[0].lessons} lecciones y 1 examen aprobado visibles desde otra conexión`;
  } finally { await fresh.end(); }
});

await step('LRN-10', 'cuenta suspendida pierde lectura y escritura de inmediato', async () => {
  await db.query(`update public.profiles set status='suspended' where id=$1`, [B]);
  const ex = (await svc(`select x.id from public.exercises x join public.lessons l on l.id=x.lesson_id where l.level_id=$1 limit 1`, [level1.id])).rows[0].id;
  await assert.rejects(submit(B, ex, 'A'), /FORBIDDEN/);
  const levels = await user(B, `select count(*)::int n from public.levels`);
  assert.equal(levels.rows[0].n, 0);
  await db.query(`update public.profiles set status='active' where id=$1`, [B]);
  return 'RPC FORBIDDEN y catálogo vacío mientras está suspendida';
});

// Enterprise: two companies created as the owner console does (organization + contract + admin membership).
const ORG_A = randomUUID(), ORG_B = randomUUID();
await step('ENT-01', 'dos empresas con contrato, admin y cupos', async () => {
  for (const [org, admin, name] of [[ORG_A, ADMIN_A, 'Empresa QA A'], [ORG_B, ADMIN_B, 'Empresa QA B']]) {
    await svc(`insert into public.organizations(id,name,active) values($1,$2,true)`, [org, name]);
    await svc(`insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,recorded_by) values($1,'QA-'||$2::text,3,'enterprise',now()+interval '30 days',$3)`, [org, org.slice(0, 8), OWNER]);
    await svc(`insert into public.organization_memberships(organization_id,user_id,display_name,role,active) values($1,$2,'Admin',$3,true)`, [org, admin, 'owner']);
    await svc(`select public.rebuild_organization_access($1)`, [org]);
  }
  const usage = await one(svc(`select public.company_seat_usage($1) n`, [ORG_A]));
  return `cupos usados A=${usage.n}/3`;
});

await step('ENT-02', 'invitación: crear, aceptar con correo verificado y rechazar correo ajeno', async () => {
  const inviteA = (await one(svc(`select public.create_company_invitation($1,$2,'member-a@garciloga-qa.test','learner',null,null) id`, [ORG_A, ADMIN_A]))).id;
  await assert.rejects(svc(`select public.accept_workspace_invitation($1,$2,'member-b@garciloga-qa.test','Intruso')`, [inviteA, MEMBER_B]));
  const org = (await one(svc(`select public.accept_workspace_invitation($1,$2,'member-a@garciloga-qa.test','Miembro A') id`, [inviteA, MEMBER_A]))).id;
  assert.equal(org, ORG_A);
  const again = (await one(svc(`select public.accept_workspace_invitation($1,$2,'member-a@garciloga-qa.test','Miembro A') id`, [inviteA, MEMBER_A]))).id;
  assert.equal(again, ORG_A);
  const inviteB = (await one(svc(`select public.create_company_invitation($1,$2,'member-b@garciloga-qa.test','learner',null,null) id`, [ORG_B, ADMIN_B]))).id;
  await svc(`select public.accept_workspace_invitation($1,$2,'member-b@garciloga-qa.test','Miembro B')`, [inviteB, MEMBER_B]);
  await assert.rejects(svc(`select public.create_company_invitation($1,$2,'x@garciloga-qa.test','learner',null,null)`, [ORG_B, ADMIN_A]), /FORBIDDEN/);
  await assert.rejects(svc(`select public.create_company_invitation($1,$2,'y@garciloga-qa.test','admin',null,null)`, [ORG_A, MEMBER_A]));
  return 'aceptación idempotente; correo ajeno rechazado; admin A no invita en B; alumno no invita admins';
});

await step('ENT-03', 'aislamiento A/B: empresas, miembros y asignaciones', async () => {
  const orgsA = await user(ADMIN_A, `select id from public.organizations`);
  assert.deepEqual(orgsA.rows.map(r => r.id), [ORG_A]);
  const membersA = await user(ADMIN_A, `select user_id from public.organization_memberships order by user_id`);
  assert.deepEqual(membersA.rows.map(r => r.user_id).sort(), [ADMIN_A, MEMBER_A].sort());
  const crossB = await user(ADMIN_A, `select count(*)::int n from public.organization_memberships where organization_id=$1`, [ORG_B]);
  assert.equal(crossB.rows[0].n, 0);
  await svc(`insert into public.learning_assignments(organization_id,user_id,activity_key,activity_type,activity_id,title,competency,assigned_by) values($1,$2,'lesson:1','lesson',1,'QA','comunicacion',$3)`, [ORG_B, MEMBER_B, ADMIN_B]);
  const leaked = await user(ADMIN_A, `select count(*)::int n from public.learning_assignments`);
  assert.equal(leaked.rows[0].n, 0);
  const own = await user(MEMBER_B, `select count(*)::int n from public.learning_assignments`);
  assert.equal(own.rows[0].n, 1);
  const learnerView = await user(MEMBER_A, `select count(*)::int n from public.organization_memberships where user_id=$1`, [ADMIN_A]);
  return `admin A ve 2 miembros propios y 0 de B; miembro A ve ${learnerView.rows[0].n} fila(s) de su admin`;
});

await step('ENT-04', 'cupo lleno bloquea nuevas invitaciones', async () => {
  await svc(`select public.create_company_invitation($1,$2,'extra-1@garciloga-qa.test','learner',null,null)`, [ORG_A, ADMIN_A]);
  await assert.rejects(svc(`select public.create_company_invitation($1,$2,'extra-2@garciloga-qa.test','learner',null,null)`, [ORG_A, ADMIN_A]), /SEAT_LIMIT/);
  return 'límite 3: la cuarta plaza devuelve SEAT_LIMIT';
});

await step('ENT-05', 'baja de miembro revoca acceso inmediatamente', async () => {
  await svc(`update public.organization_memberships set active=false where organization_id=$1 and user_id=$2`, [ORG_A, MEMBER_A]);
  await svc(`select public.rebuild_organization_access($1)`, [ORG_A]);
  const r = await user(MEMBER_A, `select count(*)::int n from public.organizations`);
  assert.equal(r.rows[0].n, 0);
  return 'el miembro dado de baja ya no ve la empresa';
});

await step('SUP-01', 'ticket de soporte: privado por usuario y respuesta solo del dueño', async () => {
  const t = (await one(svc(`select public.mutate_support_ticket($1,'create',null,$2) id`, [A, JSON.stringify({subject: 'No carga el examen', description: 'Al enviar el examen del nivel 1 aparece un error.', category: 'tecnico'})]))).id;
  const mine = await user(A, `select count(*)::int n from public.support_tickets`);
  const other = await user(B, `select count(*)::int n from public.support_tickets`);
  assert.equal(mine.rows[0].n, 1); assert.equal(other.rows[0].n, 0);
  await assert.rejects(svc(`select public.mutate_support_ticket($1,'reply',$2,'{"body":"hola"}')`, [B, t]), /TICKET_NOT_FOUND/);
  await assert.rejects(svc(`select public.mutate_support_ticket($1,'update',$2,'{"status":"closed","priority":"low"}')`, [A, t]), /FORBIDDEN/);
  await svc(`select public.mutate_support_ticket($1,'update',$2,'{"status":"resolved","priority":"high","body":"Corregido"}')`, [OWNER, t]);
  return 'B no lo ve ni responde; alumno no cambia estado; owner resuelve con auditoría';
});

// #86: a second published course that also has a level 1.
await step('C86-01', 'segundo curso con nivel 1: el progreso del curso principal no se mezcla', async () => {
  const c = (await one(svc(`insert into public.courses(slug,title,status) values('qa-second','Curso QA 2','published') returning id`))).id;
  const lv = (await one(svc(`insert into public.levels(course_id,level_number,slug,title,sort_order,status) values($1,1,'qa-second-1','QA 2 · Nivel 1',1,'published') returning id`, [c]))).id;
  const ex = (await one(svc(`insert into public.level_exams(level_id,slug,title,passing_score,status) values($1,'qa-second-exam','Examen QA 2',70,'published') returning id`, [lv]))).id;
  await svc(`insert into public.exam_attempts(user_id,exam_id,score,passed) values($1,$2,100,true)`, [MEMBER_B, ex]);
  assert.deepEqual([...await passedLevels(MEMBER_B)], [], 'aprobar el nivel 1 de otro curso no cuenta para el curso principal');
  return 'passedLevels del curso principal vacío para quien solo aprobó el otro curso';
});

await step('C86-02', 'diploma por número de nivel con dos cursos publicados', async () => {
  const d = await one(svc(`select id from public.issue_workspace_diploma($1,1)`, [PRO]));
  assert.ok(d.id);
  return 'emitido';
});

await db.end();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
console.log('JSON' + JSON.stringify({accounts: Object.keys(accounts), results}));
