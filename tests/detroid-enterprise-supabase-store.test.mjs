// Real TS services + real draft SQL in local PGlite, through a minimal Supabase-shaped client.
// Never touches a remote database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {editorialHash} from '../lib/detroid/enterprise/versioning.ts';
import {corporateTeamService} from '../lib/detroid/enterprise/team-simulation.ts';
import {teamRecommendationService} from '../lib/detroid/enterprise/team-recommendations.ts';
import {supabaseTeamJournalRepository, supabaseEvaluationRepository, supabaseSealedTeamReviewSource} from '../lib/detroid/enterprise/supabase-laboratory-store.ts';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = id(1), ORG_B = id(2), TEAM = id(11), TEAM_B = id(21);
const ADMIN = id(101), LEAD = id(102), ANALYST = id(103), MANAGER = id(104), OUTSIDER = id(201);
const CASTS = {p_org: 'uuid', p_team: 'uuid', p_participant: 'uuid', p_seats: 'uuid[]', p_next: 'jsonb',
  p_expected_revision: 'integer', p_assignment: 'text', p_action: 'text', p_request_id: 'text', p_fingerprint: 'text', p_month: 'text'};

let db;
async function as(user, fn) {
  await db.exec(`begin; set local role authenticated; set local "request.jwt.claim.sub"='${user}';`);
  try { const r = await fn(); await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; }
}
/** Supabase-shaped client bound to one user's JWT. Only the subset the adapter uses. */
function clientFor(user) {
  const wrap = async fn => { try { return {data: await as(user, fn), error: null}; } catch (e) { return {data: null, error: {code: e.code, message: e.message}}; } };
  return {
    rpc(fn, args) {
      const names = Object.keys(args);
      const values = names.map(n => args[n] === null ? null : CASTS[n] === 'jsonb' ? JSON.stringify(args[n]) :
        CASTS[n] === 'uuid[]' ? '{' + args[n].join(',') + '}' : args[n]);
      const sql = `select public.${fn}(${names.map((n, i) => `${n}=>$${i + 1}::${CASTS[n]}`).join(',')}) as r`;
      return wrap(() => db.query(sql, values).then(r => r.rows[0].r));
    },
    from(table) {
      return {select(column) {
        const filters = [];
        const chain = {eq(c, v) { filters.push([c, v]); return chain; },
          maybeSingle: () => wrap(() => db.query(`select ${column} from public.${table} where ${filters.map(([c], i) => `${c}=$${i + 1}`).join(' and ')}`,
            filters.map(([, v]) => v)).then(r => r.rows[0] ?? null))};
        return chain;
      }};
    },
  };
}

test.before(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema codezero_private;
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
  for (const u of [ADMIN, LEAD, ANALYST, MANAGER, OUTSIDER]) {
    await db.query('insert into auth.users values ($1)', [u]); await db.query(`insert into public.profiles values ($1,'active')`, [u]);
  }
  await db.exec(`insert into public.organizations values ('${ORG}',true),('${ORG_B}',true);
   insert into public.organization_teams values ('${TEAM}','${ORG}'),('${TEAM_B}','${ORG_B}');
   insert into public.organization_memberships values ('${ORG}','${ADMIN}','admin',true),('${ORG}','${LEAD}','learner',true),
    ('${ORG}','${ANALYST}','learner',true),('${ORG}','${MANAGER}','manager',true),('${ORG_B}','${OUTSIDER}','owner',true);
   insert into public.organization_team_members values ('${ORG}','${TEAM}','${LEAD}'),('${ORG}','${TEAM}','${ANALYST}');
   insert into codezero_private.laboratory_grants values ('${ORG}','${MANAGER}','review','${TEAM}',true);`);
});
test.after(async () => { await db?.close(); });

