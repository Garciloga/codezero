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
import {corporateEvaluationService} from '../lib/detroid/enterprise/evaluation.ts';
import {editorialService} from '../lib/detroid/enterprise/versioning.ts';
import {corporateAnalyticsService} from '../lib/detroid/enterprise/analytics.ts';
import {companyLibraryService} from '../lib/detroid/enterprise/company-library.ts';
import {supabaseTeamJournalRepository, supabaseEvaluationRepository, supabaseSealedTeamReviewSource,
  supabaseParticipantTeamJournalRepository, supabaseParticipantEvaluationRepository, supabaseParticipantAssignmentSource,
  supabaseEditorialRepository, supabasePublishedScenarioSource, supabaseParticipantPublishedScenarioSource,
  supabaseSealedAnalyticsSource, supabaseCompanyLibraryRepository} from '../lib/detroid/enterprise/supabase-laboratory-store.ts';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = id(1), ORG_B = id(2), TEAM = id(11), TEAM_B = id(21);
const ADMIN = id(101), LEAD = id(102), ANALYST = id(103), MANAGER = id(104), OUTSIDER = id(201);
const CASTS = {p_company: 'text', p_version: 'integer', p_scenario: 'text', p_actor: 'uuid', p_org: 'uuid', p_team: 'uuid', p_participant: 'uuid', p_seats: 'uuid[]', p_next: 'jsonb',
  p_expected_revision: 'integer', p_assignment: 'text', p_action: 'text', p_request_id: 'text', p_fingerprint: 'text', p_month: 'text'};

