import test from 'node:test';
import assert from 'node:assert/strict';
import {evidenceState, individualAnalytics, teamAnalytics, organizationAnalytics, suppressRow, monthlyReportRows, toCsv, simulationRiskRecovery, MIN_CELL, KEYS} from '../lib/detroid/prisma-analytics.ts';
import {canonicalCompetencyView} from '../lib/detroid/competency-view.ts';

const ORG = '00000000-0000-4000-8000-0000000000aa';
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NOW = new Date('2026-10-30T12:00:00Z');
const day = (d) => new Date(NOW.getTime() - d * 86400000).toISOString();
let seq = 0;
/** Canonical evidence rows (same shape as learning_evidence_history). */
const ev = (user, key, score, {kind = 'deliverable', review = 'manager', assistance = 'independent', ago = 10, activity = 'act-' + key} = {}) => ({
  id: `e${++seq}`, user_id: user, organization_id: ORG, activity_key: activity, independent_key: `${activity}-${seq}`, kind,
  competency_scores: {[key]: score}, assistance, review_source: review, observed_at: day(ago), critical_errors: [], feedback: 'Argumento claro.'});
/** 3 reviewed independent cases at 3 → validated level 3 for `key`. */
const validated = (user, key, ago = 10) => [ev(user, key, 3, {ago}), ev(user, key, 3, {ago: ago + 1}), ev(user, key, 3, {ago: ago + 2})];
const observed = (user, key) => [ev(user, key, 2, {review: 'auto', ago: 5}), ev(user, key, 2, {review: 'auto', ago: 6}), ev(user, key, 2, {review: 'auto', ago: 7})];
const pending = (user, key) => [ev(user, key, 3, {review: 'self', activity: 'detroid-cs-am-renewal-adoption'})];
const profile = {position_key: 'customer_success', version: 1, weights: Object.fromEntries(KEYS.map(k => [k, 'medium'])), expected: Object.fromEntries(KEYS.map(k => [k, 3]))};
const catalog = [
  {contentKey: 'ex-communication', title: 'Ejercicio de comunicación', kind: 'exercise', competencies: ['communication']},
  {contentKey: 'dl-communication', title: 'Entregable de comunicación', kind: 'deliverable', competencies: ['communication']},
  {contentKey: 'dl-planning', title: 'Plan de cuenta', kind: 'deliverable', competencies: ['planning']},
  {contentKey: 'pj-data', title: 'Proyecto de métricas', kind: 'project', competencies: ['data']},
];
const member = (n, evidence, extra = {}) => ({userId: uid(n), displayName: `Persona ${String(n).padStart(2, '0')}`, teamIds: [], evidence, profile, plans: [], ...extra});

test('evidence states: four distinct states from the canonical view', () => {
  const u = uid(1);
  const e = [...validated(u, 'planning'), ...observed(u, 'data'), ...pending(u, 'communication')];
  const view = canonicalCompetencyView(e, {userId: u, organizationId: ORG}, profile, NOW);
  const s = Object.fromEntries(view.competencies.map(c => [c.key, evidenceState(c)]));
  assert.equal(s.planning, 'validated'); assert.equal(s.data, 'observed'); assert.equal(s.communication, 'pending_review'); assert.equal(s.technical, 'no_evidence');
});

