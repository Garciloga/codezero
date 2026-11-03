// Shared driver for F3 tests (not a test file itself).
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {f3Arc} from '../lib/prisma-evolution/position-content/technology-projects/index.ts';

export const POLICIES = {
  careful: ['rigor','repair','reinvest','validate','discriminate','borrow','triage','conservative','sustain','verify','verify-scope','revisit','rectify','capacity','prioritize'],
  fast: ['expedite','accelerate','defer','reserve','bound','hypothesis-a','split','bold','balanced','trade','silence','limit-work','unowned'],
  partial: ['negotiate','contain','reserve','trace','validate','hypothesis-b','triage','balanced','coordinate','sustain','partial','monitor','capacity'],
};
/** Publishing is simulated ONLY in tests: authored status stays draft. */
export const approved = arc => arc.map(ch => ({...ch, status: 'approved'}));

export async function simulate(position, policy, {override = () => null, role = 'employee', experience = 'practiced', reason} = {}) {
  const arc = approved(f3Arc(position));
  const repo = memoryRepository(), service = createSeasonService(arc, repo);
  let view = await service.start({attemptId: 'syn-' + position, actorId: 'owner', role, experience});
  let seq = 0;
  while (!view.finishedArc) {
    if (seq > 400) throw new Error('RUNAWAY');
    const ids = view.node.choices.map(c => c.id);
    if (!ids.length) throw new Error('DEAD_END:' + view.chapter.key + ':' + view.node.node);
    const pick = override(view, ids) ?? POLICIES[policy].find(id => ids.includes(id)) ?? ids[0];
    view = await service.decide('syn-' + position, 'owner', view.revision, {requestId: 'c' + seq++, node: view.node.node, choice: pick,
      reason: reason ?? 'Contrasté la evidencia disponible con los compromisos previos del caso antes de decidir.', confidence: 55 + (seq % 30), assistance: seq % 4 ? 'independent' : 'guided'});
  }
  const attempt = await repo.load('syn-' + position);
  return {arc, attempt, played: replaySeason(arc, attempt), service, decisions: seq};
}
export const visited = (played, order, node, choice) => played[order - 1].state.events.some(e => e.node === node && (!choice || e.choice === choice));
