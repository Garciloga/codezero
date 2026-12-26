// Shared helpers for Frente 1 tests (not a test file itself).
import {createSeasonService, memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {f1SeasonArc} from '../lib/prisma-evolution/position-content/client-operations/index.ts';

/** Deterministic PRNG (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const POLICIES = {
  first: () => (view) => view.node.choices[0],
  last: () => (view) => view.node.choices.at(-1),
  // Takes the shortcut whenever the opening offers a plant-type option, then always repairs legacy.
  shortcut: () => (view) => view.node.choices.find(c => view.node.node === 'legacy' ? c.id === 'contain' : /promise|speed|rollout|accept|send|pay-now|book|date-first|discount-early|commit-int|force|bigbang|go-ai|quick|throw|overtime|copy|all|renew|scan|print|agree|packed|ally-v|full-j|seniority|without|mgmt|launch|leave|trust-model|sell|ignore-it|reimburse|adjust|transfer/.test(c.id)) ?? view.node.choices[1] ?? view.node.choices[0],
  careful: () => (view) => view.node.choices.find(c => c.id === 'honor') ?? view.node.choices[0],
  random: (seed) => { const r = rng(seed); return (view) => view.node.choices[Math.floor(r() * view.node.choices.length)]; },
};

/** Plays a full 36-chapter season. Approval is simulated ONLY here; authored status stays draft. */
export async function playSeason(position, policyName, {role = 'employee', experience = 'practiced', seed = 1} = {}) {
  const arc = f1SeasonArc(position).map(ch => ({...ch, status: 'approved'}));
  const repo = memoryRepository(), service = createSeasonService(arc, repo);
  const pick = POLICIES[policyName](seed);
  let view = await service.start({attemptId: 'f1', actorId: 'synthetic', role, experience});
  let seq = 0; const visited = [];
  while (!view.finishedArc) {
    if (seq > 36 * 8) throw new Error('NO_TERMINATION:' + position + ':' + policyName);
    const choice = pick(view);
    if (!choice) throw new Error('DEAD_END:' + view.chapter.key + ':' + view.node.node);
    visited.push({chapter: view.chapter.order, node: view.node.node, choice: choice.id, title: view.node.title, offered: view.node.choices.map(c => c.id)});
    view = await service.decide('f1', 'synthetic', view.revision, {requestId: 'c' + seq++, node: view.node.node, choice: choice.id,
      reason: 'Decisión sintética de prueba determinista.', confidence: 55, assistance: 'independent'});
  }
  return {arc, attempt: await repo.load('f1'), view, visited};
}
