import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ALL_MISSION_ERRORS, MISSION_ACTIVE_LIMIT, MISSION_ENTITLEMENT, MISSION_MIN_SCORE, RUBRIC_CRITERIA, applicationSummary, applyState, decodeMissionForm, internalMissionsEnabled, missionError, missionRpc, missionStage} from '../lib/evolution/mission-market.ts';
import {missionCopy} from '../lib/localization/mission-market.ts';
import {isValidated} from '../lib/validated-evidence.ts';
import {COMMERCIAL_CATALOG, catalogItem, resolveEntitlements, sellableNow, validateCombination} from '../lib/commercial-catalog.ts';
import {catalogPlanCell} from '../lib/plan-capability-matrix.ts';

const ORG = '00000000-0000-4000-8000-0000000000a1', ID = '00000000-0000-4000-8000-0000000000b1', USER = '00000000-0000-4000-8000-000000000003', ACTOR = '00000000-0000-4000-8000-000000000002';
const form = (o) => ({get: k => (Array.isArray(o[k]) ? o[k][0] : o[k]), getAll: k => (o[k] === undefined ? [] : Array.isArray(o[k]) ? o[k] : [o[k]])});
const save = (o = {}) => form({organization_id: ORG, action: 'save', revision: '0', title: 'Propuesta para cliente', brief: 'Preparar la propuesta comercial', activity: 'proj-1', competencies: ['planning'], max: '3', ...o});
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the module is off by default and only the explicit flag turns it on', () => {
  assert.equal(internalMissionsEnabled({}), false);
  assert.equal(internalMissionsEnabled({CODEZERO_INTERNAL_MISSIONS: '0'}), false);
  assert.equal(internalMissionsEnabled({CODEZERO_INTERNAL_MISSIONS: 'true'}), false);
  assert.equal(internalMissionsEnabled({CODEZERO_INTERNAL_MISSIONS: '1'}), true);
  assert.equal(internalMissionsEnabled({CODEZERO_EVOLUTION_CHALLENGES: '1'}), false, 'the challenge-bank flag must not enable missions');
});

test('decoding: valid actions are accepted and bounded', () => {
  const s = decodeMissionForm(save({context: 'Cliente real, sin datos personales', mode: 'apply'}));
  assert.equal(s.action, 'save'); assert.equal(s.mode, 'apply'); assert.equal(s.context, 'Cliente real, sin datos personales'); assert.equal(s.input.activity, 'proj-1');
  assert.equal(decodeMissionForm(save()).mode, 'apply', 'default mode is apply');
  assert.equal(decodeMissionForm(save({mode: 'invite'})).mode, 'invite');
  assert.deepEqual(decodeMissionForm(form({organization_id: ORG, action: 'apply', id: ID, motivation: 'Quiero practicar planeación'})), {action: 'apply', organizationId: ORG, id: ID, motivation: 'Quiero practicar planeación'});
  assert.deepEqual(decodeMissionForm(form({organization_id: ORG, action: 'withdraw_application', id: ID})), {action: 'withdraw_application', organizationId: ORG, id: ID});
  assert.deepEqual(decodeMissionForm(form({organization_id: ORG, action: 'decide', id: ID, user: USER, decision: 'select'})), {action: 'decide', organizationId: ORG, id: ID, user: USER, decision: 'select'});
  assert.deepEqual(decodeMissionForm(form({organization_id: ORG, action: 'accept_delivery', id: ID, user: USER})), {action: 'accept_delivery', organizationId: ORG, id: ID, user: USER});
  assert.equal(decodeMissionForm(form({organization_id: ORG, action: 'open', id: ID, revision: '2'})).action, 'open');
  assert.equal(decodeMissionForm(form({organization_id: ORG, action: 'close', id: ID, revision: '3'})).revision, 3);
});