test('individual: evolution, comparison, map, strengths, opportunities, recommendations, plan', () => {
  const u = uid(1);
  const e = [...validated(u, 'planning', 10), ...validated(u, 'collaboration', 70), ...observed(u, 'data'), ...pending(u, 'communication')];
  const plans = [{id: 'p1', userId: u, dueAt: day(-30), state: 'accepted', goals: [{key: 'planning', target: 3, baseline: 1}, {key: 'data', target: 3, baseline: 0}]}];
  const r = individualAnalytics({userId: u, organizationId: ORG, evidence: e, profile, plans, catalog, narrative: {chapters: [{chapter: 1, title: 'Cuenta en riesgo', completed: true, unlocked: true}, {chapter: 2, title: 'Siguiente', completed: false, unlocked: true}]}, attempts: [], now: NOW});
  assert.equal(r.visibility, 'owner_private');
  assert.deepEqual(r.stateCounts, {validated: 2, observed: 1, pending_review: 1, no_evidence: 6});
  assert.equal(r.monthly.length, 6); assert.equal(r.monthly.at(-1).verified, 2);
  assert.ok(r.monthly.at(-3).verified < r.monthly.at(-1).verified, 'growth visible over months');
  assert.equal(r.comparison.previousMonth.to, '2026-10'); assert.ok(r.comparison.threeMonths.verifiedDelta >= 1);
  assert.deepEqual(r.strengths.map(s => s.key).sort(), ['collaboration', 'planning']);
  assert.ok(r.strengths[0].sourceRefs.length > 0 && /revisada/.test(r.strengths[0].why));
  const comm = r.opportunities.find(o => o.key === 'communication');
  assert.equal(comm.state, 'pending_review');
  assert.equal(r.opportunities.find(o => o.key === 'technical').why, 'Aún no hay evidencia; no indica bajo desempeño.');
  assert.ok(r.recommendations.every(x => x.action === 'request_review' || x.activity));
  assert.deepEqual(r.plan[0].goals.map(g => g.status), ['met', 'in_progress']);
  assert.equal(r.narrative.completed, 1); assert.equal(r.narrative.total, 2);
  assert.equal(r.argumentation.status, 'pending_review');
  assert.equal(r.guarantees.employmentDecisions, false); assert.equal(r.guarantees.simulationIsNotJobPerformance, true);
  assert.throws(() => individualAnalytics({userId: u, organizationId: ORG, evidence: e, profile, plans: [{...plans[0], userId: uid(2)}], catalog, narrative: null, attempts: [], now: NOW}), /INVALID_ANALYTICS_SCOPE/);
});

test('individual: reviewed rubric quality appears only with human-reviewed Prisma evidence', () => {
  const u = uid(1);
  const r = individualAnalytics({userId: u, organizationId: ORG, evidence: [ev(u, 'diagnosis', 3, {activity: 'detroid-cs-am-renewal-adoption', review: 'manager'})], profile, plans: [], catalog, narrative: null, attempts: [], now: NOW});
  assert.equal(r.argumentation.status, 'reviewed'); assert.equal(r.argumentation.items[0].feedback, 'Argumento claro.');
  const none = individualAnalytics({userId: u, organizationId: ORG, evidence: [], profile, plans: [], catalog, narrative: null, attempts: [], now: NOW});
  assert.equal(none.argumentation.status, 'no_rubric'); assert.equal(none.stateCounts.no_evidence, 10);
});

test('simulation risk & recovery is descriptive and labelled as simulation', () => {
  const attempts = [{id: 'a1', scenarioId: 'account-in-risk', title: 'Cuenta en riesgo', finished: true, events: [
    {sequence: 1, node: 'request', choice: 'promise', before: {trust: 50, risk: 20}, after: {trust: 60, risk: 20}},
    {sequence: 2, node: 'review', choice: 'x', before: {trust: 60, risk: 20}, after: {trust: 45, risk: 40}},
    {sequence: 3, node: 'recover', choice: 'recover', before: {trust: 45, risk: 40}, after: {trust: 62, risk: 25}}]}];
  const r = simulationRiskRecovery(attempts);
  assert.equal(r.basis, 'simulation'); assert.equal(r.riskReducing, 1); assert.equal(r.riskIncreasing, 1);
  assert.equal(r.setbacks, 1); assert.equal(r.recovered, 1); assert.equal(r.recoveryRate, 1); assert.match(r.note, /No es evidencia de competencia/);
});

test('suppression: primary + complementary in a row', () => {
  assert.deepEqual(suppressRow([10, 3, 7, 0]).map(c => c.value), [10, null, null, 0]);
  assert.deepEqual(suppressRow([10, 3, 2, 0]).map(c => c.value), [10, null, null, 0]);
  assert.deepEqual(suppressRow([12, 0, 0, 0]).map(c => c.value), [12, 0, 0, 0]);
  assert.deepEqual(suppressRow([12, 4, 0, 0]).map(c => c.value), [null, null, 0, 0]);
});

