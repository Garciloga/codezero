import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {impactCenter, impactCsv, leaderScope, parseInterventions, simulateTalent, impactCenterEnabled, MIN_GROUP} from '../lib/evolution/impact-center.ts';
import {impactCopy} from '../lib/localization/impact-center.ts';

const KEYS = Object.keys(COMPETENCIES);
const NOW = new Date('2026-10-15T12:00:00.000Z');
const uid = i => '00000000-0000-4000-8000-' + String(i).padStart(12, '0');
const profile = key => ({position_key: key, version: 1, expected: Object.fromEntries(KEYS.map(k => [k, k === 'communication' ? 3 : 1])), weights: Object.fromEntries(KEYS.map(k => [k, 'medium']))});
const agent = profile('agent'), lead = profile('lead');
let n = 0;
const ev = (user, scores, extra = {}) => ({id: 'e' + (++n), user_id: user, organization_id: 'org', activity_key: 'a' + n, independent_key: 'k' + n,
  kind: 'project', competency_scores: scores, assistance: 'independent', review_source: 'manager', observed_at: '2026-10-0' + (n % 9 + 1) + 'T00:00:00.000Z', critical_errors: [], ...extra});
const people = Array.from({length: 7}, (_, i) => ({user_id: uid(i + 1), group: i < 6 ? 'agent' : 'lead', profile: i < 6 ? agent : lead}));
// Users 1–2 meet communication 3 with validated evidence; user 3 only with self-review (must not count).
const evidence = [1, 2].flatMap(u => [0, 1, 2].map(() => ev(uid(u), {communication: 3})))
  .concat([0, 1, 2].map(() => ev(uid(3), {communication: 3}, {review_source: 'self'})))
  .concat([ev(uid(99), {communication: 3})]); // outside scope
const view = impactCenter({people, evidence, fromMonth: '2026-09', toMonth: '2026-10', now: NOW});
const cell = (v, k) => v.coverage.find(c => c.key === k);

