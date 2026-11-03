import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenario, learnerView} from '../lib/detroid/engine.ts';
import {compileChapter, EMPTY_WORLD} from '../lib/prisma-evolution/narrative/compiler.ts';
import {createSeasonService, memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {positionArc} from '../lib/prisma-evolution/position-trees.ts';
import {F2_POSITIONS, F2_BOOKS, f2Chapters, f2Trajectory, f2CausalMap, f2Manifest, f2Progress, f2RubricSummary, F2_EXISTING_STAGE_MAP, monthOf} from '../lib/prisma-evolution/position-content/commercial-leadership/index.ts';

const allFlags = p => f2CausalMap(p).map(x => x.flag).concat(p + '_debt_1');

test('coverage: 5 positions × 30 draft chapters = 150, orders 7–36, months 3–12, 3 per month', () => {
  assert.deepEqual([...F2_POSITIONS], ['account_manager', 'key_account_manager', 'sdr_bdr', 'account_executive', 'manager_team_lead']);
  let total = 0;
  for (const p of F2_POSITIONS) {
    const ch = f2Chapters(p);
    total += ch.length;
    assert.equal(ch.length, 30, p);
    assert.deepEqual(ch.map(c => c.order), Array.from({length: 30}, (_, i) => i + 7));
    assert.ok(ch.every(c => c.status === 'draft'), 'never auto-publish');
    const perMonth = {};
    for (const c of ch) perMonth[monthOf(c.order)] = (perMonth[monthOf(c.order)] ?? 0) + 1;
    assert.deepEqual(Object.keys(perMonth).map(Number), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    assert.ok(Object.values(perMonth).every(n => n === 3));
    const traj = f2Trajectory(p);
    assert.equal(traj.length, 36);
    assert.equal(new Set(traj.map(c => c.key)).size, 36);
    for (const c of ch) for (const world of [EMPTY_WORLD, {...EMPTY_WORLD, flags: allFlags(p), hooks: []}]) {
      const compiled = compileChapter(c, {role: 'employee', experience: 'practiced', world});
      validateScenario(compiled.scenario);
      const brief = compiled.scenario.nodes.find(n => n.id === 'brief');
      assert.ok(brief.choices.length >= 3, 'substantive decision: ' + c.key);
    }
  }
  assert.equal(total, 150);
  assert.equal(F2_EXISTING_STAGE_MAP.length, 6);
  assert.ok(f2Manifest().every(m => m.status === 'draft' && m.chapters === 30));
});

test('exclusive content per position: titles, flags and cast never shared', () => {
  const titles = new Set(), flagOwners = new Map();
  for (const p of F2_POSITIONS) {
    for (const c of f2Chapters(p)) {
      const t = c.title['es-MX'] + '|' + c.nodes[0].title['es-MX'];
      assert.ok(!titles.has(t), 'duplicate scenario ' + t); titles.add(t);
    }
    for (const {flag} of f2CausalMap(p)) { assert.ok(!flagOwners.has(flag), flag); flagOwners.set(flag, p); }
    const ownSituations = JSON.stringify(F2_BOOKS[p].chapters.map(c => c.s));
    for (const other of F2_POSITIONS.filter(x => x !== p)) {
      for (const person of Object.values(F2_BOOKS[other].cast)) {
        const name = person.split(' · ')[0];
        if (Object.values(F2_BOOKS[p].cast).some(x => x.startsWith(name))) continue; // shared corporate function (legal/finance)
        assert.ok(!ownSituations.includes(name), p + ' leaks ' + name);
      }
    }
  }
  assert.equal(titles.size, 150);
});

test('dependencies: every echo has an earlier cause, every early cause has a future echo with a matching hook month', () => {
  for (const p of F2_POSITIONS) {
    for (const row of f2CausalMap(p)) {
      if (row.flag === p + '_debt_1') { assert.deepEqual(row.echoedAt.slice(0, 1), [7]); continue; }
      assert.ok(row.plantedAt.length, 'echo without cause: ' + row.flag);
      assert.ok(Math.min(...row.plantedAt) < Math.min(...row.echoedAt), 'cause precedes effect: ' + row.flag);
      for (const at of row.plantedAt) if (at <= 33) assert.ok(row.echoedAt.some(e => e > at), 'dangling ' + row.flag + '@' + at);
    }
    for (const c of f2Chapters(p)) for (const choice of c.nodes[0].choices) for (const h of choice.carry?.hooks ?? []) {
      const flag = h.id.replace(/__hook$/, '');
      const at = f2CausalMap(p).find(x => x.flag === flag).echoedAt.find(e => e > c.order);
      assert.equal(h.month, monthOf(at));
    }
  }
});

/** policy(order, nodeId, choices) -> choice id | undefined (first choice). */
async function play(position, policy = () => undefined) {
  const arc = f2Trajectory(position).map(ch => ({...ch, status: 'approved'})); // simulated publish, test only
  const repo = memoryRepository(), service = createSeasonService(arc, repo);
  let view = await service.start({attemptId: 'syn', actorId: 'owner', role: 'employee', experience: 'practiced'});
  const seen = [];
  let seq = 0;
  while (!view.finishedArc && seq < 400) {
    const order = view.chapter.order, ids = view.node.choices.map(c => c.id);
    seen.push({order, node: view.node.node});
    const pick = policy(order, view.node.node, ids);
    const choice = ids.includes(pick) ? pick : ids[0];
    view = await service.decide('syn', 'owner', view.revision, {requestId: 'c' + seq++, node: view.node.node, choice, reason: 'Justifico la decisión con el historial acumulado.', confidence: 55, assistance: 'independent'});
  }
  assert.ok(view.finishedArc, position + ' finishes all 36 chapters');
  const attempt = await repo.load('syn');
  return {arc, attempt, seen, played: replaySeason(arc, attempt)};
}
/** First brief option at `order` that does not plant `flag` (an alternative, not a "correct" answer). */
const avoiding = (position, flag) => (o, n) => {
  if (n !== 'brief' || o < 7) return undefined;
  return F2_BOOKS[position].chapters[o - 7].o.find(x => !(x.plant ?? []).includes(flag))?.id;
};
const echoesAt = (seen) => seen.filter(s => s.node.startsWith('echo-')).map(s => s.order);

test('valid paths: every position finishes under first/last/alternating strategies', async () => {
  for (const p of F2_POSITIONS) {
    for (const policy of [() => undefined, (o, n, ids) => ids.at(-1), (o, n, ids) => ids[(o + n.length) % ids.length]]) {
      const {played} = await play(p, policy);
      const pr = f2Progress(p, played);
      assert.equal(pr.chaptersCompleted, 36);
      assert.equal(pr.f2ChaptersCompleted, 30);
    }
  }
});

test('long-term effects: Account Manager month-1 discount propagates to months 3,4,6,8,9,11,12; alternative route avoids them', async () => {
  const aggressive = (o, n) => (o === 1 && n === 'brief' ? 'accelerate' : o === 7 && n === 'brief' ? 'match' : n.startsWith('echo') ? 'contain' : undefined);
  const avoid = avoiding('account_manager', 'f2am_discount_chain');
  const careful = (o, n) => (o === 7 && n === 'brief' ? 'value' : n.startsWith('echo') ? 'contain' : avoid(o, n));
  const a = await play('account_manager', aggressive), c = await play('account_manager', careful);
  const chainOrders = f2CausalMap('account_manager').find(x => x.flag === 'f2am_discount_chain').echoedAt;
  assert.deepEqual(chainOrders, [10, 16, 22, 27, 32, 34]);
  for (const ord of [7, ...chainOrders]) assert.ok(echoesAt(a.seen).includes(ord), 'aggressive echo at ' + ord);
  // Careful route: no discount-chain consequence nodes, but the value-case proof appears in month 5.
  const cWorld = c.played.map(x => x.worldBefore.flags);
  assert.ok(cWorld.every(f => !f.includes('f2am_discount_chain')));
  assert.ok(echoesAt(c.seen).includes(13));
  assert.ok(!echoesAt(a.seen).includes(13));
  // Margin starts lower in month 6 only when the chain exists.
  const m6 = r => r.played.find(x => x.chapter.order === 16).compiled.scenario.initial.margin;
  assert.ok(m6(a) < m6(c));
});

test('recoveries: repairing the first echo clears the consequence for the rest of the year', async () => {
  for (const p of F2_POSITIONS) {
    const rep = await play(p, (o, n) => (o === 1 && n === 'brief' ? 'accelerate' : n.startsWith('echo') ? 'repair' : undefined));
    const pr = f2Progress(p, rep.played);
    assert.ok(pr.consequencesRecovered >= 1, p);
    assert.equal(pr.consequencesContained, 0);
    const ch7 = rep.played.find(x => x.chapter.order === 7);
    assert.ok(ch7.worldBefore.flags.includes(p + '_debt_1'), 'stage-1 shortcut reaches month 3: ' + p);
    assert.ok(!ch7.worldAfter.flags.includes(p + '_debt_1'));
  }
  const am = await play('account_manager', (o, n) => (o === 7 && n === 'brief' ? 'match' : o === 10 && n.startsWith('echo') ? 'repair' : n.startsWith('echo') ? 'contain' : o > 10 ? avoiding('account_manager', 'f2am_discount_chain')(o, n) : undefined));
  assert.ok(echoesAt(am.seen).includes(10));
  for (const ord of [16, 22, 27, 34]) assert.ok(!am.played.find(x => x.chapter.order === ord).worldBefore.flags.includes('f2am_discount_chain'));
  const hooks = am.played.at(-1).worldAfter.hooks.map(h => h.id);
  assert.ok(!hooks.includes('f2am_discount_chain__hook'));
});

test('determinism: same commands replay to identical state and world', async () => {
  for (const p of F2_POSITIONS) {
    const r = await play(p, (o, n, ids) => ids[o % ids.length]);
    const again = replaySeason(r.arc, structuredClone(r.attempt));
    assert.deepEqual(again.map(x => [x.state.metrics, x.worldAfter]), r.played.map(x => [x.state.metrics, x.worldAfter]));
    for (const c of f2Chapters(p)) assert.equal(compileChapter(c, {role: 'admin', experience: 'senior', world: EMPTY_WORLD}).variant, compileChapter(c, {role: 'admin', experience: 'senior', world: EMPTY_WORLD}).variant);
  }
});

test('engine compatibility: PR #432 stages untouched and reused as orders 1–6', () => {
  for (const p of F2_POSITIONS) {
    const base = positionArc(p), traj = f2Trajectory(p);
    assert.deepEqual(traj.slice(0, 6).map(c => c.key), base.map(c => c.key));
    assert.ok(traj.every(c => c.seasonId === 'position-' + p));
    assert.ok(traj.every((c, i) => c.order === i + 1));
  }
});

test('no spoilers: consequence nodes and causal metadata never reach a learner who did not cause them', () => {
  for (const p of F2_POSITIONS) for (const c of f2Chapters(p)) {
    const compiled = compileChapter(c, {role: 'employee', experience: 'new', world: EMPTY_WORLD});
    assert.ok(!compiled.scenario.nodes.some(n => n.id.startsWith('echo-')), c.key);
    const json = JSON.stringify(learnerView(compiled.scenario, []));
    for (const forbidden of ['"flags"', '"hooks"', '"carry"', 'nextWhen', '_debt_', '__hook', 'Consecuencia:', 'lesson']) assert.ok(!json.includes(forbidden), c.key + ' ' + forbidden);
    assert.ok(!/f2(am|kam|sdr|ae|mtl)_/.test(json), c.key + ' leaks flag ids');
  }
});

test('measurement separates completion, complexity, consequences and rubric; never HR output', async () => {
  const r = await play('manager_team_lead', (o, n) => (o === 7 && n === 'brief' ? 'overtime' : n.startsWith('echo') ? (o > 20 ? 'repair' : 'contain') : undefined));
  const pr = f2Progress('manager_team_lead', r.played);
  assert.ok(pr.consequencesCreated >= 1 && pr.consequencesFaced >= 2 && pr.consequencesRecovered >= 1 && pr.consequencesContained >= 1);
  assert.ok(pr.complexityExperienced > 30);
  assert.equal(pr.academicRubric, null);
  assert.equal(pr.notJobPerformance && pr.notHiringAdvice && pr.notPromotionAdvice, true);
  const json = JSON.stringify(pr);
  for (const w of ['hire', 'promot', 'rank', 'score']) assert.ok(!json.toLowerCase().includes(w + '"'), w);
  const scores = {analisis_de_contexto: 3, calidad_de_justificacion: 2, consideracion_de_stakeholders: 4, gestion_de_consecuencias: 3, etica_y_transparencia: 4};
  assert.throws(() => f2RubricSummary([{reviewerId: 'a', independent: true, scores}]), /RUBRIC_NEEDS_INDEPENDENT_REVIEWERS/);
  const s = f2RubricSummary([{reviewerId: 'a', independent: true, scores}, {reviewerId: 'b', independent: true, scores: {...scores, calidad_de_justificacion: 4}}]);
  assert.equal(s.criteria.calidad_de_justificacion, 3);
  assert.equal(s.noOverallScore, true);
  assert.throws(() => f2Progress('manager_team_lead', r.played.slice(1)), /INVALID_F2_HISTORY/);
});

test('session-role variants: team_leader and admin each get one extra lever; employees never see it', () => {
  for (const p of F2_POSITIONS) for (const c of f2Chapters(p)) {
    const ids = role => compileChapter(c, {role, experience: 'practiced', world: EMPTY_WORLD}).scenario.nodes.find(n => n.id === 'brief').choices.map(x => x.id);
    const base = ids('employee');
    assert.deepEqual(ids('team_leader'), [...base, F2_BOOKS[p].roleOptions.team_leader.id]);
    assert.deepEqual(ids('admin'), [...base, F2_BOOKS[p].roleOptions.admin.id]);
  }
  const lasts = F2_POSITIONS.map(p => JSON.stringify(F2_BOOKS[p].chapters.slice(-3).map(c => [c.fo, c.o.map(x => x.label)])));
  assert.equal(new Set(lasts).size, 5, 'closing chapters differ per position');
});

test('experience variants and per-chapter follow-ups: every chapter has its own closing decision', () => {
  for (const p of F2_POSITIONS) {
    const b = F2_BOOKS[p];
    assert.equal(b.chapterFollowups.length, 27, p);
    const labels = new Set();
    for (const c of f2Chapters(p)) {
      const ids = experience => compileChapter(c, {role: 'employee', experience, world: EMPTY_WORLD}).scenario.nodes.find(n => n.id === 'brief').choices.map(x => x.id);
      assert.deepEqual(ids('new'), [...ids('practiced'), b.experienceOptions.new.id]);
      assert.deepEqual(ids('senior'), [...ids('practiced'), b.experienceOptions.senior.id]);
      const fu = c.nodes.find(n => n.id === 'followup').choices.map(x => x.label['es-MX']).join('|');
      assert.ok(!labels.has(fu), p + ' repeated follow-up at ' + c.order); labels.add(fu);
    }
  }
});

test('editorial QA: fictional brands only, no protected attributes or dismissal threats, readable lengths', () => {
  const realBrands = /\b(Walmart|Amazon|Google|Microsoft|Oracle|SAP|Salesforce|HubSpot|Coca[- ]Cola|Bimbo|Cemex|Telmex|Stripe)\b/i;
  const protectedAttr = /\b(embaraz\w*|religi\w*|raza|étnic\w*|discapacit\w*|orientación sexual|edad de|viej[oa]s?|señorita|histéric\w*)\b/i;
  const threats = /\b(despedir\w*|despido\w*|correr al|amenazar con despedir)\b/i;
  for (const p of F2_POSITIONS) for (const c of f2Chapters(p)) {
    const texts = [c.title['es-MX'], ...c.nodes.flatMap(n => [n.title['es-MX'], ...n.choices.map(x => x.label['es-MX'])])];
    for (const t of texts) {
      assert.ok(t.trim().length >= 18, c.key + ' too short: ' + t);
      assert.ok(t.length <= 220, c.key + ' too long: ' + t);
      for (const [name, re] of [['brand', realBrands], ['protected', protectedAttr], ['threat', threats]]) assert.ok(!re.test(t), c.key + ' ' + name + ': ' + t);
    }
  }
});