function team(n, from = 10) {
  return Array.from({length: n}, (_, i) => {
    const u = uid(from + i);
    const e = [...validated(u, 'planning'), ...(i % 2 ? observed(u, 'data') : []), ...(i === 0 ? pending(u, 'communication') : []), ...(i < 3 ? validated(u, 'collaboration', 75).map(x => ({...x})) : [])];
    return member(from + i, e);
  });
}

test('team leader: aggregates, growth with evidence, coaching reasons, proposals, no simulation data', () => {
  const members = team(6);
  members[1].plans = [{id: 'pl', userId: members[1].userId, dueAt: day(5), state: 'accepted', goals: [{key: 'data', target: 3, baseline: 1}]}];
  members[5].evidence = []; // no recent practice
  const r = teamAnalytics({organizationId: ORG, viewerId: uid(1), members, catalog, now: NOW});
  assert.equal(r.aggregatesReleased, true); assert.equal(r.population, 6);
  const planning = r.heatmap.find(h => h.key === 'planning');
  // Row [5,0,0,1] with a known total of 6: the 1 is suppressed and so is the 5 (else 6-5 reveals it).
  assert.equal(planning.states.no_evidence.value, null); assert.equal(planning.states.validated.value, null); assert.equal(planning.states.observed.value, 0);
  const collab = r.heatmap.find(h => h.key === 'collaboration');
  assert.equal(collab.states.validated.value, null); assert.equal(collab.states.no_evidence.value, null);
  assert.ok(r.growth.length > 0 && r.growth.every(g => g.evidenceIds.length > 0));
  assert.deepEqual(r.growth.map(g => g.displayName), [...r.growth.map(g => g.displayName)].sort((a, b) => a.localeCompare(b)), 'alphabetical, never ranked');
  const codes = Object.fromEntries(r.coaching.map(c => [c.displayName, c.reasons.map(x => x.code)]));
  assert.ok(codes['Persona 10'].includes('review_pending')); assert.ok(codes['Persona 11'].includes('plan_overdue')); assert.ok(codes['Persona 15'].includes('no_recent_practice'));
  assert.ok(r.trainingProposals.length > 0); assert.equal(r.teamworkCritical.length, 4);
  assert.equal(r.trend.length, 6); assert.ok(r.periodComparison);
  const text = JSON.stringify(r);
  for (const leak of ['"events"', '"choice"', 'feedback', 'Argumento claro', 'competency_scores']) assert.ok(!text.includes(leak), leak);
  assert.throws(() => teamAnalytics({organizationId: ORG, viewerId: members[0].userId, members, catalog, now: NOW}), /VIEWER_IN_OWN_TEAM/);
  const foreign = team(5); foreign[0].evidence[0] = {...foreign[0].evidence[0], organization_id: uid(999)};
  assert.throws(() => teamAnalytics({organizationId: ORG, viewerId: uid(1), members: foreign, catalog, now: NOW}), /INVALID_ANALYTICS_SCOPE/);
});

test('team leader: small teams release no aggregates, only authorized people rows', () => {
  const r = teamAnalytics({organizationId: ORG, viewerId: uid(1), members: team(3), catalog, now: NOW});
  assert.equal(r.aggregatesReleased, false);
  assert.ok(r.heatmap.every(h => Object.values(h.states).every(c => c.value === null)));
  assert.ok(r.trend.every(t => t.peopleWithVerified === null)); assert.deepEqual(r.trainingProposals, []); assert.equal(r.progress.goals, null);
  assert.equal(r.people.length, 3);
});