test('coverage counts only validated evidence of people in scope', () => {
  assert.deepEqual(cell(view, 'communication'), {key: 'communication', expectedPeople: 7, meeting: 2});
  assert.equal(view.source, 'validated_evidence');
  assert.deepEqual(view.guarantees, {aggregatesOnly: true, minGroup: MIN_GROUP, simulated: false, productivity: false});
  assert.equal(view.supportAreas.length, 3);
  assert.ok(view.supportAreas.every(k => cell(view, k).meeting / cell(view, k).expectedPeople <= 2 / 7), 'lowest coverage first');
});
test('aggregates never contain names or user ids', () => {
  const json = JSON.stringify(view);
  for (const p of people) assert.ok(!json.includes(p.user_id));
  assert.ok(!json.includes(uid(99)));
});
test('small groups are suppressed: whole view below MIN_GROUP, small positions and months hidden', () => {
  const small = impactCenter({people: people.slice(0, MIN_GROUP - 1), evidence, fromMonth: '2026-10', toMonth: '2026-10', now: NOW});
  assert.equal(small.suppressed, true);
  assert.ok(small.coverage.every(c => c.suppressed));
  assert.deepEqual(small.groups, []); assert.equal(small.months[0].validatedEvidence, 0); assert.equal(small.months[0].activePeople, null);
  assert.deepEqual(small.supportAreas, []);
  const leadRow = view.groups.find(g => g.group === 'lead');
  assert.equal(leadRow.size, null); assert.ok(leadRow.cells.every(c => c.suppressed));
  assert.equal(view.groups.find(g => g.group === 'agent').size, 6);
  assert.equal(view.months.at(-1).activePeople, null, 'only 2 active people (<5) → hidden');
  assert.equal(simulateTalent(small, [{key: 'communication', people: 3}], 'A'), null);
});
test('leader scope: transitive reports plus team mates, never the viewer', () => {
  const members = [{user_id: 'L', reports_to: null}, {user_id: 'a', reports_to: 'L'}, {user_id: 'b', reports_to: 'a'}, {user_id: 'c', reports_to: 'X'}, {user_id: 'X', reports_to: null}];
  assert.deepEqual([...leaderScope('L', members, ['t1', 'L'])].sort(), ['a', 'b', 't1']);
  const cyclic = [{user_id: 'p', reports_to: 'q'}, {user_id: 'q', reports_to: 'p'}];
  assert.deepEqual([...leaderScope('p', cyclic, [])], ['q']);
});
test('simulator: bounded parsing, capped by people below expected level, separate from real data', () => {
  assert.deepEqual(parseInterventions('communication:20,bogus:3,data:-1,communication:4,__proto__:1'), [{key: 'communication', people: 20}]);
  assert.deepEqual(parseInterventions(42), []);
  const before = JSON.stringify(view);
  const s = simulateTalent(view, [{key: 'communication', people: 20}], 'Escenario A');
  const c = s.cells.find(x => x.key === 'communication');
  assert.deepEqual(c, {key: 'communication', baseline: 2, projected: 7, expectedPeople: 7, added: 5});
  assert.equal(s.simulated, true); assert.ok(s.assumptions.length >= 4);
  assert.equal(JSON.stringify(view), before, 'real view unchanged');
});
test('CSV export: aggregates only, formula injection neutralized', () => {
  const csv = impactCsv(view, k => k === 'data' ? '=HYPERLINK("x")' : k, {competency: 'C', expected: 'E', meeting: 'M', suppressed: 'S'});
  assert.match(csv, /"communication","7","2"/);
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  for (const p of people) assert.ok(!csv.includes(p.user_id));
});
test('range validation and flag', () => {
  assert.throws(() => impactCenter({people, evidence, fromMonth: '2026-11', toMonth: '2026-10'}), /INVALID_IMPACT_RANGE/);
  assert.throws(() => impactCenter({people: [people[0], people[0]], evidence, fromMonth: '2026-10', toMonth: '2026-10'}), /INVALID_IMPACT_PEOPLE/);
  assert.equal(impactCenterEnabled({}), false);
});
test('translation coverage for impact copy', () => {
  const shape = v => v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
  const strings = (v, p = '') => typeof v === 'string' ? [[p, v]] : Object.entries(v).flatMap(([k, x]) => strings(x, p + '.' + k));
  const es = impactCopy('es'), esMap = new Map(strings(es));
  for (const l of ['en', 'pt', 'fr']) {
    const c = impactCopy(l); assert.deepEqual(shape(c), shape(es), l);
    for (const [p, v] of strings(c)) { assert.ok(v.trim() && !/\bbeta\b/i.test(v), l + p); assert.deepEqual(v.match(/\{\d\}/g) ?? [], esMap.get(p).match(/\{\d\}/g) ?? [], l + p); }
  }
});
test('server reader reuses organizationView with user session; no admin client; viewer excluded', () => {
  const src = readFileSync(new URL('../lib/evolution/impact-server.ts', import.meta.url), 'utf8');
  assert.match(src, /organizationView\(org, \[\.\.\.ORG_ROLES, \.\.\.LEADER_ROLES\]\)/);
  assert.doesNotMatch(src, /createAdmin|service_role/);
  assert.match(src, /id !== d\.user\.id/);
  const route = readFileSync(new URL('../app/api/impacto/export/route.ts', import.meta.url), 'utf8');
  for (const s of ['impactCenterEnabled()', 'consumeRateLimit(', 'loadImpactCenter(', 'data.view.suppressed', 'supportSession()']) assert.ok(route.includes(s), s);
});
test('F2: team grouping allows several teams per person and still suppresses small teams', async () => {
  const people7 = people.map((p, i) => ({...p, groups: i < 5 ? ['Ventas', 'Soporte'] : ['Soporte']}));
  const v = impactCenter({people: people7, evidence, fromMonth: '2026-10', toMonth: '2026-10', now: NOW});
  assert.deepEqual(v.groups.map(g => [g.group, g.size]), [['Soporte', 7], ['Ventas', 5]]);
  const v2 = impactCenter({people: people.map((p, i) => ({...p, groups: i === 0 ? ['Solo'] : []})), evidence, fromMonth: '2026-10', toMonth: '2026-10', now: NOW});
  assert.equal(v2.groups.find(g => g.group === 'Solo').size, null);
});
test('F2: scenario export is labelled as projection, aggregates only, formula-safe', async () => {
  const {scenarioCsv} = await import('../lib/evolution/impact-center.ts');
  const s = simulateTalent(view, [{key: 'communication', people: 3}], '=A');
  const csv = scenarioCsv(view, [s], k => k, {competency: 'C', baseline: 'B', projected: 'P', expected: 'E', note: 'Proyección hipotética'});
  assert.match(csv.split('\n')[0], /Proyección hipotética/);
  assert.match(csv, /"communication","7","2","5"/);
  assert.match(csv, /"'=A · P"/);
  for (const p of people) assert.ok(!csv.includes(p.user_id));
});
