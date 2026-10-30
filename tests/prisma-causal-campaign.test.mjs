import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCampaign, replayCampaign, decideCampaign, campaignView, causalHistory, explain, stateDigest} from '../lib/detroid/causal-campaign.ts';
import {campaignRunService, memoryCampaignRunRepository} from '../lib/detroid/campaign-run-service.ts';
import {replay} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {PRISMA_SUPPLIER_CAMPAIGN as def} from '../lib/detroid/scenarios/prisma-supplier-campaign.ts';

const cmd = (node, choice, requestId = `${node}-${choice}`) => ({node, choice, requestId, reason: 'Comparé costos, riesgos y relaciones antes de decidir.', confidence: 60, assistance: 'independent'});
const play = (...pairs) => pairs.map(([n, c]) => cmd(n, c));
const LOCKIN = play(['c1-supplier', 'exclusive'], ['c1-team', 'hire'], ['c2-renewal', 'accept_renewal'], ['c2-team', 'negotiate_date']);
const DIVERSE = play(['c1-supplier', 'diversify'], ['c1-team', 'hire'], ['c2-renewal', 'expand_suppliers'], ['c2-team', 'negotiate_date']);
const RECOVERY = play(['c1-supplier', 'exclusive'], ['c1-team', 'hire'], ['c2-renewal', 'negotiate_exit'], ['c2-team', 'negotiate_date']);
const clone = v => structuredClone(v);

test('story: three linked chapters over nine months validate with zero issues', () => {
  assert.deepEqual(validateCampaign(def), []);
  assert.equal(def.chapters.length, 3);
  assert.deepEqual(def.chapters.map(c => c.month), [1, 4, 9]);
});

test('chapter-1 exclusivity fires the chapter-3 ultimatum event and changes options there', () => {
  const st = replayCampaign(def, LOCKIN);
  assert.equal(st.chapter, 'ch3-shock'); assert.equal(st.month, 9);
  assert.equal(st.flags.dependency_crisis, true);
  const view = campaignView(def, LOCKIN);
  assert.deepEqual(view.events, ['supplier_ultimatum']);
  assert.deepEqual(view.choices.map(c => c.id), ['accept_terms', 'emergency_switch', 'invest_quality']);
  assert.equal(view.choices.find(c => c.id === 'invest_quality').difficulty, 55);
  const why = explain(def, LOCKIN, 'supplier_ultimatum');
  assert.equal(why.length, 1); assert.deepEqual(why[0].cause, {sequence: 1, chapter: 'ch1-foundation', node: 'c1-supplier', choice: 'exclusive'});
  const hike = explain(def, LOCKIN, 'price_hike')[0];
  assert.equal(hike.kind, 'cross'); assert.equal(hike.status, 'applied'); assert.equal(hike.observed.month, 9); assert.equal(hike.cause.month, undefined);
  assert.equal(hike.cause.chapter, 'ch1-foundation');
});

test('alternative route: diversifying means the ultimatum never happens and other options appear', () => {
  const st = replayCampaign(def, DIVERSE);
  assert.equal(st.flags.dependency_crisis, false);
  const view = campaignView(def, DIVERSE);
  assert.deepEqual(view.events, []);
  assert.deepEqual(view.choices.map(c => c.id), ['steady_sourcing', 'invest_quality']);
  assert.equal(view.choices.find(c => c.id === 'invest_quality').difficulty, 30);
  assert.equal(explain(def, DIVERSE, 'price_hike').length, 0);
  assert.throws(() => decideCampaign(def, DIVERSE, cmd('c3-shock', 'accept_terms')), /CHOICE_UNAVAILABLE/);
});