test('admin: units, small-unit + complementary suppression, cohorts, priorities, investment, no individuals', () => {
  const a = team(8, 10).map(m => ({...m, teamIds: ['t-a']}));
  const b = team(6, 30).map(m => ({...m, teamIds: ['t-b']}));
  const c = team(2, 50).map(m => ({...m, teamIds: ['t-c']}));
  const teams = [{id: 't-a', name: 'Ventas'}, {id: 't-b', name: 'Soporte'}, {id: 't-c', name: 'Legal'}];
  const r = organizationAnalytics({organizationId: ORG, members: [...a, ...b, ...c], teams, catalog, cohorts: ['t-a', 't-b'], now: NOW});
  assert.equal(r.population, 16);
  const byId = Object.fromEntries(r.units.map(u => [u.id, u]));
  assert.equal(byId['t-c'].suppressed, true); assert.equal(byId['t-c'].population, null);
  assert.equal(byId['t-b'].suppressed, true, 'complementary: smallest released unit also hidden');
  assert.equal(byId['t-a'].suppressed, false); assert.equal(byId['t-a'].population, 8);
  assert.equal(r.cohortComparison.status, 'suppressed');
  const r2 = organizationAnalytics({organizationId: ORG, members: [...a, ...b], teams, catalog, cohorts: ['t-a', 't-b'], now: NOW});
  assert.equal(r2.cohortComparison.status, 'released'); assert.equal(r2.cohortComparison.rows.find(x => x.key === 'planning').a, 100);
  assert.ok(r2.priorities.length > 0 && r2.priorities.every(p => p.reason));
  assert.equal(r2.investment.length, 4);
  assert.equal(r2.simulationSource.status, 'not_aggregated');
  const text = JSON.stringify(r);
  assert.ok(!/Persona \d/.test(text), 'no names');
  for (const leak of [uid(10), 'displayName', 'evidenceIds', 'feedback']) assert.ok(!text.includes(leak), leak);
});

