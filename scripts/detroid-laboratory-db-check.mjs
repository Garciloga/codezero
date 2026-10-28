// Local-only RLS check for the Detroid laboratory DRAFT. In-memory PGlite; never touches remote.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG_A = id(1), ORG_B = id(2), TEAM_A = id(11), TEAM_A2 = id(12), TEAM_B = id(21);
const OWNER = id(101), REVIEWER = id(102), READER = id(103), MEMBER = id(104), OUTSIDER = id(201), SUSPENDED = id(105);
let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log('PASS', name); }
async function as(user, fn) {
  await db.exec(`begin; set local role authenticated; set local "request.jwt.claim.sub"='${user}';`);
  try { const r = await fn(); await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; }
}
async function rejects(fn, code) {
  let err; try { await fn(); } catch (e) { err = e; }
  assert.ok(err, 'expected rejection'); if (code) assert.match(String(err.message), new RegExp(code));
}
const journal = (assignment) => JSON.stringify({ organizationId: ORG_A, teamId: TEAM_A, assignmentId: assignment, revision: 1, submissions: [], audit: [], requests: {} });
const review = (user, assignment, expected, req, fp = 'f'.repeat(32), org = ORG_A, team = TEAM_A) =>
  as(user, () => db.query('select public.detroid_record_evaluation_review($1,$2,$3,$4,$5,$6,$7::jsonb) as r',
    [org, team, assignment, expected, req, fp, journal(assignment)]).then(x => x.rows[0].r));