test('recovery route: exit clause cancels the reversible deferred price hike and prevents the event', () => {
  const st = replayCampaign(def, RECOVERY);
  const hike = st.ledger.find(l => l.effect === 'price_hike');
  assert.equal(hike.status, 'cancelled'); assert.equal(st.flags.dependency_crisis, false);
  assert.equal(st.metrics['resources.cash'], 100 + 30 - 15 - 10 - 5);
  const lock = replayCampaign(def, LOCKIN);
  assert.equal(lock.metrics['resources.cash'], 100 + 30 - 15 - 5 - 40);
});

test('decisions modify availability in chapter 2 (availability + context)', () => {
  const a = campaignView(def, play(['c1-supplier', 'exclusive'], ['c1-team', 'hire']));
  const b = campaignView(def, play(['c1-supplier', 'diversify'], ['c1-team', 'hire']));
  assert.deepEqual(a.choices.map(c => c.id), ['negotiate_exit', 'accept_renewal']);
  assert.deepEqual(b.choices.map(c => c.id), ['expand_suppliers']);
  assert.match(a.context[0], /exclusivo/); assert.match(b.context[0], /tres proveedores/);
  assert.equal(a.dilemma.tradeoffs.length, 2);
});

test('cumulative effect: burnout only after second crunch, and it raises later difficulty', () => {
  const one = replayCampaign(def, play(['c1-supplier', 'exclusive'], ['c1-team', 'crunch'], ['c2-renewal', 'accept_renewal'], ['c2-team', 'negotiate_date']));
  assert.equal(one.flags.burnout, false); assert.equal(one.accumulators.fatigue, 1);
  const twice = play(['c1-supplier', 'exclusive'], ['c1-team', 'crunch'], ['c2-renewal', 'accept_renewal'], ['c2-team', 'crunch']);
  const two = replayCampaign(def, twice);
  assert.equal(two.flags.burnout, true); assert.equal(two.metrics['relationships.team'], 40);
  assert.equal(campaignView(def, twice).choices.find(c => c.id === 'emergency_switch').difficulty, 85);
  // conditional effect: capacity 70 after crunch -> client won
  assert.equal(two.ledger.find(l => l.effect === 'client_won').status, 'applied');
  const hired = replayCampaign(def, play(['c1-supplier', 'exclusive'], ['c1-team', 'hire'], ['c2-renewal', 'accept_renewal'], ['c2-team', 'crunch']));
  assert.equal(hired.ledger.find(l => l.effect === 'client_won').status, 'condition_false');
});