function teamService(user) {
  // Access/roster read the same PGlite tables the SQL policies use (one source of truth).
  const access = {async loadAccessSnapshot(userId, organizationId) {
    const q = async (sql, p) => (await db.query(sql, p)).rows[0] ?? null;
    return {profile: await q('select id, status from public.profiles where id=$1', [userId]),
      organization: await q('select id, active from public.organizations where id=$1', [organizationId]),
      membership: await q('select user_id as "userId", organization_id as "organizationId", role, active from public.organization_memberships where user_id=$1 and organization_id=$2', [userId, organizationId]),
      laboratoryGrants: (await db.query(`select user_id as "userId", organization_id as "organizationId", permission, team_id as "teamId", active
        from codezero_private.laboratory_grants where user_id=$1 and organization_id=$2`, [userId, organizationId])).rows};
  }};
  const roster = {async member(userId, orgId, teamId) {
    const r = (await db.query(`select 1 from public.organization_team_members tm join public.organization_memberships m
      on m.organization_id=tm.organization_id and m.user_id=tm.user_id where tm.user_id=$1 and tm.organization_id=$2 and tm.team_id=$3 and m.active`, [userId, orgId, teamId])).rows[0];
    return r ? {userId, organizationId: orgId, teamId, profileActive: true, organizationActive: true, membershipActive: true, teamActive: true, teamMemberActive: true} : null;
  }};
  const scenario = structuredClone(FIRST_CHAPTER); scenario.id = 'corp_case';
  const content = {organizationId: ORG, teamId: TEAM, id: 'corp_case', version: 1, scenario, template: {id: 'approved', version: 1, approved: true}, state: 'draft',
    actors: [{id: 'lead', fictionalRole: 'Responsable ficticio', goal: 'Coordinar'}, {id: 'analyst', fictionalRole: 'Analista ficticio', goal: 'Investigar'}],
    constraints: [], rubrics: [{id: 'r', criterion: 'Revisión', evidenceToReview: 'Razón', requiresHumanReview: true}],
    bindings: {nodeActors: {request: ['lead'], findings: ['analyst'], coordination: ['lead'], commitment: ['analyst'], review: ['lead']}, choiceConstraints: {}},
    syntheticAttestation: {claimedBy: ADMIN, verified: false, humanReviewRequired: true}};
  const published = {version: 1, state: 'published', content, contentHash: editorialHash(content), createdBy: ADMIN, lastEditedBy: ADMIN,
    review: {reviewerId: MANAGER, decision: 'approve', rationale: 'Revisión humana', privacyReviewed: true, at: '2026-10-27T10:00:00.000Z'},
    publishedAt: '2026-10-27T10:00:00.000Z', archivedAt: null};
  const scenarios = {async version(_s, sid, v) { return sid === 'corp_case' && v === 1 ? structuredClone(published) : null; }};
  return {service: corporateTeamService({access, roster, scenarios, repository: supabaseTeamJournalRepository(clientFor(user)),
    clock: () => new Date().toISOString()}), access};
}
const scope = a => ({organizationId: ORG, teamId: TEAM, assignmentId: a});
const seats = [{userId: LEAD, fictionalActorId: 'lead'}, {userId: ANALYST, fictionalActorId: 'analyst'}];

