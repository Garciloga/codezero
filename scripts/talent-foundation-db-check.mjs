// Disposable PGlite certification of the talent foundation migration: RBAC, cross-tenant and
// candidate isolation, ownership immutability, pipeline races. No network, no secrets, no prod.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {BASELINE_STUB, seedSql, users as u, ids, ORG_A, ORG_B, uuid} from '../tests/fixtures/talent-foundation.mjs';

const MIGRATION = 'supabase/migrations/20261105090000_talent_foundation.sql';
const db = new PGlite();
const as = async (user, fn) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
  try { return await fn(); } finally { await db.exec('reset role'); }
};
const count = async (user, table, where = 'true') =>
  as(user, async () => Number((await db.query(`select count(*)::int as n from ${table} where ${where}`)).rows[0].n));
const rejects = (p, reason) => assert.rejects(p, (e) => String(e?.message ?? e).includes(reason), 'expected ' + reason);
let passed = 0; const ok = (m) => { passed++; console.log('PASS ' + m); };

try {
  await db.exec(BASELINE_STUB);
  await rejects(db.exec(readFileSync(MIGRATION, 'utf8').replace('public.profiles', 'public.missing_profiles')), 'TALENT_PREFLIGHT');
  await db.exec('rollback');
  ok('preflight refuses an unvalidated baseline');
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  await rejects(db.exec(readFileSync(MIGRATION, 'utf8')), 'TALENT_PREFLIGHT');
  await db.exec('rollback');
  ok('migration is not re-appliable blindly');
  await db.exec(seedSql());

  // Every talent table has RLS; anon has nothing.
  const noRls = (await db.query(`select n.nspname||'.'||c.relname as t from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where c.relkind='r' and (c.relname like 'talent%' or n.nspname='talent_private') and not c.relrowsecurity`)).rows;
  assert.deepEqual(noRls, []);
  const anonGrants = (await db.query(`select table_name from information_schema.role_table_grants
    where grantee in ('anon','PUBLIC') and (table_name like 'talent%' or table_schema='talent_private')`)).rows;
  assert.deepEqual(anonGrants, []);
  const definers = (await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','talent_private') and p.prosecdef and (p.proname like 'talent%' or n.nspname='talent_private')`)).rows.map((r) => r.proname);
  assert.deepEqual(definers, ['log_pipeline_event']);
  ok('RLS on every table, nothing for anon, single justified SECURITY DEFINER');
  assert.equal(await count(null, 'public.talent_vacancies').catch(() => 0), 0);
  await rejects(as(null, () => db.query('select * from public.talent_candidates')), 'permission denied');
  ok('anon denied');

  // Cross-tenant reads.
  assert.equal(await count(u.ownerA, 'public.talent_vacancies'), 2);
  assert.equal(await count(u.ownerA, 'public.talent_vacancies', `organization_id='${ORG_B}'`), 0);
  assert.equal(await count(u.recruiterB, 'public.talent_candidates'), 1);
  assert.equal(await count(u.recruiterB, 'public.talent_applications', `organization_id='${ORG_A}'`), 0);
  assert.equal(await count(u.ownerA, 'public.talent_subscriptions'), 1);
  assert.equal(await count(u.recruiterA, 'public.talent_subscriptions'), 0);
  assert.equal(await count(u.learnerA, 'public.talent_vacancies'), 0);
  assert.equal(await count(u.outsider, 'public.talent_clients'), 0);
  ok('cross-tenant and non-talent members see nothing of other tenants');

  // user_metadata is ignored: every user carries {"talent_role":"owner"} in metadata.
  assert.equal(await count(u.outsider, 'public.talent_billing_events'), 0);
  assert.equal(await count(u.learnerA, 'public.talent_subscriptions'), 0);
  ok('editable user_metadata grants nothing');

  // Hiring manager scope.
  assert.equal(await count(u.hmA, 'public.talent_vacancies'), 1);
  assert.equal(await count(u.hmA, 'public.talent_applications'), 1);
  assert.equal(await count(u.hmA, 'public.talent_candidates'), 1);
  assert.equal(await count(u.hmA2, 'public.talent_assessments'), 0);
  assert.equal(await count(u.hmA, 'public.talent_placements'), 0);
  await rejects(as(u.hmA, () => db.query(`insert into public.talent_vacancies(organization_id,client_id,title,created_by) values ($1,$2,'X',$3)`, [ORG_A, ids.clientA, u.hmA])), 'row-level security');
  await as(u.hmA, () => db.query(`insert into public.talent_assessments(organization_id,application_id,author_id,competency,score) values ($1,$2,$3,'comms',70)`, [ORG_A, ids.appA, u.hmA]));
  await rejects(as(u.hmA, () => db.query(`insert into public.talent_assessments(organization_id,application_id,author_id,competency) values ($1,$2,$3,'x')`, [ORG_A, ids.appA2, u.hmA])), 'row-level security');
  ok('hiring_manager limited to assigned vacancies');

  // Candidate scope.
  assert.equal(await count(u.candidateA, 'public.talent_candidates'), 1);
  assert.equal(await count(u.candidateA, 'public.talent_applications'), 1);
  assert.equal(await count(u.candidateA, 'public.talent_assessments'), 0);
  assert.equal(await count(u.candidateA, 'public.talent_evidence'), 1);
  assert.equal(await count(u.candidateA, 'public.talent_offers'), 0, 'draft offers hidden');
  assert.equal(await count(u.candidateA, 'public.talent_vacancies'), 0);
  assert.equal(await count(u.candidateA, 'public.talent_pipeline_events'), 0);
  assert.equal(await count(u.candidateB, 'public.talent_applications', `organization_id='${ORG_A}'`), 0);
  await as(u.candidateA, () => db.query(`insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values ($1,$2,'processing',true,'v1',$3)`, [ORG_A, ids.candA, u.candidateA]));
  await rejects(as(u.candidateA, () => db.query(`insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values ($1,$2,'processing',true,'v1',$3)`, [ORG_A, ids.candA2, u.candidateA])), 'row-level security');
  const selfMove = await as(u.candidateA, () => db.query(`update public.talent_applications set stage='screening' where id=$1`, [ids.appA]));
  assert.equal(selfMove.affectedRows, 0);
  await rejects(as(u.candidateA, () => db.query(`insert into talent_private.candidate_links values ($1,$2,$3)`, [ORG_A, ids.candA2, u.candidateA])), 'permission denied');
  await as(u.candidateA, () => db.query(`insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values ($1,$2,'processing',false,'v1',$3)`, [ORG_A, ids.candA, u.candidateA]));
  const state = await as(u.candidateA, () => db.query(`select granted from public.talent_consent_state where candidate_id=$1 and purpose='processing'`, [ids.candA]));
  assert.equal(state.rows[0].granted, false);
  ok('candidate sees only own data, cannot self-link, consent ledger latest-wins');

  // Ownership: no cross-tenant references, no tenant moves.
  await rejects(as(u.recruiterA, () => db.query(`insert into public.talent_applications(organization_id,vacancy_id,candidate_id,created_by) values ($1,$2,$3,$4)`, [ORG_A, ids.vacancyA, ids.candB, u.recruiterA])), 'foreign key');
  await rejects(as(u.recruiterA, () => db.query(`insert into public.talent_applications(organization_id,vacancy_id,candidate_id,created_by) values ($1,$2,$3,$4)`, [ORG_B, ids.vacancyB, ids.candB, u.recruiterA])), 'row-level security');
  await rejects(as(u.recruiterA, () => db.query(`update public.talent_clients set organization_id=$1 where id=$2`, [ORG_B, ids.clientA])), 'TALENT_IMMUTABLE_OWNERSHIP');
  await rejects(as(u.recruiterA, () => db.query(`insert into public.talent_clients(organization_id,name,created_by) values ($1,'Spoof',$2)`, [ORG_A, u.ownerA])), 'row-level security');
  await rejects(as(u.recruiterA, () => db.query(`insert into public.talent_pipeline_events(organization_id,application_id,to_stage,version) values ($1,$2,'hired',9)`, [ORG_A, ids.appA])), 'permission denied');
  await rejects(as(u.ownerA, () => db.query(`insert into public.talent_placements(organization_id,application_id,offer_id,start_date,fee_cents) select $1,$2,id,current_date,1 from public.talent_offers limit 1`, [ORG_A, ids.appA])), 'permission denied');
  ok('composite FKs, immutable tenant, forged actor/event/money writes rejected');

  // Pipeline races: optimistic version, idempotent replay, state machine, duplicate apply.
  const move = (actor, v, stage, req) => as(actor, () => db.query('select public.talent_move_application_v1($1,$2,$3,$4) as r', [ids.appA, v, stage, req]));
  let r = (await move(u.recruiterA, 1, 'screening', uuid(501))).rows[0].r;
  assert.deepEqual([r.stage, r.version, r.replay], ['screening', 2, false]);
  r = (await move(u.recruiterA, 1, 'screening', uuid(501))).rows[0].r;
  assert.equal(r.replay, true);
  await rejects(move(u.ownerA, 1, 'interview', uuid(502)), 'TALENT_VERSION_CONFLICT');
  await rejects(move(u.recruiterA, 1, 'interview', uuid(501)), 'TALENT_IDEMPOTENCY_CONFLICT');
  await rejects(move(u.recruiterA, 2, 'hired', uuid(503)), 'TALENT_INVALID_TRANSITION');
  await rejects(move(u.hmA, 2, 'interview', uuid(504)), 'TALENT_NOT_FOUND');
  await rejects(move(u.recruiterB, 2, 'interview', uuid(505)), 'TALENT_NOT_FOUND');
  await rejects(as(u.recruiterA, () => db.query(`insert into public.talent_applications(organization_id,vacancy_id,candidate_id,created_by) values ($1,$2,$3,$4)`, [ORG_A, ids.vacancyA, ids.candA, u.recruiterA])), 'talent_applications_one_active_idx');
  const events = await as(u.recruiterA, () => db.query(`select from_stage,to_stage,version,actor_id from public.talent_pipeline_events where application_id=$1 order by version`, [ids.appA]));
  assert.deepEqual(events.rows.map((e) => e.to_stage), ['sourced', 'screening']);
  assert.equal(events.rows[1].actor_id, u.recruiterA);
  ok('optimistic concurrency, idempotent replay, state machine, single active application, audited events');

  // Hire requires accepted offer; only one accepted offer.
  for (const [v, s] of [[2, 'interview'], [3, 'shortlisted'], [4, 'offer']]) await move(u.recruiterA, v, s, uuid(600 + v));
  await rejects(move(u.recruiterA, 5, 'hired', uuid(610)), 'TALENT_HIRE_REQUIRES_ACCEPTED_OFFER');
  await db.exec(`set role service_role; update public.talent_offers set status='accepted' where application_id='${ids.appA}'; reset role;`);
  await rejects(db.exec(`set role service_role; insert into public.talent_offers(organization_id,application_id,status,salary_cents) values ('${ORG_A}','${ids.appA}','accepted',1)`), 'talent_offers_one_accepted_idx');
  await db.exec('reset role');
  r = (await move(u.recruiterA, 5, 'hired', uuid(611))).rows[0].r;
  assert.equal(r.stage, 'hired');
  await rejects(move(u.recruiterA, 6, 'rejected', uuid(612)), 'TALENT_INVALID_TRANSITION');
  ok('hire gated by a single accepted offer; terminal stages are final');

  // Revocation: deactivating the workspace membership removes talent access.
  await db.exec(`update public.organization_memberships set active=false where user_id='${u.recruiterA}'`);
  assert.equal(await count(u.recruiterA, 'public.talent_vacancies'), 0);
  await db.exec(`update public.profiles set status='suspended' where id='${u.ownerA}'`);
  assert.equal(await count(u.ownerA, 'public.talent_vacancies'), 0);
  ok('membership deactivation and profile suspension revoke talent access');

  await db.exec(readFileSync('supabase/rollbacks/20261105090000_talent_foundation.down.sql', 'utf8'));
  assert.equal((await db.query(`select to_regclass('public.talent_vacancies') as t`)).rows[0].t, null);
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  ok('rollback is clean and the migration re-applies reproducibly');
  console.log(`talent foundation: ${passed} checks passed`);
} catch (e) { console.error("FAIL", e?.message ?? e, e?.position ?? ""); process.exitCode = 1; } finally { await db.close(); }