test('irreversible consequence is marked in the audit ledger', () => {
  const h = causalHistory(def, [...LOCKIN, cmd('c3-shock', 'emergency_switch')]);
  const e = h.entries.find(x => x.effect === 'supplier_broken');
  assert.equal(e.irreversible, true); assert.match(e.explanation, /decisión #5 c3-shock.emergency_switch/);
  assert.match(h.digest, /^[0-9a-f]{64}$/);
});

test('deterministic replay, idempotency and stale protection', () => {
  const full = [...LOCKIN, cmd('c3-shock', 'accept_terms')];
  assert.deepEqual(replayCampaign(def, clone(full)), replayCampaign(def, full));
  assert.equal(stateDigest(replayCampaign(def, full)), stateDigest(replayCampaign(def, clone(full))));
  assert.deepEqual(decideCampaign(def, full.slice(0, 4), full[3]), replayCampaign(def, full.slice(0, 4)));
  assert.throws(() => decideCampaign(def, full.slice(0, 4), {...full[3], reason: 'Otro motivo diferente aquí.'}), /IDEMPOTENCY_CONFLICT/);
  assert.throws(() => decideCampaign(def, [], cmd('c3-shock', 'accept_terms')), /STALE_DECISION/);
  assert.throws(() => decideCampaign(def, full, cmd('c3-close', 'x')), /STALE_DECISION/);
  assert.throws(() => decideCampaign(def, [], {...cmd('c1-supplier', 'exclusive'), confidence: 101}), /INVALID_COMMAND/);
});

test('historical single-chapter attempts are untouched (compatibility)', () => {
  const st = replay(FIRST_CHAPTER, [{node: 'request', choice: 'promise', requestId: 'r1', reason: 'Revisé los hechos y las alternativas disponibles.', confidence: 70, assistance: 'independent'}]);
  assert.equal(st.node, 'commitment');
});

test('learner view never exposes pending effects, ledger or future nodes', () => {
  const view = campaignView(def, play(['c1-supplier', 'exclusive']));
  const s = JSON.stringify(view);
  assert.ok(!s.includes('price_hike') && !s.includes('pending') && !s.includes('ch3') && !s.includes('ultimatum'));
});

const base = () => clone(def);
const codes = d => validateCampaign(d).map(i => i.code);
test('validator: cycles, unreachable nodes, impossible dependencies and contradictions', () => {
  let d = base(); d.chapters[0].nodes[1].choices[0].next = 'c1-supplier'; assert.ok(codes(d).includes('CYCLE'));
  d = base(); d.chapters[1].nodes.push({id: 'orphan', title: 'x', terminal: true, choices: []}); assert.ok(codes(d).includes('UNREACHABLE_NODE'));
  d = base(); d.chapters[0].nodes[0].choices[1].requires = {decided: {node: 'c3-shock', choice: 'accept_terms'}}; assert.ok(codes(d).includes('IMPOSSIBLE_DEPENDENCY'));
  d = base(); d.chapters[2].nodes[0].choices[3].requires = {all: [{flag: 'burnout'}, {not: {flag: 'burnout'}}]}; assert.ok(codes(d).includes('CONTRADICTORY_CONDITION'));
  d = base(); d.chapters[2].nodes[0].choices[3].requires = {all: [{metric: 'resources.cash', gte: 50}, {metric: 'resources.cash', lte: 10}]}; assert.ok(codes(d).includes('CONTRADICTORY_CONDITION'));
  d = base(); d.chapters[0].nodes[0].choices[0].effects[1].irreversible = true; assert.ok(codes(d).includes('IRREVERSIBLE_CANCELLABLE'));
  d = base(); d.chapters[1].nodes[0].choices[0].effects.push({id: 'past', kind: 'deferred', atChapter: 'ch1-foundation', delta: {}}); assert.ok(codes(d).includes('DEFERRED_INTO_PAST'));
  d = base(); d.chapters[0].nodes[0].choices[0].effects[0].delta['resources.ghost'] = 1; assert.ok(codes(d).includes('UNKNOWN_METRIC'));
  d = base(); d.chapters[1].month = 1; assert.ok(codes(d).includes('NON_MONOTONIC_TIMELINE'));
  d = base(); d.chapters[0].nodes[1].choices[0].next = 'c3-shock'; assert.ok(codes(d).includes('INVALID_CHAPTER_TRANSITION'));
});

test('validator: inaccessible states and soft-locks found by exhaustive exploration', () => {
  let d = base(); d.chapters[0].nodes[0].effects; d.chapters[0].nodes[0].choices[0].effects[0].set = {};
  // exclusive_contract never set -> flag unused setter + choices requiring it are dead
  assert.ok(codes(d).includes('FLAG_NEVER_SET'));
  d = base(); d.chapters[2].nodes[0].choices[3].requires = {flag: 'dependency_crisis'}; d.chapters[2].nodes[0].choices[2].requires = {flag: 'burnout'};
  const c = codes(d); assert.ok(c.includes('SOFT_LOCK'));
  d = base(); d.chapters[2].nodes[0].choices[2].requires = {all: [{flag: 'dependency_crisis'}, {flag: 'exit_clause'}]};
  assert.ok(codes(d).includes('INACCESSIBLE_CHOICE'));
});

/* ----------------------------- Service-level ----------------------------- */
const A = {id: 'user-a', organizationId: 'org-1', active: true};
const B = {id: 'user-b', organizationId: 'org-2', active: true};
const registry = async (id, v) => id === def.id && v === def.version ? def : null;
const svc = (repo = memoryCampaignRunRepository(() => new Promise(r => setImmediate(r)))) => ({repo, s: campaignRunService({repository: repo, campaign: registry})});

test('service: client-supplied state is ignored; only whitelisted command fields are stored', async () => {
  const {repo, s} = svc(); await s.start(A, {id: 'run1', campaignId: def.id, campaignVersion: 1});
  const out = await s.decide(A, 'run1', {...cmd('c1-supplier', 'diversify'), metrics: {'resources.cash': 9999}, flags: {exit_clause: true}, state: {node: 'c3-close'}});
  assert.equal(out.metrics['resources.cash'], 90); assert.equal(out.node, 'c1-team');
  assert.deepEqual(Object.keys(repo.rows.get('org-1/run1').commands[0]).sort(), ['assistance', 'choice', 'confidence', 'node', 'reason', 'requestId']);
});

test('service: multi-tenant isolation (other org and other owner see NOT_FOUND)', async () => {
  const {s} = svc(); await s.start(A, {id: 'run1', campaignId: def.id, campaignVersion: 1});
  await assert.rejects(s.view(B, 'run1'), /NOT_FOUND/);
  await assert.rejects(s.decide(B, 'run1', cmd('c1-supplier', 'exclusive')), /NOT_FOUND/);
  await assert.rejects(s.view({id: 'user-c', organizationId: 'org-1', active: true}, 'run1'), /NOT_FOUND/);
  await assert.rejects(s.view({...A, active: false}, 'run1'), /FORBIDDEN/);
  // Same run id in another org is a different, independent row.
  await s.start(B, {id: 'run1', campaignId: def.id, campaignVersion: 1});
  await s.decide(B, 'run1', cmd('c1-supplier', 'exclusive'));
  assert.equal((await s.view(A, 'run1')).decisions, 0);
});

test('service: concurrent conflicting decisions — exactly one wins, no lost update', async () => {
  const {repo, s} = svc(); await s.start(A, {id: 'run1', campaignId: def.id, campaignVersion: 1});
  const results = await Promise.allSettled([s.decide(A, 'run1', cmd('c1-supplier', 'exclusive', 'ra')), s.decide(A, 'run1', cmd('c1-supplier', 'diversify', 'rb'))]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.match(results.find(r => r.status === 'rejected').reason.message, /STALE_DECISION/);
  const row = repo.rows.get('org-1/run1'); assert.equal(row.revision, 1); assert.equal(row.commands.length, 1);
});

test('service: concurrent identical retries are idempotent', async () => {
  const {repo, s} = svc(); await s.start(A, {id: 'run1', campaignId: def.id, campaignVersion: 1});
  const c = cmd('c1-supplier', 'exclusive', 'same');
  const res = await Promise.all(Array.from({length: 8}, () => s.decide(A, 'run1', c)));
  assert.equal(res.filter(r => !r.replayed).length, 1);
  assert.equal(repo.rows.get('org-1/run1').commands.length, 1);
});

test('service: state recovery rebuilds digest from commands after tampering', async () => {
  const {repo, s} = svc(); await s.start(A, {id: 'run1', campaignId: def.id, campaignVersion: 1});
  for (const c of LOCKIN) await s.decide(A, 'run1', c);
  assert.deepEqual(await s.recover(A, 'run1'), {repaired: false, revision: 4});
  repo.rows.get('org-1/run1').stateDigest = 'tampered';
  assert.deepEqual(await s.recover(A, 'run1'), {repaired: true, revision: 5});
  assert.equal(repo.rows.get('org-1/run1').stateDigest, stateDigest(replayCampaign(def, LOCKIN)));
  const hist = await s.history(A, 'run1'); assert.ok(hist.entries.some(e => e.event === 'supplier_ultimatum'));
});

test('service: unknown or corrupt campaign versions fail closed', async () => {
  const {s} = svc();
  await assert.rejects(s.start(A, {id: 'r', campaignId: def.id, campaignVersion: 2}), /CAMPAIGN_UNAVAILABLE/);
  const bad = campaignRunService({repository: memoryCampaignRunRepository(), campaign: async () => ({...base(), chapters: []})});
  await assert.rejects(bad.start(A, {id: 'r', campaignId: def.id, campaignVersion: 1}), /CAMPAIGN_UNAVAILABLE/);
});

/* ------------------------- Supabase adapter (mock RPC) ------------------------- */
import {loadTs} from './helpers/load-typescript.mjs';
const {supabaseCampaignRunRepository} = loadTs('lib/detroid/supabase-campaign-run-repository.ts');
const U = '00000000-0000-4000-8000-000000000001', O = '00000000-0000-4000-8000-000000000101';
const row = {id: 'run1', organization_id: O, owner_id: U, campaign_id: def.id, campaign_version: 1, revision: 2, commands: [], state_digest: 'a'.repeat(64)};

test('adapter: maps RPC rows, forwards trusted actor and org, fails closed', async () => {
  const calls = [];
  const repo = supabaseCampaignRunRepository({rpc: async (fn, args) => { calls.push([fn, args]); return {data: {applied: false, run: row}, error: null}; }}, U);
  const r = await repo.read(O, 'run1');
  assert.equal(r.organizationId, O); assert.equal(r.revision, 2);
  assert.deepEqual(calls[0], ['prisma_campaign_run_store', {p_actor: U, p_org: O, p_action: 'read', p_id: 'run1', p_expected: null, p_run: null}]);
  await assert.rejects(repo.insert({...r, ownerId: '00000000-0000-4000-8000-000000000009'}), /FORBIDDEN/);
  await assert.rejects(repo.read('not-a-uuid', 'run1'), /NOT_FOUND/);
  assert.throws(() => supabaseCampaignRunRepository({rpc: async () => ({})}, 'x'), /INVALID_ACTOR/);
  const foreign = supabaseCampaignRunRepository({rpc: async () => ({data: {applied: false, run: {...row, owner_id: O}}, error: null})}, U);
  await assert.rejects(foreign.read(O, 'run1'), /INVALID_STORE_RESPONSE/);
  const denied = supabaseCampaignRunRepository({rpc: async () => ({data: null, error: {code: '42501'}})}, U);
  await assert.rejects(denied.read(O, 'run1'), /FORBIDDEN/);
});

test('route: disabled by default (feature flag off) and does not touch session', async () => {
  let touched = false;
  const route = loadTs('app/api/detroid/causal/route.ts', {
    '../../../../lib/detroid/causal-campaign-server': {prismaCausalEnabled: () => false, causalCampaignSession: async () => { touched = true; }},
  });
  const res = await route.GET(new Request('https://x/api/detroid/causal?org=' + O + '&id=run1'));
  assert.equal(res.status, 404); assert.equal(touched, false);
});

test('route: decide passes raw command to service, non-members get 404', async () => {
  const seen = [];
  const service = {decide: async (actor, id, command) => { seen.push({actor, id, command}); return {ok: true}; }};
  const route = loadTs('app/api/detroid/causal/route.ts', {
    '../../../../lib/detroid/causal-campaign-server': {prismaCausalEnabled: () => true, causalCampaignSession: async org => org === O ? {actor: {id: U, organizationId: O, active: true}, service} : {actor: null, service: null}},
    '../../../../lib/workspace-sandbox': {trustedWorkspaceMutation: () => true},
    '../../../../lib/rate-limit': {consumeRateLimit: async () => ({allowed: true})},
  });
  const post = org => new Request(`https://x/api/detroid/causal?org=${org}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({action: 'decide', id: 'run1', command: cmd('c1-supplier', 'exclusive')})});
  assert.equal((await route.POST(post(O))).status, 200);
  assert.equal(seen[0].actor.id, U); assert.equal(seen[0].command.choice, 'exclusive');
  assert.equal((await route.POST(post('00000000-0000-4000-8000-000000000102'))).status, 404);
  assert.equal((await route.POST(post('bad'))).status, 400);
});

/* ----------------------------- UI (server render) ----------------------------- */
test('player UI: renders selector without orgs message, and campaign state with choices', async () => {
  const ts = (await import('typescript')).default, fs = await import('node:fs'), {createRequire} = await import('node:module');
  const req = createRequire(import.meta.url), {renderToStaticMarkup} = req('react-dom/server'), React = req('react');
  const src = fs.readFileSync('app/components/detroid/causal-campaign-player.tsx', 'utf8');
  const code = ts.transpileModule(src, {compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022}}).outputText;
  const mod = {exports: {}}; new Function('require', 'module', 'exports', code)(n => n.endsWith('.css') ? new Proxy({}, {get: (_, k) => String(k)}) : req(n), mod, mod.exports);
  const Player = mod.exports.default;
  const campaigns = [{id: def.id, version: 1, chapters: def.chapters.map(c => ({id: c.id, title: c.title, month: c.month}))}];
  assert.match(renderToStaticMarkup(React.createElement(Player, {organizations: [], campaigns})), /organización activa/);
  const html = renderToStaticMarkup(React.createElement(Player, {organizations: [{id: O, name: 'Acme'}], campaigns}));
  assert.match(html, /Campaña causal Prisma/); assert.match(html, /Acme/); assert.match(html, /Nueva campaña/);
});

/* ----------------------- Oversight policy (team leaders/admins) ----------------------- */
import {mayOversee} from '../lib/detroid/campaign-run-service.ts';
const M = [
  {userId: 'owner1', role: 'owner', reportsTo: null, active: true, displayName: 'Dueña'},
  {userId: 'admin1', role: 'admin', reportsTo: null, active: true, displayName: 'Admin'},
  {userId: 'lead1', role: 'manager', reportsTo: 'owner1', active: true, displayName: 'Líder 1'},
  {userId: 'sup1', role: 'supervisor', reportsTo: 'lead1', active: true, displayName: 'Supervisor'},
  {userId: 'emp1', role: 'learner', reportsTo: 'sup1', active: true, displayName: 'Empleada 1'},
  {userId: 'emp2', role: 'learner', reportsTo: 'lead2', active: true, displayName: 'Empleado 2'},
  {userId: 'lead2', role: 'manager', reportsTo: null, active: true, displayName: 'Líder 2'},
  {userId: 'gone', role: 'admin', reportsTo: null, active: false, displayName: 'Inactivo'},
];
test('policy: admins see all; leaders only their transitive chain; learners nobody', () => {
  assert.ok(mayOversee(M, 'owner1', 'emp2')); assert.ok(mayOversee(M, 'admin1', 'emp1'));
  assert.ok(mayOversee(M, 'lead1', 'emp1')); assert.ok(mayOversee(M, 'sup1', 'emp1'));
  assert.ok(!mayOversee(M, 'lead1', 'emp2')); assert.ok(!mayOversee(M, 'lead2', 'emp1'));
  assert.ok(!mayOversee(M, 'sup1', 'lead1')); assert.ok(!mayOversee(M, 'emp1', 'emp2')); assert.ok(!mayOversee(M, 'emp1', 'sup1'));
  assert.ok(!mayOversee(M, 'gone', 'emp1'));
  const cyc = [{userId: 'a', role: 'manager', reportsTo: 'b', active: true}, {userId: 'b', role: 'learner', reportsTo: 'a', active: true}, {userId: 'c', role: 'learner', reportsTo: 'b', active: true}];
  assert.ok(mayOversee(cyc, 'a', 'c')); assert.ok(!mayOversee([...cyc, {userId: 'd', role: 'learner', reportsTo: 'd', active: true}], 'a', 'd'));
});

/** One shared row store; each actor gets a repository bound to its identity (as the RPC binds p_actor). */
function orgStore() {
  const base = memoryCampaignRunRepository(undefined, undefined, {'org-1': M});
  const bound = id => { const r = memoryCampaignRunRepository(undefined, id, {'org-1': M}); return {...base, rows: base.rows,
    listProgress: o => { r.rows.clear(); for (const [k, v] of base.rows) r.rows.set(k, v); return r.listProgress(o); },
    readForOversight: (o, ow, i) => { r.rows.clear(); for (const [k, v] of base.rows) r.rows.set(k, v); return r.readForOversight(o, ow, i); }}; };
  return id => campaignRunService({repository: bound(id), campaign: registry});
}
test('service: learner board shows peers progress only, no run ids, metrics or decisions of others', async () => {
  const svcOf = orgStore();
  const actor = id => ({id, organizationId: 'org-1', active: true});
  await svcOf('emp1').start(actor('emp1'), {id: 'run-e1', campaignId: def.id, campaignVersion: 1});
  for (const c of LOCKIN) await svcOf('emp1').decide(actor('emp1'), 'run-e1', c);
  await svcOf('emp2').start(actor('emp2'), {id: 'run-e2', campaignId: def.id, campaignVersion: 1});
  await svcOf('emp2').decide(actor('emp2'), 'run-e2', cmd('c1-supplier', 'diversify'));

  const board = await svcOf('emp2').progressBoard(actor('emp2'));
  const peer = board.find(b => b.ownerId === 'emp1'), me = board.find(b => b.ownerId === 'emp2');
  assert.deepEqual({chapter: peer.chapter, month: peer.month, decisions: peer.decisions, finished: peer.finished, runId: peer.runId}, {chapter: 'ch3-shock', month: 9, decisions: 4, finished: false, runId: null});
  assert.equal(me.runId, 'run-e2'); assert.equal(me.own, true);
  const text = JSON.stringify(board);
  for (const leak of ['exclusive', 'metrics', 'resources.', 'commands', 'reason', 'ledger', 'stateDigest']) assert.ok(!text.includes(leak), leak);

  // Learners cannot inspect or decide on someone else's run.
  await assert.rejects(svcOf('emp2').inspect(actor('emp2'), 'emp1', 'run-e1'), /FORBIDDEN/);
  await assert.rejects(svcOf('emp2').view(actor('emp2'), 'run-e1'), /NOT_FOUND/);
  await assert.rejects(svcOf('emp2').decide(actor('emp2'), 'run-e1', cmd('c3-shock', 'accept_terms')), /NOT_FOUND/);

  // Leaders: chain only, read-only with causal history. Admins: everyone.
  const seen = await svcOf('lead1').inspect(actor('lead1'), 'emp1', 'run-e1');
  assert.equal(seen.readOnly, true); assert.deepEqual(seen.events, ['supplier_ultimatum']); assert.ok(seen.history.some(h => h.effect === 'price_hike'));
  await assert.rejects(svcOf('lead1').inspect(actor('lead1'), 'emp2', 'run-e2'), /FORBIDDEN/);
  assert.equal((await svcOf('lead2').inspect(actor('lead2'), 'emp2', 'run-e2')).decisions, 1);
  assert.equal((await svcOf('admin1').inspect(actor('admin1'), 'emp2', 'run-e2')).decisions, 1);
  await assert.rejects(svcOf('lead1').decide(actor('lead1'), 'run-e1', cmd('c3-shock', 'accept_terms')), /NOT_FOUND/);
  // Leader board carries run ids (for inspection); learner board did not.
  assert.equal((await svcOf('lead1').progressBoard(actor('lead1'), {leader: true})).find(b => b.ownerId === 'emp1').runId, 'run-e1');
  // Outsiders of the org get nothing.
  await assert.rejects(svcOf('stranger').progressBoard(actor('stranger')), /FORBIDDEN/);
});