try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema codezero_private;
  grant usage on schema auth, codezero_private to authenticated;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create table public.profiles(id uuid primary key references auth.users, status text not null);
  create table public.organizations(id uuid primary key, active boolean not null default true);
  create table public.organization_memberships(organization_id uuid references public.organizations, user_id uuid references auth.users,
    role text not null, active boolean not null default true, primary key(organization_id,user_id));
  create table public.organization_teams(id uuid primary key, organization_id uuid not null references public.organizations, unique(organization_id,id));
  create table public.organization_team_members(organization_id uuid, team_id uuid, user_id uuid, primary key(organization_id,team_id,user_id));
  grant usage on schema public to authenticated, anon;`);
  await db.exec(readFileSync(new URL('../supabase/drafts/2026-10/20261027220000_detroid_laboratory_rls_draft.sql', import.meta.url), 'utf8'));

  for (const u of [OWNER, REVIEWER, READER, MEMBER, OUTSIDER, SUSPENDED]) await db.query('insert into auth.users values ($1)', [u]);
  for (const u of [OWNER, REVIEWER, READER, MEMBER, OUTSIDER]) await db.query(`insert into public.profiles values ($1,'active')`, [u]);
  await db.query(`insert into public.profiles values ($1,'suspended')`, [SUSPENDED]);
  await db.exec(`insert into public.organizations values ('${ORG_A}',true),('${ORG_B}',true);
   insert into public.organization_teams values ('${TEAM_A}','${ORG_A}'),('${TEAM_A2}','${ORG_A}'),('${TEAM_B}','${ORG_B}');
   insert into public.organization_memberships values
    ('${ORG_A}','${OWNER}','owner',true),('${ORG_A}','${REVIEWER}','manager',true),('${ORG_A}','${READER}','manager',true),
    ('${ORG_A}','${MEMBER}','learner',true),('${ORG_A}','${SUSPENDED}','admin',true),('${ORG_B}','${OUTSIDER}','owner',true);
   insert into public.organization_team_members values ('${ORG_A}','${TEAM_A}','${MEMBER}'),('${ORG_A}','${TEAM_A}','${REVIEWER}');
   insert into codezero_private.laboratory_grants values
    ('${ORG_A}','${REVIEWER}','review','${TEAM_A}',true),('${ORG_A}','${READER}','read',null,true);
   insert into public.detroid_evaluation_journals values
    ('${ORG_A}','${TEAM_A}','assign_1','2026-10',1,'{}'::jsonb,now()),
    ('${ORG_A}','${TEAM_A}','assign_2','2026-09',1,'{}'::jsonb,now()),
    ('${ORG_A}','${TEAM_A2}','assign_3','2026-10',1,'{}'::jsonb,now()),
    ('${ORG_B}','${TEAM_B}','assign_b','2026-10',1,'{}'::jsonb,now());
   insert into public.detroid_team_review_seals values ('${ORG_A}','${TEAM_A}','2026-09',now(),'${OWNER}');`);

  const visible = u => as(u, () => db.query('select assignment_id from public.detroid_evaluation_journals order by 1').then(r => r.rows.map(x => x.assignment_id)));

  await check('owner sees all own-org journals, never another org', async () =>
    assert.deepEqual(await visible(OWNER), ['assign_1', 'assign_2', 'assign_3']));
  await check('team-scoped reviewer sees only their team', async () =>
    assert.deepEqual(await visible(REVIEWER), ['assign_1', 'assign_2']));
  await check('read grant, learner, suspended admin and other-org owner see nothing of org A', async () => {
    for (const u of [READER, MEMBER, SUSPENDED]) assert.deepEqual(await visible(u), []);
    assert.deepEqual(await visible(OUTSIDER), ['assign_b']);
  });
  await check('authenticated users cannot write journals, audit or seals directly', async () => {
    await rejects(() => as(OWNER, () => db.query(`update public.detroid_evaluation_journals set revision=9`)));
    await rejects(() => as(OWNER, () => db.query(`insert into public.detroid_team_review_seals values ($1,$2,'2026-10',now(),$3)`, [ORG_A, TEAM_A, OWNER])));
    await rejects(() => as(OWNER, () => db.query(`delete from public.detroid_evaluation_audit`)));
  });
  await check('reviewer records review: revision and audit advance atomically', async () => {
    assert.equal(await review(REVIEWER, 'assign_1', 1, 'review_1'), 2);
    const a = await db.query(`select sequence, actor_id from public.detroid_evaluation_audit where assignment_id='assign_1'`);
    assert.deepEqual(a.rows, [{ sequence: 2, actor_id: REVIEWER }]);
  });
  await check('same request replays idempotently; altered payload conflicts', async () => {
    assert.equal(await review(REVIEWER, 'assign_1', 1, 'review_1'), 2);
    await rejects(() => review(REVIEWER, 'assign_1', 1, 'review_1', 'e'.repeat(32)), 'IDEMPOTENCY_CONFLICT');
    await rejects(() => review(OWNER, 'assign_1', 1, 'review_1'), 'IDEMPOTENCY_CONFLICT');
  });
  await check('stale expected revision is rejected (compare-and-swap)', async () =>
    rejects(() => review(REVIEWER, 'assign_1', 1, 'review_2'), 'REVISION_CONFLICT'));
  await check('other team, other org, read-only and suspended get uniform NOT_FOUND', async () => {
    await rejects(() => review(REVIEWER, 'assign_3', 1, 'r_x', undefined, ORG_A, TEAM_A2), 'NOT_FOUND');
    await rejects(() => review(OUTSIDER, 'assign_1', 2, 'r_y'), 'NOT_FOUND');
    await rejects(() => review(READER, 'assign_1', 2, 'r_z'), 'NOT_FOUND');
    await rejects(() => review(SUSPENDED, 'assign_1', 2, 'r_s'), 'NOT_FOUND');
    await rejects(() => review(REVIEWER, 'missing', 1, 'r_m'), 'NOT_FOUND');
  });
  await check('revoked grant takes effect on the next call', async () => {
    await db.query(`update codezero_private.laboratory_grants set active=false where user_id=$1`, [REVIEWER]);
    await rejects(() => review(REVIEWER, 'assign_1', 2, 'review_3'), 'NOT_FOUND');
    assert.deepEqual(await visible(REVIEWER), []);
    await db.query(`update codezero_private.laboratory_grants set active=true where user_id=$1`, [REVIEWER]);
  });
  await check('deactivated membership or organization blocks even the owner', async () => {
    await db.query(`update public.organizations set active=false where id=$1`, [ORG_A]);
    assert.deepEqual(await visible(OWNER), []);
    await db.query(`update public.organizations set active=true where id=$1`, [ORG_A]);
  });
  await check('sealed cohort cannot be modified, even by the RPC', async () =>
    rejects(() => review(OWNER, 'assign_2', 1, 'review_sealed'), 'COHORT_SEALED'));
  await check('audit rows are immutable even for superuser path', async () =>
    rejects(() => db.query(`update public.detroid_evaluation_audit set actor_id=$1`, [OWNER]), 'AUDIT_IMMUTABLE'));
  await check('sealed facts only for sealed month, team-scoped reviewer, active members', async () => {
    const get = (u, m, team = TEAM_A, org = ORG_A) => as(u, () => db.query('select public.detroid_sealed_team_reviews($1,$2,$3) as r', [org, team, m]).then(r => r.rows[0].r));
    const sealed = await get(REVIEWER, '2026-09');
    assert.equal(sealed.cohortMonth, '2026-09'); assert.equal(sealed.evaluations.length, 1);
    assert.deepEqual(sealed.activeTeamMemberIds, [REVIEWER, MEMBER].sort());
    assert.match(sealed.sealedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.equal(await get(REVIEWER, '2026-10'), null);
    await rejects(() => get(READER, '2026-09'), 'NOT_FOUND');
    await rejects(() => get(OUTSIDER, '2026-09'), 'NOT_FOUND');
    await rejects(() => get(REVIEWER, '2026-09', TEAM_A2), 'NOT_FOUND');
    await db.query(`update public.organization_memberships set active=false where user_id=$1`, [MEMBER]);
    assert.deepEqual((await get(REVIEWER, '2026-09')).activeTeamMemberIds, [REVIEWER]);
  });
  await check('anon role cannot execute RPCs', async () => {
    await db.exec('begin; set local role anon;');
    let err; try { await db.query('select public.detroid_sealed_team_reviews($1,$2,$3)', [ORG_A, TEAM_A, '2026-09']); } catch (e) { err = e; }
    await db.exec('rollback'); assert.ok(err);
  });
  console.log(`detroid laboratory draft: ${passed} checks PASS (local PGlite only)`);
} finally { await db.close(); }