test('monthly report: aggregates only, suppressed units marked, CSV safe against formula injection', () => {
  const a = team(6, 10).map(m => ({...m, teamIds: ['t-a']}));
  const teams = [{id: 't-a', name: '=HYPERLINK("http://x")'}];
  const org = organizationAnalytics({organizationId: ORG, members: a, teams, catalog, now: NOW});
  const rows = monthlyReportRows(org, '2026-10');
  assert.ok(rows.some(r => r[0] === 'tendencia'));
  const csv = toCsv(rows);
  assert.ok(csv.startsWith('﻿seccion,unidad'));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")"`), 'formula neutralized');
  assert.ok(!/Persona \d/.test(csv));
  assert.throws(() => monthlyReportRows(org, '2026-13'), /INVALID_REPORT_MONTH/);
});

test('MIN_CELL is the existing cohort convention (5)', () => assert.equal(MIN_CELL, 5));

/* ------------------------------ UI render (SSR) ------------------------------ */
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const req = createRequire(import.meta.url);
async function loadTsx(file) {
  const ts = (await import('typescript')).default;
  const cache = new Map();
  const load = abs => {
    if (cache.has(abs)) return cache.get(abs).exports;
    const mod = {exports: {}}; cache.set(abs, mod);
    const code = ts.transpileModule(fs.readFileSync(abs, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022}}).outputText;
    new Function('require', 'module', 'exports', code)(n => {
      if (n.endsWith('.css')) return new Proxy({}, {get: (_, k) => String(k)});
      if (n.startsWith('.')) { const r = path.resolve(path.dirname(abs), n); for (const c of [r, r + '.ts', r + '.tsx']) if (fs.existsSync(c) && fs.statSync(c).isFile()) return load(c); }
      return req(n);
    }, mod, mod.exports);
    return mod.exports;
  };
  return load(path.resolve(file));
}
const render = async (file, props) => {
  const React = req('react'), {renderToStaticMarkup} = req('react-dom/server');
  return renderToStaticMarkup(React.createElement((await loadTsx(file)).default, props));
};

test('UI: individual dashboard renders all sections with simulation disclaimer', async () => {
  const u = uid(1);
  const data = individualAnalytics({userId: u, organizationId: ORG, evidence: [...validated(u, 'planning'), ...pending(u, 'communication')], profile,
    plans: [{id: 'p', userId: u, dueAt: day(-10), state: 'accepted', goals: [{key: 'planning', target: 3, baseline: 1}]}], catalog,
    narrative: {chapters: [{chapter: 1, title: 'Cuenta en riesgo', completed: true, unlocked: true}]},
    attempts: [{id: 'a', scenarioId: 's', title: 'Cuenta', finished: true, events: [{sequence: 1, node: 'n', choice: 'c', before: {risk: 20}, after: {risk: 10}}]}], now: NOW});
  const html = await render('app/components/prisma-analytics/individual-dashboard.tsx', {data});
  for (const t of ['Evolución mensual', 'Mapa de competencias', 'Fortalezas documentadas', 'Oportunidades de mejora', 'Recomendaciones de aprendizaje', 'Plan de desarrollo',
    'Historial de decisiones', 'No son desempeño laboral', 'Pendiente de revisión', 'Validada', 'Capítulo 1', '<svg', 'Ver datos de la gráfica']) assert.ok(html.includes(t), t);
});
test('UI: team dashboard renders heatmap, growth, coaching and hides Prisma decisions', async () => {
  const data = teamAnalytics({organizationId: ORG, viewerId: uid(1), members: team(6), catalog, now: NOW});
  const html = await render('app/components/prisma-analytics/team-dashboard.tsx', {data});
  for (const t of ['Mapa de calor del equipo', 'Crecimiento destacable', 'no es un ranking', 'Oportunidades de acompañamiento', 'Propuestas de capacitación', 'Objetivos del equipo', 'Personas bajo tu responsabilidad', 'Suprimido: grupo pequeño']) assert.ok(html.includes(t), t);
  const small = await render('app/components/prisma-analytics/team-dashboard.tsx', {data: teamAnalytics({organizationId: ORG, viewerId: uid(1), members: team(2), catalog, now: NOW})});
  assert.match(small, /menos de 5 personas/);
});
test('UI: organization dashboard renders units heatmap, suppression and export link', async () => {
  const members = [...team(6, 10).map(m => ({...m, teamIds: ['t-a']})), ...team(6, 30).map(m => ({...m, teamIds: ['t-b']})), ...team(2, 50).map(m => ({...m, teamIds: ['t-c']}))];
  const data = organizationAnalytics({organizationId: ORG, members, teams: [{id: 't-a', name: 'Ventas'}, {id: 't-b', name: 'Soporte'}, {id: 't-c', name: 'Legal'}], catalog, now: NOW});
  const html = await render('app/components/prisma-analytics/organization-dashboard.tsx', {data, exportHref: '/x.csv'});
  for (const t of ['Mapa de calor empresarial', 'Grupo pequeño: suprimido', 'Prioridades formativas', 'Indicadores de inversión', 'Comparación de cohortes', 'Descargar reporte del mes', 'no se agregan aquí']) assert.ok(html.includes(t), t);
  assert.ok(!/Persona \d/.test(html), 'no individual names in executive view');
});
test('params: strict allow-list', async () => {
  const {analyticsParams} = await loadTsx('app/analytics/prisma/params.ts');
  assert.deepEqual(analyticsParams({empresa: ORG}, ['empresa']), {org: ORG, cohorts: null, month: null});
  assert.equal(analyticsParams({empresa: ORG, otro: 'x'}, ['empresa']), null);
  assert.equal(analyticsParams({empresa: [ORG, ORG]}, ['empresa']), null);
  assert.equal(analyticsParams({empresa: 'nope'}, ['empresa']), null);
  assert.equal(analyticsParams({empresa: ORG, a: uid(1)}, ['empresa', 'a', 'b']), null);
  assert.equal(analyticsParams({empresa: ORG, a: uid(1), b: uid(1)}, ['empresa', 'a', 'b']), null);
  assert.equal(analyticsParams({empresa: ORG, mes: '2026-13'}, ['empresa', 'mes']), null);
});