test('admin creates and activates through TS service -> adapter -> RPC; audit matches', async () => {
  const {service} = teamService(ADMIN);
  let r = await service.create(ADMIN, scope('flow_1'), {requestId: 'c1', expectedRevision: 0}, 'corp_case', 1, seats);
  assert.equal(r.status, 'pending'); assert.equal(r.revision, 1);
  r = await service.activate(ADMIN, scope('flow_1'), {requestId: 'a1', expectedRevision: 1});
  assert.equal(r.status, 'active'); assert.equal(r.revision, 2);
  const audit = (await db.query(`select sequence, action, actor_id from public.detroid_team_assignment_audit where assignment_id='flow_1' order by sequence`)).rows;
  assert.deepEqual(audit.map(a => [a.sequence, a.action, a.actor_id]), [[1, 'create', ADMIN], [2, 'activate', ADMIN]]);
  const seatRows = (await db.query(`select user_id from public.detroid_team_assignment_seats where assignment_id='flow_1' order by 1`)).rows;
  assert.deepEqual(seatRows.map(s => s.user_id), [LEAD, ANALYST].sort());
});
test('idempotent replay writes nothing; stale revision loses the CAS', async () => {
  const {service} = teamService(ADMIN);
  const again = await service.activate(ADMIN, scope('flow_1'), {requestId: 'a1', expectedRevision: 1});
  assert.equal(again.revision, 2);
  assert.equal((await db.query(`select count(*)::int as n from public.detroid_team_assignment_audit where assignment_id='flow_1'`)).rows[0].n, 2);
  await assert.rejects(service.close(ADMIN, scope('flow_1'), {requestId: 'x1', expectedRevision: 1}), /REVISION_CONFLICT/);
});
test('the database rejects a write even if the TS layer were bypassed for another org', async () => {
  const repo = supabaseTeamJournalRepository(clientFor(OUTSIDER));
  assert.equal(await repo.read(scope('flow_1')), null); // RLS: invisible across tenants
  const forged = {...scope('flow_1'), revision: 3, status: 'closed', seats, decisions: [], scenarioId: 'corp_case', scenarioVersion: 1, scenarioHash: 'x',
    audit: [{sequence: 3, actorId: OUTSIDER, action: 'close', requestId: 'evil', scenarioVersion: 1, at: new Date().toISOString()}],
    requests: {evil: {actorId: OUTSIDER, fingerprint: 'f'.repeat(32), receipt: {}}}};
  // The adapter fails closed first (the forged step does not follow the visible state)...
  await assert.rejects(repo.transaction(scope('flow_1'), async () => ({next: forged, result: null})), /TEAM_STORE_UNAVAILABLE/);
  // ...and the database independently refuses the same write sent straight to the RPC.
  const {error} = await clientFor(OUTSIDER).rpc('detroid_apply_team_command', {p_org: ORG, p_team: TEAM, p_assignment: 'flow_1',
    p_action: 'close', p_expected_revision: 2, p_request_id: 'evil', p_fingerprint: 'f'.repeat(32), p_seats: null, p_next: forged});
  assert.match(error.message, /NOT_FOUND/);
});
test('KNOWN GAP: participant decide is blocked because raw aggregates are lab-reader only', async () => {
  const {service} = teamService(LEAD);
  await assert.rejects(service.submit(LEAD, scope('flow_1'), {requestId: 'd1', expectedRevision: 2},
    {requestId: 'd1', node: 'request', choice: 'investigate', reason: 'Evalué los hechos y las alternativas.', confidence: 80, assistance: 'independent'}),
    // RLS hides the row, the service sees "no assignment" and reports a revision conflict.
    /REVISION_CONFLICT|NOT_FOUND/);
  assert.equal((await db.query(`select revision from public.detroid_team_assignments where assignment_id='flow_1'`)).rows[0].revision, 2);
});
test('evaluation adapter refuses journals whose stored tenancy disagrees with the row key', async () => {
  await db.query(`insert into public.detroid_evaluation_journals values ($1,$2,'eval_bad','2026-10',1,$3::jsonb,now())`,
    [ORG, TEAM, JSON.stringify({organizationId: ORG_B, teamId: TEAM, assignmentId: 'eval_bad'})]);
  await assert.rejects(supabaseEvaluationRepository(clientFor(MANAGER)).read(scope('eval_bad')), /EVALUATION_STORE_UNAVAILABLE/);
});
test('sealed source adapter feeds team recommendations end to end, k-safe', async () => {
  const members = Array.from({length: 12}, (_, i) => id(300 + i));
  for (const u of members) {
    await db.query('insert into auth.users values ($1)', [u]); await db.query(`insert into public.profiles values ($1,'active')`, [u]);
    await db.query(`insert into public.organization_memberships values ($1,$2,'learner',true)`, [ORG, u]);
    await db.query(`insert into public.organization_team_members values ($1,$2,$3)`, [ORG, TEAM, u]);
  }
  const journal = {organizationId: ORG, teamId: TEAM, assignmentId: 'sealed_1', revision: 24, audit: [], requests: {},
    submissions: members.map((u, i) => ({participantId: u, revision: 2, status: 'reviewed', submittedAt: '2026-09-10T00:00:00.000Z', deliverables: [],
      review: {outcome: 'reviewed', reviewerId: MANAGER, reviewedAt: '2026-09-12T00:00:00.000Z', notes: 'n', rubricFindings: [], learningNotes: [],
        developmentActions: i < 6 ? [{activityKey: 'handoffs', rationale: 'r'}] : []}}))};
  await db.query(`insert into public.detroid_evaluation_journals values ($1,$2,'sealed_1','2026-09',24,$3::jsonb,now())`, [ORG, TEAM, JSON.stringify(journal)]);
  await db.query(`insert into public.detroid_team_review_seals values ($1,$2,'2026-09','2026-10-01T00:00:00Z',$3)`, [ORG, TEAM, ADMIN]);
  const {access} = teamService(MANAGER);
  const svc = teamRecommendationService({access, source: supabaseSealedTeamReviewSource(clientFor(MANAGER)),
    catalog: {async findActivity(key) { return key === 'handoffs' ? {key, active: true} : null; }}, clock: () => '2026-10-27T00:00:00.000Z'});
  const report = await svc.report(MANAGER, ORG, TEAM, '2026-09');
  assert.deepEqual(report.items, [{activityKey: 'handoffs', share: {percent: 50, status: 'released'}}]);
  assert.ok(!JSON.stringify(report).includes(members[0]));
  await assert.rejects(teamRecommendationService({access, source: supabaseSealedTeamReviewSource(clientFor(OUTSIDER)),
    catalog: {async findActivity() { return null; }}}).report(OUTSIDER, ORG, TEAM, '2026-09'), /NOT_FOUND/);
});