test('decoding: anything unexpected becomes null (400)', () => {
  const bad = [
    save({mode: 'open'}), save({context: 'x'.repeat(2001)}), save({context: 'hola <script>'}), save({context: 'a\u0000b'}), save({title: 'ab'}), save({max: '0'}), save({competencies: []}),
    form({organization_id: 'nope', action: 'apply', id: ID, motivation: 'Quiero practicar planeación'}),
    form({organization_id: ORG, action: 'apply', id: ID, motivation: 'corto'}),
    form({organization_id: ORG, action: 'apply', id: ID, motivation: 'x'.repeat(501)}),
    form({organization_id: ORG, action: 'apply', id: 'not-a-uuid', motivation: 'Quiero practicar planeación'}),
    form({organization_id: ORG, action: 'apply', id: ID, motivation: '<b>Quiero practicar</b>'}),
    form({organization_id: ORG, action: 'decide', id: ID, user: USER, decision: 'maybe'}),
    form({organization_id: ORG, action: 'decide', id: ID, user: 'x', decision: 'select'}),
    form({organization_id: ORG, action: 'accept_delivery', id: ID}),
    form({organization_id: ORG, action: 'recognize', id: ID, user: USER}),
    form({organization_id: ORG, action: 'invite', id: ID}),
    form({organization_id: ORG}),
  ];
  bad.forEach((f, i) => assert.equal(decodeMissionForm(f), null, 'case ' + i));
});

test('RPC mapping: the actor is the verified session, never a form field', () => {
  assert.throws(() => missionRpc('not-a-uuid', {action: 'apply', organizationId: ORG, id: ID, motivation: 'Quiero practicar planeación'}), /FORBIDDEN/);
  const spoof = decodeMissionForm(form({organization_id: ORG, action: 'decide', id: ID, user: USER, decision: 'select', actor: '00000000-0000-4000-8000-0000000000ff', p_actor: 'x'}));
  const r = missionRpc(ACTOR, spoof);
  assert.equal(r.fn, 'decide_organization_challenge_application'); assert.equal(r.args.p_actor, ACTOR);
  assert.deepEqual(r.args, {p_actor: ACTOR, p_org: ORG, p_id: ID, p_user: USER, p_decision: 'select'});
  assert.equal(missionRpc(ACTOR, {action: 'apply', organizationId: ORG, id: ID, motivation: 'm'.repeat(12)}).fn, 'apply_organization_challenge');
  assert.equal(missionRpc(ACTOR, {action: 'withdraw_application', organizationId: ORG, id: ID}).fn, 'withdraw_organization_challenge_application');
  assert.equal(missionRpc(ACTOR, {action: 'accept_delivery', organizationId: ORG, id: ID, user: USER}).fn, 'accept_mission_delivery');
  const o = missionRpc(ACTOR, {action: 'open', organizationId: ORG, id: ID, revision: 1});
  assert.equal(o.fn, 'set_organization_challenge_status'); assert.equal(o.args.p_status, 'open');
  const sv = missionRpc(ACTOR, decodeMissionForm(save({context: 'Cliente real', mode: 'apply'})));
  assert.equal(sv.fn, 'save_organization_challenge'); assert.equal(sv.args.p_application_mode, 'apply'); assert.equal(sv.args.p_real_context, 'Cliente real');
  assert.equal(sv.args.p_actor, ACTOR); assert.equal(sv.args.p_activity, 'proj-1'); assert.equal(sv.args.p_max, 3);
});

const sub = (user, at, key = 'proj-1') => ({user_id: user, activity_key: key, created_at: at});
const rev = (user, source, at, errors = [], key = 'proj-1', scores = {communication: 3, planning: 3}) => ({user_id: user, activity_key: key, review_source: source, critical_errors: errors, observed_at: at, competency_scores: scores});
const stage = (o = {}) => missionStage({userId: USER, activityKey: 'proj-1', assignedAt: '2026-11-10T10:00:00Z', deliveryAcceptedAt: null, submissions: [], history: [], ...o});

test('stages keep presented, completed and validated apart (activity is not competence)', () => {
  assert.equal(stage(), 'not_started');
  assert.equal(stage({submissions: [sub(USER, '2026-11-11T10:00:00Z')]}), 'presented');
  assert.equal(stage({submissions: [sub(USER, '2026-11-11T10:00:00Z')], deliveryAcceptedAt: '2026-11-12T10:00:00Z'}), 'completed', 'acceptance alone never validates');
  assert.equal(stage({submissions: [sub(USER, '2026-11-11T10:00:00Z')], deliveryAcceptedAt: '2026-11-12T10:00:00Z', history: [rev(USER, 'manager', '2026-11-12T11:00:00Z')]}), 'validated');
  assert.equal(stage({history: [rev(USER, 'admin', '2026-11-12T11:00:00Z')]}), 'validated', 'a human review without acceptance still validates through the existing rule');
});

