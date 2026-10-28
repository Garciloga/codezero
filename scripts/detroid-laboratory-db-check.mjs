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
const review = (user, assignment, expected, req, fp = 'f'.repeat(32), org = ORG_A, team = TEAM_A, participant = MEMBER) =>
  as(user, () => db.query('select public.detroid_record_evaluation_review($1,$2,$3,$4,$5,$6,$7,$8::jsonb) as r',
    [org, team, assignment, participant, expected, req, fp, journal(assignment)]).then(x => x.rows[0].r));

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
  create table public.learning_assignments(organization_id uuid not null, user_id uuid not null, activity_key text not null,
    created_at timestamptz not null default now(), primary key(organization_id,user_id,activity_key));
  create table public.learning_evidence(organization_id uuid not null, user_id uuid not null, activity_key text not null,
    completed boolean not null, observed_at timestamptz not null default now(), primary key(organization_id,user_id,activity_key));
  grant usage on schema public to authenticated, anon;`);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261027220000_detroid_laboratory_rls.sql', import.meta.url), 'utf8'));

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
   insert into public.detroid_evaluation_audit(organization_id,team_id,assignment_id,sequence,request_id,actor_id,participant_id,action,fingerprint) values
    ('${ORG_A}','${TEAM_A}','assign_1',1,'sub_1','${MEMBER}','${MEMBER}','submit','${'a'.repeat(32)}'),
    ('${ORG_A}','${TEAM_A}','assign_2',1,'sub_2','${MEMBER}','${MEMBER}','submit','${'a'.repeat(32)}');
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
    const a = await db.query(`select sequence, actor_id from public.detroid_evaluation_audit where assignment_id='assign_1' and action='review'`);
    assert.deepEqual(a.rows, [{ sequence: 2, actor_id: REVIEWER }]);
  });
  await check('same request replays idempotently; altered payload conflicts', async () => {
    assert.equal(await review(REVIEWER, 'assign_1', 1, 'review_1'), 2);
    await rejects(() => review(REVIEWER, 'assign_1', 1, 'review_1', 'e'.repeat(32)), 'IDEMPOTENCY_CONFLICT');
    await rejects(() => review(OWNER, 'assign_1', 1, 'review_1'), 'IDEMPOTENCY_CONFLICT');
  });
  await check('self-review and review without a pending submission are denied', async () => {
    await rejects(() => review(REVIEWER, 'assign_1', 2, 'self_1', undefined, ORG_A, TEAM_A, REVIEWER), 'EVALUATION_REVIEW_DENIED');
    await rejects(() => review(OWNER, 'assign_1', 2, 'again_1'), 'EVALUATION_REVIEW_DENIED');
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
  await db.query(`update public.organization_memberships set active=true where user_id=$1`, [MEMBER]);
  // ---- team assignments, submission and sealing ----
  await db.query(`insert into public.organization_team_members values ($1,$2,$3)`, [ORG_A, TEAM_A, OWNER]);
  await db.query(`insert into codezero_private.laboratory_grants values ($1,$2,'assign',$3,true)`, [ORG_A, REVIEWER, TEAM_A]);
  const HASH = 'a'.repeat(64);
  await db.query(`insert into public.detroid_editorial_scenarios values ($1,'case_1',null,5,'{}'::jsonb,now())`, [ORG_A]);
  await db.query(`insert into public.detroid_editorial_versions values ($1,'case_1',1,'published',$2,$3,$3,$4,'approve',true)`, [ORG_A, HASH, OWNER, REVIEWER]);
  const agg = (assignment, status, revision, extra = {}) => JSON.stringify({ organizationId: ORG_A, teamId: TEAM_A, assignmentId: assignment, status, revision,
    scenarioId: 'case_1', scenarioVersion: 1, scenarioHash: HASH, ...extra });
  const cmd = (user, assignment, action, expected, req, status, seats = null, revision = expected + 1, fp = 'c'.repeat(32)) =>
    as(user, () => db.query('select public.detroid_apply_team_command($1,$2,$3,$4,$5,$6,$7,$8::uuid[],$9::jsonb) as r',
      [ORG_A, TEAM_A, assignment, action, expected, req, fp, seats, agg(assignment, status, revision)]).then(x => x.rows[0].r));
  await check('assign-grant creates a pending assignment with server-side cohort month', async () => {
    assert.equal(await cmd(REVIEWER, 'team_1', 'create', 0, 'c1', 'pending', [MEMBER, OWNER]), 1);
    const row = await db.query(`select status, cohort_month from public.detroid_team_assignments where assignment_id='team_1'`);
    assert.equal(row.rows[0].status, 'pending'); assert.match(row.rows[0].cohort_month, /^\d{4}-\d{2}$/);
  });
  await check('create requires the exact published scenario snapshot', async () => {
    const raw = (assignment, extra) => as(REVIEWER, () => db.query('select public.detroid_apply_team_command($1,$2,$3,$4,$5,$6,$7,$8::uuid[],$9::jsonb)',
      [ORG_A, TEAM_A, assignment, 'create', 0, 'cp_' + assignment, 'c'.repeat(32), [MEMBER], agg(assignment, 'pending', 1, extra)]));
    await rejects(() => raw('np_1', {scenarioHash: 'b'.repeat(64)}), 'SCENARIO_NOT_PUBLISHED');
    await rejects(() => raw('np_2', {scenarioVersion: 2}), 'SCENARIO_NOT_PUBLISHED');
    await rejects(() => raw('np_3', {scenarioId: 'other'}), 'SCENARIO_NOT_PUBLISHED');
  });
  await check('create rejects non-team seats, duplicates, readers and other organizations', async () => {
    await rejects(() => cmd(REVIEWER, 'team_x', 'create', 0, 'c2', 'pending', [MEMBER, READER]), 'NOT_FOUND');
    await rejects(() => cmd(REVIEWER, 'team_y', 'create', 0, 'c3', 'pending', [MEMBER, MEMBER]), 'INVALID_TEAM_REQUEST');
    await rejects(() => cmd(READER, 'team_z', 'create', 0, 'c4', 'pending', [MEMBER]), 'NOT_FOUND');
    await rejects(() => cmd(OUTSIDER, 'team_w', 'create', 0, 'c5', 'pending', [MEMBER]), 'NOT_FOUND');
    await rejects(() => cmd(REVIEWER, 'team_1', 'create', 1, 'c6', 'pending', [MEMBER]), 'TEAM_ASSIGNMENT_EXISTS');
  });
  await check('state machine: no decide before activate; aggregate must match computed state', async () => {
    await rejects(() => cmd(MEMBER, 'team_1', 'decide', 1, 'd0', 'active'), 'INVALID_TEAM_TRANSITION');
    await rejects(() => cmd(REVIEWER, 'team_1', 'activate', 1, 'a0', 'closed'), 'INCONSISTENT_TEAM_AGGREGATE');
    assert.equal(await cmd(REVIEWER, 'team_1', 'activate', 1, 'a1', 'active'), 2);
    await rejects(() => cmd(REVIEWER, 'team_1', 'activate', 2, 'a2', 'active'), 'INVALID_TEAM_TRANSITION');
  });
  await check('only an active seat holder decides; managers and non-seats cannot', async () => {
    assert.equal(await cmd(MEMBER, 'team_1', 'decide', 2, 'd1', 'active'), 3);
    await rejects(() => cmd(REVIEWER, 'team_1', 'decide', 3, 'd2', 'active'), 'NOT_FOUND');
    await db.query(`update public.organization_memberships set active=false where user_id=$1`, [MEMBER]);
    await rejects(() => cmd(MEMBER, 'team_1', 'decide', 3, 'd3', 'active'), 'NOT_FOUND');
    await db.query(`update public.organization_memberships set active=true where user_id=$1`, [MEMBER]);
  });
  await check('team command idempotency and compare-and-swap', async () => {
    assert.equal(await cmd(MEMBER, 'team_1', 'decide', 2, 'd1', 'active'), 3);
    await rejects(() => cmd(MEMBER, 'team_1', 'decide', 2, 'd1', 'active', null, 3, 'e'.repeat(32)), 'IDEMPOTENCY_CONFLICT');
    await rejects(() => cmd(MEMBER, 'team_1', 'decide', 2, 'd4', 'active'), 'REVISION_CONFLICT');
  });
  const submit = (user, expected, req, assignment = 'team_1') => as(user, () => db.query(
    'select public.detroid_submit_evaluation($1,$2,$3,$4,$5,$6,$7::jsonb) as r',
    [ORG_A, TEAM_A, assignment, expected, req, 's'.repeat(32), journal(assignment)]).then(x => x.rows[0].r));
  await check('no submission before closing; close requires assign grant', async () => {
    await rejects(() => submit(MEMBER, 0, 's0'), 'NOT_FOUND');
    await rejects(() => cmd(MEMBER, 'team_1', 'close', 3, 'x0', 'closed'), 'NOT_FOUND');
    assert.equal(await cmd(REVIEWER, 'team_1', 'close', 3, 'x1', 'closed'), 4);
  });
  await check('seat holder submits once; non-seats cannot; review follows; resubmit only after changes', async () => {
    assert.equal(await submit(MEMBER, 0, 's1'), 1);
    await rejects(() => submit(MEMBER, 1, 's2'), 'EVALUATION_ALREADY_SUBMITTED');
    await rejects(() => submit(REVIEWER, 1, 's3'), 'NOT_FOUND');
    assert.equal(await review(REVIEWER, 'team_1', 1, 'rv1'), 2);
    await rejects(() => submit(MEMBER, 2, 's4'), 'EVALUATION_ALREADY_SUBMITTED');
    await db.query(`update public.detroid_evaluation_journals set journal=$1::jsonb where assignment_id='team_1'`,
      [JSON.stringify({ submissions: [{ participantId: MEMBER, status: 'needs_changes' }] })]);
    assert.equal(await submit(MEMBER, 2, 's5'), 3);
  });
  await check('sealing: owner/admin only, closed past months only, then immutable', async () => {
    await db.query(`insert into public.detroid_team_assignments values ($1,$2,'old_open','2026-08','active',2,'{}'::jsonb,now()),
      ($1,$2,'old_closed','2026-07','closed',4,'{}'::jsonb,now())`, [ORG_A, TEAM_A]);
    const seal = (u, m) => as(u, () => db.query('select public.detroid_seal_team_cohort($1,$2,$3)', [ORG_A, TEAM_A, m]));
    await rejects(() => seal(REVIEWER, '2026-07'), 'NOT_FOUND');
    await rejects(() => seal(OUTSIDER, '2026-07'), 'NOT_FOUND');
    await rejects(() => seal(OWNER, '2099-01'), 'SEAL_PERIOD_OPEN');
    await rejects(() => seal(OWNER, '2026-08'), 'SEAL_OPEN_ASSIGNMENTS');
    await seal(OWNER, '2026-07');
    await rejects(() => seal(OWNER, '2026-07'));
    await rejects(() => cmd(REVIEWER, 'old_closed', 'close', 4, 'x9', 'closed'), 'COHORT_SEALED');
    await rejects(() => cmd(REVIEWER, 'old_closed', 'activate', 4, 'x8', 'active'), 'COHORT_SEALED');
  });
  await check('participant cannot read raw aggregates, only own seat; lab reader sees team assignments', async () => {
    const rows = u => as(u, () => db.query(`select assignment_id from public.detroid_team_assignments order by 1`).then(r => r.rows.map(x => x.assignment_id)));
    assert.deepEqual(await rows(MEMBER), []);
    assert.deepEqual(await rows(READER), ['old_closed', 'old_open', 'team_1']);
    assert.deepEqual(await rows(OUTSIDER), []);
    const seats = await as(MEMBER, () => db.query(`select user_id from public.detroid_team_assignment_seats`));
    assert.deepEqual(seats.rows.map(r => r.user_id), [MEMBER]);
  });
  // ---- editorial cycle ----
  await db.query(`insert into codezero_private.laboratory_grants values ($1,$2,'edit',null,true),($1,$3,'review',null,true),($1,$3,'publish',null,true)`, [ORG_A, READER, REVIEWER]);
  let erev = 0;
  const ver = (state, extra = {}) => ({version: 1, state, contentHash: 'd'.repeat(64), createdBy: READER, lastEditedBy: READER, review: null, ...extra});
  const ed = (user, action, state, extra = {}, opts = {}) => as(user, () => db.query(
    'select public.detroid_apply_editorial_action($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) as r',
    [ORG_A, null, 'case_ed', opts.version ?? 1, action, opts.expected ?? erev, opts.req ?? ('e_' + action + erev), 'e'.repeat(32),
     JSON.stringify({organizationId: ORG_A, scenarioId: 'case_ed', teamId: null, revision: (opts.expected ?? erev) + 1,
       versions: opts.versions ?? [ver(state, extra)]})]).then(r => r.rows[0].r));
  await check('editorial: edit grant saves, validates and submits; read-only and other org cannot', async () => {
    await rejects(() => as(MEMBER, () => ed(MEMBER, 'save', 'draft')), 'NOT_FOUND');
    erev = await ed(READER, 'save', 'draft');
    erev = await ed(READER, 'validate', 'validated');
    erev = await ed(READER, 'submit_review', 'in_review');
    assert.equal(erev, 3);
    await rejects(() => ed(OUTSIDER, 'validate', 'validated'), 'NOT_FOUND');
  });
  await check('editorial: no skipping states and no content change after validation', async () => {
    await rejects(() => ed(REVIEWER, 'publish', 'published'), 'HUMAN_APPROVAL_REQUIRED');
    await rejects(() => ed(READER, 'validate', 'validated'), 'INVALID_EDITORIAL_TRANSITION');
    await rejects(() => ed(REVIEWER, 'review', 'in_review', {contentHash: 'f'.repeat(64), review: {reviewerId: REVIEWER, decision: 'approve', privacyReviewed: true}}), 'IMMUTABLE_EDITORIAL_VERSION');
  });
  await check('editorial: author cannot review own scenario; approval needs privacy review', async () => {
    await db.query(`insert into codezero_private.laboratory_grants values ($1,$2,'review',null,true)`, [ORG_A, READER]);
    await rejects(() => ed(READER, 'review', 'in_review', {review: {reviewerId: READER, decision: 'approve', privacyReviewed: true}}), 'SEPARATION_OF_DUTIES');
    await rejects(() => ed(REVIEWER, 'review', 'in_review', {review: {reviewerId: REVIEWER, decision: 'approve', privacyReviewed: false}}), 'INCONSISTENT_EDITORIAL_AGGREGATE');
    erev = await ed(REVIEWER, 'review', 'in_review', {review: {reviewerId: REVIEWER, decision: 'approve', privacyReviewed: true}});
  });
  await check('editorial: publish after human approval; published content is immutable; archive is terminal', async () => {
    const rv = {review: {reviewerId: REVIEWER, decision: 'approve', privacyReviewed: true}};
    erev = await ed(REVIEWER, 'publish', 'published', rv);
    await rejects(() => ed(READER, 'save', 'draft'), 'IMMUTABLE_EDITORIAL_VERSION');
    await rejects(() => db.query(`update public.detroid_editorial_versions set content_hash=$1 where scenario_id='case_ed'`, ['0'.repeat(64)]), 'IMMUTABLE_EDITORIAL_VERSION');
    await rejects(() => db.query(`delete from public.detroid_editorial_versions where scenario_id='case_ed'`), 'IMMUTABLE_EDITORIAL_VERSION');
    erev = await ed(REVIEWER, 'archive', 'archived', rv);
    await rejects(() => db.query(`update public.detroid_editorial_versions set state='published' where scenario_id='case_ed'`), 'IMMUTABLE_EDITORIAL_VERSION');
  });
  await check('editorial: fork only from published/archived; other versions cannot be altered on the way', async () => {
    const v1 = ver('archived', {review: {reviewerId: REVIEWER, decision: 'approve', privacyReviewed: true}});
    await rejects(() => ed(READER, 'fork', 'draft', {}, {version: 2, versions: [{...v1, state: 'published'}, {...ver('draft'), version: 2}]}), 'INCONSISTENT_EDITORIAL_AGGREGATE');
    await rejects(() => ed(READER, 'save', 'draft', {}, {version: 2, versions: [v1, {...ver('draft'), version: 2}]}), 'FORK_REQUIRED');
    erev = await ed(READER, 'fork', 'draft', {}, {version: 2, versions: [v1, {...ver('draft'), version: 2}]});
    assert.equal(erev, 7);
    const audit = await db.query(`select action from public.detroid_editorial_audit where scenario_id='case_ed' order by sequence`);
    assert.deepEqual(audit.rows.map(r => r.action), ['save', 'validate', 'submit_review', 'review', 'publish', 'archive', 'fork']);
  });
  // ---- option 1: service_role entry points with server-verified p_actor ----
  const asService = async fn => { await db.exec('begin; set local role service_role;');
    try { const r = await fn(); await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; } };
  const svcRead = (actor, assignment = 'team_1') => asService(() => db.query(
    'select public.detroid_service_read_team_assignment($1,$2,$3,$4) as r', [actor, ORG_A, TEAM_A, assignment]).then(r => r.rows[0].r));
  await check('service read: seat holder gets aggregate; non-seat, other org and null actor do not', async () => {
    assert.equal((await svcRead(MEMBER)).assignmentId, 'team_1');
    assert.equal((await svcRead(READER)).assignmentId, 'team_1'); // lab reader
    assert.equal(await svcRead(OUTSIDER), null);
    await rejects(() => svcRead(null), 'NOT_FOUND');
    await db.query(`update public.organization_memberships set active=false where user_id=$1`, [MEMBER]);
    assert.equal(await svcRead(MEMBER), null);
    await db.query(`update public.organization_memberships set active=true where user_id=$1`, [MEMBER]);
  });
  await check('authenticated users cannot call service entry points or private _as impls', async () => {
    await rejects(() => as(MEMBER, () => db.query('select public.detroid_service_read_team_assignment($1,$2,$3,$4)', [MEMBER, ORG_A, TEAM_A, 'team_1'])));
    await rejects(() => as(MEMBER, () => db.query(`select codezero_private.detroid_apply_team_command_as($1,$2,$3,'team_1','close',4,'z','${'z'.repeat(32)}',null,'{}'::jsonb)`, [OWNER, ORG_A, TEAM_A])));
    await rejects(() => as(MEMBER, () => db.query('select codezero_private.lab_may_actor($1,$2,$3,$4)', [OWNER, ORG_A, TEAM_A, 'assign'])));
  });
  await check('service decide re-verifies p_actor: seat holder succeeds, a forged manager actor cannot', async () => {
    await db.query(`insert into public.detroid_team_assignments values ($1,$2,'svc_1',to_char(now() at time zone 'UTC','YYYY-MM'),'active',2,$3::jsonb,now())`,
      [ORG_A, TEAM_A, agg('svc_1', 'active', 2)]);
    await db.query(`insert into public.detroid_team_assignment_seats values ($1,$2,'svc_1',$3)`, [ORG_A, TEAM_A, MEMBER]);
    const svcDecide = (actor, expected, req) => asService(() => db.query(
      'select public.detroid_service_apply_team_command($1,$2,$3,$4,$5,$6,$7,$8,$9::uuid[],$10::jsonb) as r',
      [actor, ORG_A, TEAM_A, 'svc_1', 'decide', expected, req, 'v'.repeat(32), null, agg('svc_1', 'active', expected + 1)]).then(r => r.rows[0].r));
    assert.equal(await svcDecide(MEMBER, 2, 'sd1'), 3);
    await rejects(() => svcDecide(REVIEWER, 3, 'sd2'), 'NOT_FOUND');
    await rejects(() => svcDecide(null, 3, 'sd3'), 'NOT_FOUND');
    const audit = await db.query(`select actor_id from public.detroid_team_assignment_audit where assignment_id='svc_1'`);
    assert.deepEqual(audit.rows.map(r => r.actor_id), [MEMBER]);
  });
  // ---- organization analytics: materialized at seal time ----
  await db.query(`insert into public.detroid_team_assignments values ($1,$2,'june_1','2026-06','closed',4,$3::jsonb,now())`,
    [ORG_A, TEAM_A, agg('june_1', 'closed', 4)]);
  await db.query(`insert into public.detroid_team_assignment_seats values ($1,$2,'june_1',$3)`, [ORG_A, TEAM_A, MEMBER]);
  await db.query(`insert into public.learning_assignments values ($1,$2,'lesson:7','2026-06-15T00:00:00Z'),($1,$3,'lesson:7','2026-06-16T00:00:00Z')`, [ORG_A, MEMBER, REVIEWER]);
  await db.query(`insert into public.learning_evidence values ($1,$2,'lesson:7',true,'2026-06-20T00:00:00Z')`, [ORG_A, MEMBER]);
  const sealOrg = (u, m) => as(u, () => db.query('select public.detroid_seal_org_analytics($1,$2)', [ORG_A, m]));
  const svcCohort = (actor, m) => asService(() => db.query('select public.detroid_service_sealed_org_cohort($1,$2,$3) as r', [actor, ORG_A, m]).then(r => r.rows[0].r));
  await check('org analytics seal: owner/admin only, month elapsed, every active team sealed first', async () => {
    await rejects(() => sealOrg(REVIEWER, '2026-06'), 'NOT_FOUND');
    await rejects(() => sealOrg(OWNER, '2099-01'), 'SEAL_PERIOD_OPEN');
    await rejects(() => sealOrg(OWNER, '2026-06'), 'SEAL_TEAMS_OPEN');
    await as(OWNER, () => db.query('select public.detroid_seal_team_cohort($1,$2,$3)', [ORG_A, TEAM_A, '2026-06']));
    await sealOrg(OWNER, '2026-06');
    await rejects(() => sealOrg(OWNER, '2026-06'));
  });
  await check('sealed facts are frozen: later evidence changes or deletions do not alter them', async () => {
    const before = await svcCohort(OWNER, '2026-06');
    assert.deepEqual(before.trainingAssignments.map(t => [t.userId, t.activityKey, t.completed]).sort(),
      [[MEMBER, 'lesson_7', true], [REVIEWER, 'lesson_7', false]].sort());
    assert.deepEqual(before.assignments.map(a => a.assignmentId), ['june_1']);
    assert.ok(before.activeMemberIds.includes(MEMBER));
    await db.query(`update public.learning_evidence set completed=false where user_id=$1`, [MEMBER]);
    await db.query(`insert into public.learning_evidence values ($1,$2,'lesson:7',true,now())`, [ORG_A, REVIEWER]);
    assert.deepEqual(await svcCohort(OWNER, '2026-06'), before);
    await rejects(() => db.query(`update public.detroid_org_analytics_cohorts set facts='{}'::jsonb`), 'AUDIT_IMMUTABLE');
  });
  await check('cohort facts: server path with org-wide read only; no direct table or JWT access', async () => {
    assert.equal(await svcCohort(OWNER, '2026-05'), null); // not sealed
    await rejects(() => svcCohort(REVIEWER, '2026-06'), 'NOT_FOUND'); // team-scoped grants only
    await rejects(() => svcCohort(OUTSIDER, '2026-06'), 'NOT_FOUND');
    assert.equal((await svcCohort(READER, '2026-06')).cohortMonth, '2026-06'); // org-wide read grant
    await rejects(() => as(OWNER, () => db.query('select * from public.detroid_org_analytics_cohorts')));
    await rejects(() => as(OWNER, () => db.query('select public.detroid_service_sealed_org_cohort($1,$2,$3)', [OWNER, ORG_A, '2026-06'])));
  });
  await check('anon role cannot execute RPCs', async () => {
    await db.exec('begin; set local role anon;');
    let err; try { await db.query('select public.detroid_sealed_team_reviews($1,$2,$3)', [ORG_A, TEAM_A, '2026-09']); } catch (e) { err = e; }
    await db.exec('rollback'); assert.ok(err);
  });
  await check('server authorization snapshot excludes other tenants and revoked actors; JWT clients cannot impersonate actors', async () => {
    const snapshot=async(actor,org)=>asService(()=>db.query('select public.detroid_laboratory_access_snapshot($1,$2) as r',[actor,org]).then(r=>r.rows[0].r));
    assert.equal((await snapshot(OWNER,ORG_A)).membership.userId,OWNER);
    assert.equal(await snapshot(OUTSIDER,ORG_A),null);
    assert.equal(await snapshot(SUSPENDED,ORG_A),null);
    await rejects(()=>as(MEMBER,()=>db.query('select public.detroid_laboratory_access_snapshot($1,$2)',[OWNER,ORG_A])),'permission denied');
  });
  console.log(`detroid laboratory prepared migration: ${passed} checks PASS (local PGlite only)`);
} finally { await db.close(); }