let db;
async function as(user, fn) {
  await db.exec(`begin; set local role authenticated; set local "request.jwt.claim.sub"='${user}';`);
  try { const r = await fn(); await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; }
}
async function asService(fn) {
  await db.exec('begin; set local role service_role;');
  try { const r = await fn(); await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; }
}
/** Supabase-shaped client bound to one user's JWT (or, with user=null, the server's service_role). */
function clientFor(user) {
  const wrap = async fn => { try { return {data: await (user === null ? asService(fn) : as(user, fn)), error: null}; } catch (e) { return {data: null, error: {code: e.code, message: e.message}}; } };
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

function handBuilt() {
  const scenario = structuredClone(FIRST_CHAPTER); scenario.id = 'corp_case';
  const content = {organizationId: ORG, teamId: TEAM, id: 'corp_case', version: 1, scenario, template: {id: 'approved', version: 1, approved: true}, state: 'draft',
    actors: [{id: 'lead', fictionalRole: 'Responsable ficticio', goal: 'Coordinar'}, {id: 'analyst', fictionalRole: 'Analista ficticio', goal: 'Investigar'}],
    constraints: [], rubrics: [{id: 'r', criterion: 'Revisión', evidenceToReview: 'Razón', requiresHumanReview: true}],
    bindings: {nodeActors: {request: ['lead'], findings: ['analyst'], coordination: ['lead'], commitment: ['analyst'], review: ['lead']}, choiceConstraints: {}},
    syntheticAttestation: {claimedBy: ADMIN, verified: false, humanReviewRequired: true}};
  const published = {version: 1, state: 'published', content, contentHash: editorialHash(content), createdBy: ADMIN, lastEditedBy: ADMIN,
    review: {reviewerId: MANAGER, decision: 'approve', rationale: 'Revisión humana', privacyReviewed: true, at: '2026-10-27T10:00:00.000Z'},
    publishedAt: '2026-10-27T10:00:00.000Z', archivedAt: null};
  return published;
}
test.before(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema codezero_private;
   grant usage on schema auth, codezero_private to authenticated, service_role;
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
   grant usage on schema public to authenticated, anon, service_role;`);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261027220000_detroid_laboratory_rls.sql', import.meta.url), 'utf8'));
  for (const u of [ADMIN, LEAD, ANALYST, MANAGER, OUTSIDER]) {
    await db.query('insert into auth.users values ($1)', [u]); await db.query(`insert into public.profiles values ($1,'active')`, [u]);
  }
  await db.exec(`insert into public.organizations values ('${ORG}',true),('${ORG_B}',true);
   insert into public.organization_teams values ('${TEAM}','${ORG}'),('${TEAM_B}','${ORG_B}');
   insert into public.organization_memberships values ('${ORG}','${ADMIN}','admin',true),('${ORG}','${LEAD}','learner',true),
    ('${ORG}','${ANALYST}','learner',true),('${ORG}','${MANAGER}','manager',true),('${ORG_B}','${OUTSIDER}','owner',true);
   insert into public.organization_team_members values ('${ORG}','${TEAM}','${LEAD}'),('${ORG}','${TEAM}','${ANALYST}');
   insert into codezero_private.laboratory_grants values ('${ORG}','${MANAGER}','review','${TEAM}',true);`);
  const pub = handBuilt();
  await db.query(`insert into public.detroid_editorial_scenarios values ($1,'corp_case',$2,5,$3::jsonb,now())`,
    [ORG, TEAM, JSON.stringify({organizationId: ORG, scenarioId: 'corp_case', teamId: TEAM, revision: 5, versions: [pub], audit: [], requests: {}})]);
  await db.query(`insert into public.detroid_editorial_versions values ($1,'corp_case',1,'published',$2,$3,$3,$4,'approve',true)`,
    [ORG, pub.contentHash, ADMIN, MANAGER]);
});
test.after(async () => { await db?.close(); });

function teamService(user, repository = supabaseTeamJournalRepository(clientFor(user)), scenariosOverride = null) {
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
  const published = handBuilt();
  const scenarios = {async version(_s, sid, v) { return sid === 'corp_case' && v === 1 ? structuredClone(published) : null; }};
  return {service: corporateTeamService({access, roster, scenarios: scenariosOverride ?? scenarios, repository, clock: () => new Date().toISOString()}),
    access, roster, scenarios};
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
test('participants decide through the server path (option 1); JWT path still cannot read raw aggregates', async () => {
  // Raw table stays invisible to the participant's own session.
  assert.equal(await supabaseTeamJournalRepository(clientFor(LEAD)).read(scope('flow_1')), null);
  let rev = 2;
  for (const [user, node, choice] of [[LEAD, 'request', 'investigate'], [ANALYST, 'findings', 'ask'], [LEAD, 'coordination', 'scope'],
    [ANALYST, 'commitment', 'check'], [LEAD, 'review', 'recover']]) {
    const {service} = teamService(user, supabaseParticipantTeamJournalRepository(clientFor(null), user));
    const req = 'dec_' + rev;
    const r = await service.submit(user, scope('flow_1'), {requestId: req, expectedRevision: rev},
      {requestId: req, node, choice, reason: 'Evalué los hechos y las alternativas disponibles.', confidence: 80, assistance: 'independent'});
    rev = r.revision;
  }
  assert.equal(rev, 7);
  // Wrong seat for the node: rejected by the TS engine; a non-seat actor: rejected by SQL.
  const {service: outsiderSvc} = teamService(MANAGER, supabaseParticipantTeamJournalRepository(clientFor(null), MANAGER));
  await assert.rejects(outsiderSvc.view(MANAGER, scope('flow_1')), /NOT_FOUND/);
  const view = await teamService(LEAD, supabaseParticipantTeamJournalRepository(clientFor(null), LEAD)).service.view(LEAD, scope('flow_1'));
  assert.ok(!JSON.stringify(view).includes(ANALYST), 'participant view must not reveal teammates');
  const closed = await teamService(ADMIN).service.close(ADMIN, scope('flow_1'), {requestId: 'close_1', expectedRevision: 7});
  assert.equal(closed.status, 'closed');
  const actors = (await db.query(`select action, actor_id from public.detroid_team_assignment_audit where assignment_id='flow_1' and action='decide' order by sequence`)).rows;
  assert.deepEqual(actors.map(a => a.actor_id), [LEAD, ANALYST, LEAD, ANALYST, LEAD]);
});
test('participant submits via server path; manager reviews via JWT; self-review impossible', async () => {
  await db.query(`insert into codezero_private.laboratory_grants values ($1,$2,'read',$3,true)`, [ORG, MANAGER, TEAM]);
  const training = {async findActivity(key) { return key === 'handoffs' ? {key, active: true} : null; }};
  const evalFor = (user, participant) => {
    const {access, roster, scenarios} = teamService(user);
    return corporateEvaluationService({access, roster, scenarios, training, clock: () => new Date().toISOString(),
      repository: participant ? supabaseParticipantEvaluationRepository(clientFor(null), user) : supabaseEvaluationRepository(clientFor(user)),
      team: participant ? supabaseParticipantAssignmentSource(clientFor(null), user) : supabaseTeamJournalRepository(clientFor(user))});
  };
  const deliverables = [{id: 'ev1', kind: 'analysis', body: 'Analicé las alternativas del caso completamente ficticio.', decisionSequences: [1]}];
  const sub = await evalFor(LEAD, true).submit(LEAD, scope('flow_1'), {requestId: 'sub_l', expectedRevision: 0, participantId: LEAD}, deliverables);
  assert.equal(sub.status, 'submitted');
  await assert.rejects(evalFor(LEAD, true).submit(LEAD, scope('flow_1'), {requestId: 'sub_l2', expectedRevision: 1, participantId: LEAD}, deliverables),
    /EVALUATION_ALREADY_SUBMITTED/);
  const reviewInput = {outcome: 'reviewed', notes: 'Análisis revisado por una persona autorizada.',
    rubricFindings: [{rubricId: 'r', finding: 'supported', observation: 'Hay argumentos suficientes en la entrega.'}],
    learningNotes: ['Practicar la comunicación estructurada.'], developmentActions: [{activityKey: 'handoffs', rationale: 'Practicar los relevos de información.'}]};
  const reviewed = await evalFor(MANAGER, false).review(MANAGER, scope('flow_1'), {requestId: 'rev_l', expectedRevision: 1, participantId: LEAD}, reviewInput);
  assert.equal(reviewed.status, 'reviewed');
  const audit = (await db.query(`select action, actor_id, participant_id from public.detroid_evaluation_audit where assignment_id='flow_1' order by sequence`)).rows;
  assert.deepEqual(audit.map(a => [a.action, a.actor_id, a.participant_id]), [['submit', LEAD, LEAD], ['review', MANAGER, LEAD]]);
  // The participant adapter has no review path at all.
  await assert.rejects(evalFor(ANALYST, true).review(ANALYST, scope('flow_1'), {requestId: 'rev_x', expectedRevision: 2, participantId: LEAD}, reviewInput));
});
test('editorial cycle through SQL publishes the scenario that teams then play (no hand-built fixture)', async () => {
  const {access} = teamService(ADMIN);
  const template = {id: 'approved', version: 1, status: 'approved', scope: {kind: 'global'}, scenario: structuredClone(FIRST_CHAPTER)};
  const templates = {async getApprovedTemplate(tid, v) { return tid === 'approved' && v === 1 ? structuredClone(template) : null; }};
  const editorialFor = user => editorialService({repository: supabaseEditorialRepository(clientFor(user)), access, templates, clock: () => new Date().toISOString()});
  const input = {organizationId: ORG, teamId: TEAM, id: 'corp_ed', version: 1, templateId: 'approved', templateVersion: 1,
    scenario: {...structuredClone(FIRST_CHAPTER), id: 'corp_ed'}, sourceDeclaration: 'synthetic',
    actors: [{id: 'lead', fictionalRole: 'Responsable ficticio', goal: 'Coordinar'}, {id: 'analyst', fictionalRole: 'Analista ficticio', goal: 'Investigar'}],
    constraints: [], rubrics: [{id: 'r', criterion: 'Revisión', evidenceToReview: 'Razón', requiresHumanReview: true}],
    bindings: {nodeActors: {request: ['lead'], findings: ['analyst'], coordination: ['lead'], commitment: ['analyst'], review: ['lead']}, choiceConstraints: {}}};
  const req = (rev, id) => ({organizationId: ORG, teamId: TEAM, scenarioId: 'corp_ed', version: 1, expectedRevision: rev, requestId: id});
  let r = await editorialFor(ADMIN).save(ADMIN, req(0, 'ed_save'), input);
  r = await editorialFor(ADMIN).validate(ADMIN, req(1, 'ed_val'));
  r = await editorialFor(ADMIN).submitForReview(ADMIN, req(2, 'ed_sub'));
  // Before publication a team cannot be assigned this scenario.
  const labScenarios = supabasePublishedScenarioSource(clientFor(ADMIN));
  assert.equal(await labScenarios.version({organizationId: ORG, teamId: TEAM}, 'corp_ed', 1), null);
  await assert.rejects(editorialFor(ADMIN).review(ADMIN, req(3, 'ed_self'), 'approve', 'Autoaprobación no permitida aquí.', true), /SEPARATION_OF_DUTIES/);
  r = await editorialFor(MANAGER).review(MANAGER, req(3, 'ed_rev'), 'approve', 'Revisé el caso ficticio y su privacidad.', true);
  r = await editorialFor(ADMIN).publish(ADMIN, req(4, 'ed_pub'));
  assert.equal(r.state, 'published');
  const published = await labScenarios.version({organizationId: ORG, teamId: TEAM}, 'corp_ed', 1);
  assert.equal(published.state, 'published');
  // Team service now creates from the SQL-published snapshot; SQL checks the exact hash again.
  const {service} = teamService(ADMIN, undefined, labScenarios);
  const ts = {organizationId: ORG, teamId: TEAM, assignmentId: 'ed_flow'};
  await service.create(ADMIN, ts, {requestId: 'edc', expectedRevision: 0}, 'corp_ed', 1, seats);
  await service.activate(ADMIN, ts, {requestId: 'eda', expectedRevision: 1});
  const lead = teamService(LEAD, supabaseParticipantTeamJournalRepository(clientFor(null), LEAD),
    supabaseParticipantPublishedScenarioSource(clientFor(null), LEAD)).service;
  const d = await lead.submit(LEAD, ts, {requestId: 'edd', expectedRevision: 2},
    {requestId: 'edd', node: 'request', choice: 'investigate', reason: 'Evalué los hechos y las alternativas.', confidence: 80, assistance: 'independent'});
  assert.equal(d.decisions, 1);
  // A non-member actor cannot obtain the published scenario through the server path.
  assert.equal(await supabaseParticipantPublishedScenarioSource(clientFor(null), OUTSIDER).version({organizationId: ORG, teamId: TEAM}, 'corp_ed', 1), null);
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

test('org analytics: seal in SQL, then the real analytics service emits only k-safe rounded metrics', async () => {
  const people = Array.from({length: 12}, (_, i) => id(500 + i));
  for (const u of people) {
    await db.query('insert into auth.users values ($1)', [u]); await db.query(`insert into public.profiles values ($1,'active')`, [u]);
    await db.query(`insert into public.organization_memberships values ($1,$2,'learner',true)`, [ORG, u]);
    await db.query(`insert into public.organization_team_members values ($1,$2,$3)`, [ORG, TEAM, u]);
  }
  const aggregate = {organizationId: ORG, teamId: TEAM, assignmentId: 'aug_1', scenarioId: 'corp_case', scenarioVersion: 1, scenarioHash: 'x',
    revision: 2, status: 'closed', seats: people.map(u => ({userId: u, fictionalActorId: 'lead'})),
    decisions: people.slice(0, 6).map((u, i) => ({userId: u, command: {requestId: 'aug_d' + i, node: 'request', choice: 'investigate', reason: 'r', confidence: 80, assistance: 'independent'}})),
    audit: [{sequence: 1, actorId: ADMIN, action: 'create', requestId: 'aug_c', scenarioVersion: 1, at: '2026-08-03T10:00:00.000Z'}], requests: {}};
  await db.query(`insert into public.detroid_team_assignments values ($1,$2,'aug_1','2026-08','closed',2,$3::jsonb,now())`, [ORG, TEAM, JSON.stringify(aggregate)]);
  for (const u of people) await db.query(`insert into public.detroid_team_assignment_seats values ($1,$2,'aug_1',$3)`, [ORG, TEAM, u]);
  const sealTeam = m => as(ADMIN, () => db.query('select public.detroid_seal_team_cohort($1,$2,$3)', [ORG, TEAM, m]));
  const sealOrg = m => as(ADMIN, () => db.query('select public.detroid_seal_org_analytics($1,$2)', [ORG, m]));
  await sealTeam('2026-08'); await sealOrg('2026-08'); await sealOrg('2026-07'); // July: no activity, still sealable
  const {access} = teamService(ADMIN);
  const svc = corporateAnalyticsService({access, source: supabaseSealedAnalyticsSource(clientFor(null), ADMIN)});
  const report = await svc.report(ADMIN, ORG, '2026-08');
  assert.equal(report.metrics.decisionParticipation.percent, 50); // 6 of 12, both sides >= 5
  assert.equal(report.metrics.scenarioCompletion.status, 'suppressed'); // 100% is suppressed by design
  assert.equal(report.trends.decisionParticipation, 'suppressed'); // July had no comparable data
  const json = JSON.stringify(report);
  for (const secret of [...people, 'aug_1', TEAM]) assert.ok(!json.includes(secret), secret);
  // A team-scoped reviewer cannot reach organization analytics.
  await assert.rejects(corporateAnalyticsService({access, source: supabaseSealedAnalyticsSource(clientFor(null), MANAGER)}).report(MANAGER, ORG, '2026-08'), /NOT_FOUND/);
});

test('fictional company library: full lifecycle through SQL; DB refuses bypasses', async () => {
  const {access} = teamService(ADMIN);
  const svcFor = u => companyLibraryService({repository: supabaseCompanyLibraryRepository(clientFor(u)), access, clock: () => new Date().toISOString()});
  // ADMIN authors; a second admin approves (separation of duties).
  const ADMIN2 = id(150);
  await db.query('insert into auth.users values ($1)', [ADMIN2]); await db.query(`insert into public.profiles values ($1,'active')`, [ADMIN2]);
  await db.query(`insert into public.organization_memberships values ($1,$2,'admin',true)`, [ORG, ADMIN2]);
  const req = (rev, rid, version = 1) => ({organizationId: ORG, companyId: 'andina', version, expectedRevision: rev, requestId: rid});
  const input = {name: 'Ficticia Andina', sector: 'Logística', context: 'Empresa ficticia que distribuye repuestos en tres regiones.',
    challenges: ['Retrasos en entregas'], resources: ['Equipo de soporte de 5 personas'], objectives: ['Reducir quejas un 20 %']};
  await svcFor(ADMIN).save(ADMIN, req(0, 'cs1'), input);
  await svcFor(ADMIN).submitForReview(ADMIN, req(1, 'csub'));
  await assert.rejects(svcFor(ADMIN).review(ADMIN, req(2, 'cself'), 'approve', true), /SEPARATION_OF_DUTIES/);
  await svcFor(ADMIN2).review(ADMIN2, req(2, 'crev'), 'approve', true);
  const pub = await svcFor(ADMIN2).publish(ADMIN2, req(3, 'cpub'));
  assert.equal(pub.state, 'published');
  assert.equal((await svcFor(ADMIN).resolve(ADMIN, ORG, {companyId: 'andina', version: 1, contentHash: pub.contentHash})).name, 'Ficticia Andina');
  // A team-scoped grant is not organization-wide read: blocked in TS, and RLS hides the row too.
  await assert.rejects(svcFor(MANAGER).resolve(MANAGER, ORG, {companyId: 'andina', version: 1, contentHash: pub.contentHash}), /NOT_FOUND/);
  assert.equal(await supabaseCompanyLibraryRepository(clientFor(MANAGER)).read({organizationId: ORG, companyId: 'andina'}), null);
  // Direct RPC bypass attempts (as if TS were skipped): self-approval and tampering a published version.
  const rpc = (u, action, rev, rid, next) => clientFor(u).rpc('detroid_apply_company_action', {p_org: ORG, p_company: 'andina', p_version: 1,
    p_action: action, p_expected_revision: rev, p_request_id: rid, p_fingerprint: 'z'.repeat(32), p_next: next});
  const stored = (await db.query(`select aggregate from public.detroid_company_library where company_id='andina'`)).rows[0].aggregate;
  const tampered = structuredClone(stored); tampered.revision = 5;
  tampered.versions[0].contentHash = 'a'.repeat(64); tampered.versions[0].state = 'published';
  const {error: e1} = await rpc(ADMIN, 'publish', 4, 'tamper', tampered);
  assert.match(e1.message, /IMMUTABLE_COMPANY_VERSION|HUMAN_APPROVAL_REQUIRED/);
  const {error: e2} = await rpc(LEAD, 'archive', 4, 'learner', {...stored, revision: 5});
  assert.match(e2.message, /NOT_FOUND/);
  await assert.rejects(db.query(`update public.detroid_company_versions set content_hash=$1 where company_id='andina'`, ['b'.repeat(64)]), /IMMUTABLE_EDITORIAL_VERSION/);
  const audit = (await db.query(`select action, actor_id from public.detroid_company_audit where company_id='andina' order by sequence`)).rows;
  assert.deepEqual(audit.map(a => [a.action, a.actor_id]), [['save', ADMIN], ['submit_review', ADMIN], ['review', ADMIN2], ['publish', ADMIN2]]);
});

test('management dispatcher -> real company service -> JWT RPC persists one audited write and rejects cross-tenant/revoked grants',async()=>{
 const {executeManagement,decodeManagement}=await import('../lib/detroid/enterprise/management.ts');
 const {access}=teamService(ADMIN);
 const session=u=>({actorId:u,access,revalidate:async()=>true,company:companyLibraryService({repository:supabaseCompanyLibraryRepository(clientFor(u)),access})});
 const command={kind:'company',action:'save',organizationId:ORG,resourceId:'http_ficticia',version:1,expectedRevision:0,requestId:'http-save',payload:{name:'Empresa ficticia',sector:'Logística',context:'Organización ficticia para comprobar la coordinación de entregas.',challenges:['Aclarar alcance'],resources:['Equipo ficticio'],objectives:['Verificar capacidad']}};
 assert.ok(decodeManagement(command));const first=await executeManagement(session(ADMIN),command);assert.equal(first.revision,1);
 assert.deepEqual(await executeManagement(session(ADMIN),command),first);
 const read=await session(ADMIN).company.read(ADMIN,{organizationId:ORG,companyId:'http_ficticia'});assert.equal(read.revision,1);assert.equal(read.audit.length,1);assert.ok(!('requests' in read));
 await assert.rejects(executeManagement(session(OUTSIDER),command),/NOT_FOUND/);
 await assert.rejects(executeManagement(session(ADMIN),{...command,expectedRevision:1,requestId:'http-self',action:'publish',payload:undefined}),/HUMAN_APPROVAL_REQUIRED/);
 await db.query('update organization_memberships set active=false where user_id=$1 and organization_id=$2',[ADMIN,ORG]);
 try{await assert.rejects(executeManagement(session(ADMIN),command),/NOT_FOUND/);await assert.rejects(session(ADMIN).company.read(ADMIN,{organizationId:ORG,companyId:'http_ficticia'}),/NOT_FOUND/);}finally{await db.query('update organization_memberships set active=true where user_id=$1 and organization_id=$2',[ADMIN,ORG]);}
 assert.equal((await db.query("select count(*)::int n from detroid_company_audit where company_id='http_ficticia'")).rows[0].n,1);
});