test('validation reuses the existing rule: human reviewer and no critical errors', () => {
  const s = [sub(USER, '2026-11-11T10:00:00Z')];
  for (const source of ['self', 'auto']) assert.equal(stage({submissions: s, history: [rev(USER, source, '2026-11-12T10:00:00Z')]}), 'presented', source + ' is not validation');
  assert.equal(stage({submissions: s, history: [rev(USER, 'manager', '2026-11-12T10:00:00Z', ['data_exposure'])]}), 'presented', 'critical errors block validation');
  assert.equal(stage({submissions: s, history: [rev('00000000-0000-4000-8000-000000000009', 'manager', '2026-11-12T10:00:00Z')]}), 'presented', "another person's review never counts");
  assert.equal(stage({submissions: s, history: [rev(USER, 'manager', '2026-11-12T10:00:00Z', [], 'other-activity')]}), 'presented', 'another activity never counts');
});

test('only work after the assignment counts', () => {
  assert.equal(stage({submissions: [sub(USER, '2026-11-01T10:00:00Z')]}), 'not_started', 'an older submission does not make the mission look presented');
  assert.equal(stage({submissions: [sub(USER, '2026-11-01T10:00:00Z')], history: [rev(USER, 'manager', '2026-11-02T10:00:00Z')]}), 'not_started', 'an older validation does not make it validated');
  assert.equal(stage({assignedAt: null, submissions: [sub(USER, '2026-11-01T10:00:00Z')]}), 'presented');
});

test('apply state is only a hint and mirrors the SQL rules', () => {
  const base = {role: 'learner', mode: 'apply', challengeStatus: 'open', participates: false, application: null};
  assert.equal(applyState(base), 'can_apply');
  for (const role of ['owner', 'admin', 'manager', 'supervisor']) assert.equal(applyState({...base, role}), 'not_available', role + ' never applies');
  assert.equal(applyState({...base, mode: 'invite'}), 'not_available');
  assert.equal(applyState({...base, challengeStatus: 'draft'}), 'not_available');
  assert.equal(applyState({...base, challengeStatus: 'closed'}), 'not_available');
  assert.equal(applyState({...base, participates: true}), 'participating');
  assert.equal(applyState({...base, application: 'pending'}), 'applied');
  assert.equal(applyState({...base, application: 'selected'}), 'applied');
  assert.equal(applyState({...base, application: 'declined'}), 'declined');
  assert.equal(applyState({...base, application: 'withdrawn'}), 'can_apply', 'a withdrawn applicant may apply again');
  assert.equal(MISSION_ACTIVE_LIMIT, 2);
});

test('application summary counts only the given mission', () => {
  const rows = [
    {challenge_id: ID, user_id: 'a', motivation: 'm', status: 'pending', created_at: ''}, {challenge_id: ID, user_id: 'b', motivation: 'm', status: 'selected', created_at: ''},
    {challenge_id: ID, user_id: 'c', motivation: 'm', status: 'declined', created_at: ''}, {challenge_id: 'other', user_id: 'd', motivation: 'm', status: 'pending', created_at: ''},
  ];
  assert.deepEqual(applicationSummary(ID, rows), {pending: 1, selected: 1, declined: 1, withdrawn: 0});
});

test('errors map from database messages and never leak the raw text', () => {
  assert.equal(missionError('ERROR: MISSION_ACTIVE_LIMIT'), 'MISSION_ACTIVE_LIMIT');
  assert.equal(missionError('MISSION_NO_DELIVERY'), 'MISSION_NO_DELIVERY');
  assert.equal(missionError('FORBIDDEN'), 'FORBIDDEN');
  assert.equal(missionError('CHALLENGE_FULL'), 'CHALLENGE_FULL');
  assert.equal(missionError('relation "secret_table" does not exist'), 'UNAVAILABLE');
  assert.equal(missionError(undefined), 'UNAVAILABLE');
});

