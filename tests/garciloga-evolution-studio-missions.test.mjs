import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {validateScenario} from '../lib/detroid/engine.ts';
import {validateEditorContent} from '../lib/detroid/enterprise/editor.ts';
import {decodeManagement} from '../lib/detroid/enterprise/management.ts';
import {decodeManagementRead} from '../lib/detroid/enterprise/management-http.ts';
import * as S from '../lib/evolution/scenario-studio.ts';
import {collaborationSummary, cooperativeMissionsEnabled} from '../lib/evolution/cooperative-mission.ts';
import {studioCopy, missionCopy} from '../lib/localization/scenario-studio.ts';

const T = {id: FIRST_CHAPTER.id, version: 1, status: 'approved', scope: {kind: 'global'}, scenario: structuredClone(FIRST_CHAPTER)};
const ORG = '00000000-0000-4000-8000-000000000001';
const base = () => S.draftFromTemplate(T, 'acme-case');

test('a fresh draft from the approved template passes diagnostics AND the server contract', () => {
  const d = base(), r = S.diagnose(d, T);
  assert.equal(r.ok, true); assert.deepEqual(r.issues, []);
  assert.doesNotThrow(() => validateEditorContent({...d, organizationId: ORG}, T));
  assert.equal(r.stats.nodes, FIRST_CHAPTER.nodes.length);
});
test('diagnostics are located and agree with the canonical validators', () => {
  const added = S.addNode(base(), 'Nueva escena');
  const r = S.diagnose(added.draft, T);
  assert.deepEqual(r.issues.map(i => i.code).sort(), ['DEAD_END', 'UNREACHABLE']);
  assert.ok(r.issues.every(i => i.node === added.id));
  assert.equal(r.ok, false);
  assert.throws(() => validateScenario(added.draft.scenario));
  const loop = structuredClone(base()); loop.scenario.nodes.find(n => n.id === 'review').choices[0].next = 'request';
  assert.ok(S.diagnose(loop, T).issues.some(i => i.code === 'CYCLE'));
  const pii = S.updateNode(base(), 'request', {title: 'Llama al 55 1234 5678 9012'});
  assert.ok(S.diagnose(pii, T).issues.some(i => i.code === 'CONTACT_DATA' && i.node === 'request'));
});
test('a valid extension (new scene routed back to the approved target) is accepted by the server contract', () => {
  let {draft, id} = S.addNode(base(), 'Reunión adicional con el cliente');
  draft = S.addChoice(draft, id, 'commitment', 'Proponer un compromiso', {trust: 1});
  const anchorFrom = FIRST_CHAPTER.nodes.find(n => n.id === 'request').choices.find(c => c.next === 'commitment');
  draft = S.updateChoice(draft, T, 'request', anchorFrom.id, {next: id});
  const r = S.diagnose(draft, T);
  assert.deepEqual(r.issues, []); assert.equal(r.ok, true);
  assert.doesNotThrow(() => validateEditorContent({...draft, organizationId: ORG}, T));
});
test('template anchors cannot lose their causal contract or be removed', () => {
  const anchor = FIRST_CHAPTER.nodes[0];
  assert.throws(() => S.updateChoice(base(), T, anchor.id, anchor.choices[0].id, {delta: {trust: 99}}), /TEMPLATE_ANCHOR/);
  assert.throws(() => S.removeNode(base(), T, anchor.id), /TEMPLATE_ANCHOR/);
  assert.throws(() => S.removeChoice(base(), T, anchor.id, anchor.choices[0].id), /TEMPLATE_ANCHOR/);
  const tampered = structuredClone(base()); tampered.scenario.nodes[0].choices.pop();
  assert.ok(S.diagnose(tampered, T).issues.some(i => i.code === 'TEMPLATE_ANCHOR'));
  const relabeled = S.updateChoice(base(), T, anchor.id, anchor.choices[0].id, {label: 'Texto nuevo'});
  assert.equal(S.diagnose(relabeled, T).ok, true);
});
test('removing an extension cleans references; layout covers every node', () => {
  const {draft, id} = S.addNode(base(), 'Temporal');
  const cleaned = S.removeNode(draft, T, id);
  assert.ok(!cleaned.scenario.nodes.some(n => n.id === id));
  const g = S.layout(draft.scenario, T);
  assert.equal(g.nodes.length, draft.scenario.nodes.length);
  assert.ok(g.nodes.find(n => n.id === id).orphan);
  assert.ok(g.nodes.filter(n => !n.orphan).every(n => n.x >= 40 && n.y >= 40));
});
test('preview plays the draft through the canonical engine without saving', () => {
  const d = base();
  const first = S.preview(d, []);
  assert.equal(first.node, FIRST_CHAPTER.start); assert.deepEqual(first.metrics, FIRST_CHAPTER.initial);
  const after = S.preview(d, [first.options[0].id]);
  assert.equal(after.path.length, 1);
  assert.throws(() => S.preview(d, ['nope']), /INVALID_TRANSITION/);
});
test('save/validate/submit commands are exactly what the existing management API accepts', () => {
  const d = base();
  assert.ok(decodeManagement(S.saveCommand(d, {organizationId: ORG}, 0, 'req1')));
  assert.ok(decodeManagement(S.workflowCommand(d, {organizationId: ORG}, 'validate', 1, 'req2')));
  assert.ok(decodeManagement(S.workflowCommand(d, {organizationId: ORG, teamId: ORG}, 'submit_review', 1, 'req3')));
  assert.equal(decodeManagement({...S.saveCommand(d, {organizationId: ORG}, 0, 'req4'), action: 'publish'}), null, 'publish needs no payload: studio never publishes');
});
test('role coverage warning for cooperative missions', () => {
  let d = base();
  const r = S.diagnose(d, T);
  assert.ok(r.warnings.every(w => w.code === 'ROLE_COVERAGE'));
  assert.ok(!r.warnings.some(w => w.node === FIRST_CHAPTER.start));
  d = S.upsertActor(d, {id: 'ops', fictionalRole: 'Operaciones', goal: 'Cuidar la capacidad'});
  for (const n of d.scenario.nodes.filter(n => !n.terminal)) d = S.setNodeActors(d, n.id, ['lead', 'ops']);
  assert.deepEqual(S.diagnose(d, T).warnings, []);
  assert.throws(() => S.setNodeActors(d, 'request', ['ghost']), /INVALID_STUDIO_EDIT/);
});
const contrib = (sequence, role, metricChanges, triggered = []) => ({sequence, userId: 'user-' + role, fictionalActorId: role, nodeId: 'n' + sequence, choiceId: 'c', requestId: 'r' + sequence, metricChanges, triggered});
test('collaboration summary: by fictional role, handoffs, cross-role delayed consequences, collective totals', () => {
  const s = collaborationSummary([contrib(1, 'negotiator', {trust: 5, budget: -10}), contrib(2, 'resources', {capacity: -5}), contrib(3, 'negotiator', {trust: 3}, ['1-0', '2-0']), contrib(4, 'negotiator', {})], ['coordinator', 'negotiator', 'resources']);
  assert.equal(s.decisions, 4); assert.equal(s.handoffs, 2);
  assert.deepEqual(s.silentRoles, ['coordinator']);
  assert.deepEqual(s.crossRole, [{causeSequence: 2, causeRole: 'resources', surfacedAt: 3, affectedRole: 'negotiator'}]);
  assert.deepEqual(s.collective, {trust: 8, budget: -10, capacity: -5});
  const json = JSON.stringify(s);
  assert.ok(!json.includes('user-'), 'no user ids'); assert.ok(!json.includes('"r1"') && !json.includes('requestId'), 'no request ids');
  assert.throws(() => collaborationSummary([contrib(2, 'x', {})], []), /INVALID_COLLABORATION_INPUT/);
  assert.equal(cooperativeMissionsEnabled({}), false); assert.equal(S.studioEnabled({}), false);
});
test('collaboration read kind requires team scope and lab read permission path', () => {
  assert.ok(decodeManagementRead(new URLSearchParams({kind: 'collaboration', organizationId: ORG, teamId: ORG, resourceId: 'mission-1'})));
  assert.equal(decodeManagementRead(new URLSearchParams({kind: 'collaboration', organizationId: ORG, resourceId: 'mission-1'})), null);
  const src = readFileSync(new URL('../lib/detroid/enterprise/management-server.ts', import.meta.url), 'utf8');
  assert.match(src, /kind==='collaboration'\)\{[\s\S]*?cooperativeMissionsEnabled\(\)[\s\S]*?team\.contributions\(actorId,s\)/);
});
test('translation coverage for studio and mission copy', () => {
  const shape = v => v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
  const strings = (v, p = '') => typeof v === 'string' ? [[p, v]] : Object.entries(v).flatMap(([k, x]) => strings(x, p + '.' + k));
  for (const fn of [studioCopy, missionCopy]) {
    const es = fn('es'), esMap = new Map(strings(es));
    for (const l of ['en', 'pt', 'fr']) {
      const c = fn(l); assert.deepEqual(shape(c), shape(es), l);
      for (const [p, v] of strings(c)) { assert.ok(v.trim() && !/\bbeta\b/i.test(v), l + p); assert.deepEqual(v.match(/\{\d\}/g) ?? [], esMap.get(p).match(/\{\d\}/g) ?? [], l + p); }
    }
  }
  const codes = ['DUPLICATE_ID','INVALID_ID','MISSING_TARGET','UNREACHABLE','CYCLE','DEAD_END','TERMINAL_WITH_CHOICES','NO_ENDING','EMPTY_TEXT','CONTACT_DATA','TOO_MANY_CHOICES','TEMPLATE_ANCHOR','LATER_UNREACHABLE','START_ACTOR','CONTRACT','ROLE_COVERAGE'];
  assert.deepEqual(Object.keys(studioCopy('es').issues).sort(), codes.sort());
});
test('F5: delayed consequences only on new choices, only toward later scenes; saved drafts reopen', () => {
  let {draft, id} = S.addNode(base(), 'Reunión adicional');
  draft = S.addChoice(draft, id, 'commitment', 'Proponer compromiso', {trust: 1});
  const anchorFrom = FIRST_CHAPTER.nodes.find(n => n.id === 'request').choices.find(c => c.next === 'commitment');
  draft = S.updateChoice(draft, T, 'request', anchorFrom.id, {next: id});
  const choice = draft.scenario.nodes.find(n => n.id === id).choices[0].id;
  assert.ok(S.delayedTargets(draft.scenario, 'commitment').includes('review'));
  const withLater = S.addDelayed(draft, T, id, choice, 'review', {risk: 5});
  assert.equal(S.diagnose(withLater, T).ok, true);
  assert.doesNotThrow(() => validateEditorContent({...withLater, organizationId: ORG}, T));
  assert.throws(() => S.addDelayed(draft, T, id, choice, 'request', {risk: 5}), /INVALID_STUDIO_EDIT/, 'cannot target an earlier scene');
  assert.throws(() => S.addDelayed(draft, T, 'request', anchorFrom.id, 'review', {risk: 5}), /TEMPLATE_ANCHOR/);
  assert.equal(S.removeDelayed(withLater, T, id, choice, 0).scenario.nodes.find(n => n.id === id).choices[0].later.length, 0);
  const saved = {id: 'acme-case', version: 2, template: {id: T.id, version: 1, approved: true}, scenario: withLater.scenario, actors: withLater.actors, constraints: [], rubrics: withLater.rubrics, bindings: withLater.bindings, organizationId: ORG};
  const reopened = S.draftFromSaved(saved);
  assert.equal(reopened.version, 2); assert.equal(reopened.templateId, T.id);
  assert.deepEqual(reopened.scenario, withLater.scenario); assert.notEqual(reopened.scenario, withLater.scenario, 'deep copy');
  assert.equal(S.draftFromSaved({id: '<x>'}), null);
});
test('F5: organization templates — scoped to their organization, invalid rows dropped, editor enforces scope', async () => {
  const {templatesFor, orgTemplatesEnabled} = S;
  const ORG2 = '00000000-0000-4000-8000-000000000002';
  const row = (org, extra = {}) => ({template_id: 'org-000000000000-acme', version: 1, organization_id: org, scenario: structuredClone(FIRST_CHAPTER), active: true, ...extra});
  const list = templatesFor(ORG, [T], [row(ORG), row(ORG2), row(ORG, {active: false}), row(ORG, {template_id: 'org-000000000000-bad', scenario: {id: 'x'}})]);
  assert.deepEqual(list.map(x => x.scope.kind + ':' + x.id), ['global:' + T.id, 'organization:org-000000000000-acme']);
  const orgTemplate = list[1];
  const d = S.draftFromTemplate(orgTemplate, 'from-company');
  assert.equal(S.diagnose(d, orgTemplate).ok, true);
  const {prepareCorporateScenarioDraft} = await import('../lib/detroid/enterprise/editor.ts');
  const snap = org => ({profile: {id: 'u1', status: 'active'}, organization: {id: org, active: true}, membership: {organizationId: org, userId: 'u1', role: 'owner', active: true}, laboratoryGrants: []});
  const access = {async loadAccessSnapshot(_a, org) { return snap(org); }};
  const registry = {async getApprovedTemplate() { return orgTemplate; }};
  await assert.rejects(prepareCorporateScenarioDraft('u1', {organizationId: ORG2}, {...d, organizationId: ORG2}, {access, templates: registry}), /TEMPLATE_UNAVAILABLE/, 'another organization cannot use it');
  const ok = await prepareCorporateScenarioDraft('u1', {organizationId: ORG}, {...d, organizationId: ORG}, {access, templates: registry});
  assert.deepEqual(ok.template, {id: orgTemplate.id, version: 1, approved: true}, 'the owning organization can');
  assert.equal(orgTemplatesEnabled({}), false);
});