test('ES, EN, PT and FR are complete and consistent', () => {
  const locales = ['es', 'en', 'pt', 'fr'], copies = Object.fromEntries(locales.map(l => [l, missionCopy(l)]));
  const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => typeof v === 'string' ? [[p + k, v]] : flat(v, p + k + '.'));
  const keys = l => flat(copies[l]).map(([k]) => k).sort();
  for (const l of locales) {
    assert.deepEqual(keys(l), keys('es'), l + ' has the same keys as es');
    for (const [k, v] of flat(copies[l])) { assert.ok(v.trim().length > 0, l + ' ' + k + ' is empty'); assert.ok(!/[<>]/.test(v), l + ' ' + k + ' has markup'); }
    for (const e of ALL_MISSION_ERRORS) assert.ok(copies[l].errors[e], l + ' error ' + e);
    for (const c of RUBRIC_CRITERIA) assert.ok(copies[l].rubric[c], l + ' rubric ' + c);
    for (const s of ['not_started', 'presented', 'completed', 'validated']) { assert.ok(copies[l].stages[s]); assert.ok(copies[l].stageHelp[s]); }
    assert.match(copies[l].seats, /\{0\}/); assert.match(copies[l].applicantSummary, /\{0\}.*\{1\}.*\{2\}/); assert.match(copies[l].limitHint, /2/);
  }
  assert.notEqual(copies.es.title, copies.en.title); assert.notEqual(copies.es.title, copies.pt.title); assert.notEqual(copies.en.title, copies.fr.title);
  for (const l of locales) assert.notEqual(copies[l].stages.completed, copies[l].stages.validated, l + ' must not blur completed and validated');
});

test('the migration is additive, server-written and never writes evidence', () => {
  const sql = read('supabase/migrations/20261114120000_internal_missions_market.sql');
  assert.doesNotMatch(sql, /insert\s+into\s+public\.learning_evidence/i, 'no evidence writes');
  assert.doesNotMatch(sql, /update\s+public\.learning_evidence/i);
  assert.doesNotMatch(sql, /grant\s+(insert|update|delete|all)[^;]*to\s+[^;]*authenticated/i, 'clients cannot write');
  assert.doesNotMatch(sql, /\b(drop\s+policy|alter\s+policy|disable\s+row\s+level\s+security|create\s+policy[^;]*to\s+(anon|public))\b/i, 'no existing RLS is weakened');
  const code = sql.replace(/--.*$/gm, '');
  assert.doesNotMatch(code, /stripe|subscription|entitlement|price|quota/i, 'no billing, plan or quota objects are touched');
  assert.doesNotMatch(code, /alter\s+table\s+public\.(profiles|organizations|organization_memberships|learning_[a-z_]+)\b/i, 'no existing core or evidence table is altered');
  assert.doesNotMatch(code, /create\s+(trigger|extension|role)|alter\s+role|grant\s+[^;]*\bto\s+(anon|public)\b/i);
  assert.match(sql, /enable row level security/); assert.match(sql, /revoke all on public\.organization_challenge_applications from public,anon,authenticated/);
  assert.match(sql, /grant select on public\.organization_challenge_applications to authenticated/);
  assert.equal((sql.match(/security invoker set search_path=''/g) ?? []).length >= 6, true, 'every function pins search_path');
  assert.doesNotMatch(sql, /security definer/i);
  for (const fn of ['apply_organization_challenge', 'withdraw_organization_challenge_application', 'decide_organization_challenge_application', 'accept_mission_delivery', 'mission_active_count'])
    assert.match(sql, new RegExp('grant execute on function[\\s\\S]*public\\.' + fn + '[\\s\\S]*to service_role'));
  assert.match(sql, /MISSION_ACTIVE_LIMIT/); assert.match(sql, /SELF_ACCEPT_FORBIDDEN/); assert.match(sql, /s\.created_at>=p\.responded_at/);
});

test('the route and the page keep the security boundary', () => {
  const route = read('app/api/misiones/route.ts'), page = read('app/misiones/page.tsx');
  assert.match(route, /internalMissionsEnabled\(\)\)return new Response\(null,\{status:404/);
  for (const needle of ['trustedWorkspaceMutation', 'supportSession', 'workspaceUser', 'consumeRateLimit', 'boundedForm', 'missionRpc(session.user.id']) assert.ok(route.includes(needle), 'route uses ' + needle);
  assert.doesNotMatch(route, /learning_evidence|learning_practice_submissions/, 'the route never touches evidence');
  assert.match(route, /createAdminSupabase\(\)\.rpc\(fn,args\)/); assert.doesNotMatch(route, /\.from\(/, 'the route writes only through RPC');
  assert.match(page, /internalMissionsEnabled\(\)\)notFound\(\)/); assert.match(page, /createServerSupabase\(\)/);
  assert.doesNotMatch(page, /createAdminSupabase|\.insert\(|\.update\(|\.delete\(/, 'the page reads with the user session and never writes');
  const rpcs = [...page.matchAll(/\.rpc\('([a-z_]+)'/g)].map(m => m[1]);
  assert.deepEqual(rpcs, ['has_module_access'], 'the only RPC the page may call is the read-only entitlement guard');
  assert.equal((page.match(/\.rpc\(/g) ?? []).length, 1);
  assert.match(page, /action="\/api\/misiones"/); assert.doesNotMatch(page, /name="actor"|name="p_actor"|name="user_id"/);
});

test('the home shortcut exists only behind the flag and the route belongs to the growth group', () => {
  const home = read('app/inicio/orbit-home.tsx'), nav = read('lib/suite-navigation.ts');
  assert.match(home, /\.\.\.\(internalMissionsEnabled\(\)\?\[\{label:\{es:'Misiones',en:'Missions',pt:'Missões',fr:'Missions'\}/);
  assert.match(home, /href:'\/misiones'/);
  assert.match(home, /description:\{es:'Trabajo real con rúbrica',en:'Real work with a rubric',pt:'Trabalho real com rubrica',fr:'Travail réel avec grille'\}/);
  assert.equal((home.match(/href:'\/misiones'/g) ?? []).length, 1, 'a single entry point');
  assert.match(nav, /path === '\/mi-evolucion' \|\| path === '\/misiones'/);
});

test('mission floor: every score must reach 3, only inside missions', () => {
  assert.equal(MISSION_MIN_SCORE, 3);
  const s = [sub(USER, '2026-11-11T10:00:00Z')], at = '2026-11-12T10:00:00Z';
  const stageWith = scores => stage({submissions: s, history: [rev(USER, 'manager', at, [], 'proj-1', scores)]});
  assert.equal(stageWith({communication: 3, planning: 3}), 'validated');
  assert.equal(stageWith({communication: 4, planning: 3}), 'validated');
  assert.equal(stageWith({communication: 4, planning: 2}), 'presented', 'one competency below 3 blocks it');
  assert.equal(stageWith({communication: 2}), 'presented');
  assert.equal(stageWith({communication: 0}), 'presented');
  assert.equal(stageWith({}), 'presented', 'empty scores never validate');
  assert.equal(stageWith({communication: 3.5}), 'presented', 'non-integer scores never validate');
  assert.equal(stage({submissions: s, deliveryAcceptedAt: at, history: [rev(USER, 'manager', at, [], 'proj-1', {communication: 2})]}), 'completed', 'below the floor the mission stays completed');
  assert.equal(stageWith({communication: 3, planning: 3}), 'validated');
});

test('the floor does NOT change the shared validation rule used by other modules', () => {
  const e = (score, extra = {}) => ({id: 'e', user_id: USER, organization_id: 'o', activity_key: 'proj-1', independent_key: 'k', kind: 'deliverable', competency_scores: {communication: score},
    assistance: 'independent', review_source: 'admin', observed_at: '2026-11-12T10:00:00Z', critical_errors: [], ...extra});
  assert.equal(isValidated(e(2)), true, 'shared rule is untouched: a score of 2 still validates outside missions (SkillProof SQL mirror stays consistent)');
  assert.equal(isValidated(e(4, {critical_errors: ['x']})), false);
  assert.equal(missionStage({userId: USER, activityKey: 'proj-1', assignedAt: null, deliveryAcceptedAt: null, submissions: [], history: [e(2)]}), 'not_started');
});

test('the latest human review since the assignment decides validation', () => {
  const s = [sub(USER, '2026-11-11T10:00:00Z')];
  const good = rev(USER, 'manager', '2026-11-12T10:00:00Z'), worse = rev(USER, 'manager', '2026-11-13T10:00:00Z', [], 'proj-1', {communication: 1, planning: 3});
  const critical = rev(USER, 'admin', '2026-11-13T10:00:00Z', ['unverified_closure']), restored = rev(USER, 'admin', '2026-11-14T10:00:00Z');
  assert.equal(stage({submissions: s, history: [good]}), 'validated');
  assert.equal(stage({submissions: s, history: [good, worse]}), 'presented', 'a later lower re-evaluation revokes the validation');
  assert.equal(stage({submissions: s, history: [worse, good]}), 'presented', 'row order does not matter, dates do');
  assert.equal(stage({submissions: s, history: [good, critical]}), 'presented', 'a later critical error revokes it');
  assert.equal(stage({submissions: s, history: [good, worse, restored]}), 'validated', 'a later passing review restores it');
  assert.equal(stage({submissions: s, history: [good, rev(USER, 'self', '2026-11-15T10:00:00Z', [], 'proj-1', {communication: 0})]}), 'validated', 'self or auto rows never override a human review');
});

test('copy never claims that only validated missions feed the history', () => {
  for (const l of ['es', 'en', 'pt', 'fr']) {
    const c = missionCopy(l);
    assert.match(c.stageHelp.validated, /3/, l + ' validated help states the floor');
    assert.match(c.evidence, /3/, l + ' footer states the floor');
    assert.doesNotMatch(c.stageHelp.validated + c.evidence, /histor|history|historique|histórico/i, l + ' must not promise anything about the history');
  }
});

const NOW = 1_800_000_000;
test('catalog: internal_missions is included in Enterprise Base, has no price and cannot be sold', () => {
  const it = catalogItem('internal_missions');
  assert.ok(it, 'the item exists');
  assert.equal(it.product, 'company'); assert.equal(it.kind, 'module'); assert.equal(it.billing, 'contract');
  assert.equal(it.priceCents, null, 'no invented price'); assert.equal(it.sellable, false);
  assert.deepEqual([...it.includedIn], ['enterprise']); assert.deepEqual([...it.entitlements], ['internal_missions']); assert.deepEqual([...it.requiresBase], []);
  assert.equal(it.flow, 'included:enterprise-base');
  for (const ready of [{}, {tutor: true, customerSuccess: true, certificate: true}]) assert.equal(sellableNow(it, ready), false, 'never sellable at checkout');
  assert.ok(!COMMERCIAL_CATALOG.some(x => x.key === 'internal_missions' && sellableNow(x, {tutor: true, customerSuccess: true, certificate: true})));
  assert.equal(MISSION_ENTITLEMENT, it.entitlements[0], 'the app guard and the catalog use the same key');
  assert.equal(COMMERCIAL_CATALOG.filter(x => x.key === 'internal_missions').length, 1);
  assert.match(read('lib/commercial-billing-server.ts'), /it\.priceCents === null\) throw Error\(`NOT_SELLABLE/, 'billing refuses items without a price');
});

test('catalog: the QA-certified Enterprise contract keys are untouched', () => {
  const base = catalogItem('plan_enterprise');
  assert.deepEqual([...base.entitlements], ['plan_enterprise', 'company_workspace'], 'plan_enterprise must grant exactly these keys');
  assert.equal(base.priceCents, null); assert.equal(base.sellable, false); assert.equal(base.flow, 'legacy:organization-contract');
  assert.deepEqual([...catalogItem('company_seats').entitlements], ['company_workspace']);
  assert.ok(!COMMERCIAL_CATALOG.some(x => x.key !== 'internal_missions' && x.entitlements.includes('internal_missions')), 'no other item grants it');
  assert.match(read('lib/enterprise-qa-base-certification-server.ts'), /expectedKeys=\['company_workspace','plan_enterprise'\]/);
});

test('catalog: inclusion resolves for Enterprise only, with no seat limit', () => {
  const e = resolveEntitlements('enterprise', [], NOW, {});
  assert.deepEqual(e.get('internal_missions'), {seats: 0, sources: ['included:enterprise']});
  for (const base of ['free', 'starter', 'pro']) assert.equal(resolveEntitlements(base, [], NOW, {}).has('internal_missions'), false, base + ' does not include it');
  assert.equal(resolveEntitlements('pro', [], NOW, {tutor: true, customerSuccess: true, certificate: true}).has('internal_missions'), false);
  assert.ok(validateCombination('enterprise', [{key: 'internal_missions', quantity: 1}]).errors.includes('ALREADY_INCLUDED:internal_missions'), 'never charge twice');
  assert.equal(resolveEntitlements('enterprise', [], NOW, {}).size, COMMERCIAL_CATALOG.filter(x => x.includedIn.includes('enterprise')).flatMap(x => x.entitlements).filter((v, i, a) => a.indexOf(v) === i).length);
});

test('capability matrix never shows internal_missions as separately billed or included for other plans', () => {
  const it = catalogItem('internal_missions');
  assert.equal(catalogPlanCell(it, 'enterprise'), 'contract_review', 'Enterprise stays "by contract" until Enterprise Modular is certified');
  for (const plan of ['free', 'starter', 'pro']) assert.equal(catalogPlanCell(it, plan), 'not_declared', plan);
});

test('enterprise-base migration: touches only internal_missions and never recomputes other rights', () => {
  const raw = read('supabase/migrations/20261114130000_internal_missions_enterprise_base.sql'), sql = raw.replace(/--.*$/gm, '');
  assert.doesNotMatch(sql, /commercial_recompute_entitlements\s*\(/, 'recompute would revoke hand-granted rights (Desempeño 360, internal owner)');
  assert.doesNotMatch(sql, /stripe|price|quota|checkout/i);
  assert.doesNotMatch(sql, /update\s+public\.commercial_modules|delete\s+from\s+public\.commercial_modules/i);
  assert.doesNotMatch(sql, /insert\s+into\s+public\.commercial_modules[^;]*plan_enterprise/is);
  const keys = [...sql.matchAll(/entitlement_key\s*=\s*'([a-z_]+)'/g)].map(m => m[1]);
  assert.ok(keys.length >= 2 && keys.every(k => k === 'internal_missions'), 'only internal_missions is read or written: ' + keys);
  assert.match(sql, /values\('internal_missions','company','module','included:enterprise-base',false,'\{internal_missions\}'/);
  assert.equal((sql.match(/security definer set search_path=''/g) ?? []).length, 3, 'definer functions pin search_path');
  assert.match(sql, /grant execute on function codezero_private\.sync_included_enterprise_base\(uuid,text\) to service_role/);
  assert.doesNotMatch(sql, /\bto\s+(anon|authenticated|public)\b/i);
  assert.match(sql, /sources <@ array\['included:enterprise-base','internal_missions:included'\]/, 'revokes only what this inclusion granted');
  const down = read('supabase/rollbacks/20261114130000_internal_missions_enterprise_base.down.sql');
  assert.doesNotMatch(down.replace(/--.*$/gm, ''), /delete\s+from\s+public\.commercial_audit_log/i, 'the audit log is append-only');
});

test('mission functions require the module and fail closed; withdrawing never does', () => {
  const sql = read('supabase/migrations/20261114120000_internal_missions_market.sql');
  const code = sql.replace(/--.*$/gm, '');
  assert.equal((code.match(/MISSION_MODULE_NOT_INCLUDED/g) ?? []).length, 4, 'save(apply), apply, decide and accept');
  assert.match(sql, /p_application_mode='apply' and not codezero_private\.org_module_access\(p_org,p_actor,'internal_missions'\)/, 'invite-only challenges are not gated');
  const withdraw = sql.slice(sql.indexOf('create function public.withdraw_organization_challenge_application'), sql.indexOf('-- Un líder elige o rechaza'));
  assert.doesNotMatch(withdraw, /org_module_access/, 'an applicant can always withdraw');
  assert.match(sql, /COMMERCIAL_MODULES_NOT_INSTALLED/);
});

test('the page asks the server for the entitlement before showing anything', () => {
  const page = read('app/misiones/page.tsx');
  assert.match(page, /rpc\('has_module_access',\{p_org:org,p_entitlement:MISSION_ENTITLEMENT\}\)/);
  assert.ok(page.indexOf("has_module_access") < page.indexOf("supabase.from('organization_challenges')") || page.indexOf("has_module_access") < page.indexOf('const [subs,reviews,catalog]'), 'guard runs before the heavy reads');
  assert.match(page, /access\.data!==true\)return/, 'fails closed on error or false');
  assert.match(page, /t\.notIncluded/);
  assert.equal(missionError('ERROR: MISSION_MODULE_NOT_INCLUDED'), 'MISSION_MODULE_NOT_INCLUDED');
  for (const l of ['es', 'en', 'pt', 'fr']) { const c = missionCopy(l); assert.match(c.notIncluded, /Enterprise/); assert.ok(c.errors.MISSION_MODULE_NOT_INCLUDED); }
});


test('application foreign keys have supporting indexes', () => {
  const sql = read('supabase/migrations/20261114120000_internal_missions_market.sql');
  assert.match(sql, /organization_challenge_applications_challenge_org on public\\.organization_challenge_applications\\(challenge_id,organization_id\\)/);
  assert.match(sql, /organization_challenge_applications_decided_by on public\\.organization_challenge_applications\\(decided_by\\)/);
});
