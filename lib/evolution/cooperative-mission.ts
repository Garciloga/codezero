import type {Metrics} from '../detroid/engine.ts';
import type {TeamContribution} from '../detroid/enterprise/team-simulation.ts';

/**
 * Garciloga Evolution · Frente 8 (Misiones cooperativas).
 * The shared mission itself is the EXISTING corporate team simulation (team-simulation.ts):
 * seats bound to fictional roles, server-enforced turn ownership per node (nodeActors), one
 * shared replayed state, attributed decisions and the evaluation service for individual and
 * group deliverables. This module only summarizes collaboration from `contributions()`,
 * which already requires laboratory read permission. The summary is keyed by FICTIONAL role:
 * it drops user ids and never includes reasons. Descriptive of the simulation, not a
 * performance rating of people.
 */
export const COLLABORATION_CONTRACT_VERSION = 1 as const;
export type RoleSummary = {role: string; decisions: number; metricChanges: Metrics};
export type CrossRoleConsequence = {causeSequence: number; causeRole: string; surfacedAt: number; affectedRole: string};
export type CollaborationSummary = {
  contractVersion: typeof COLLABORATION_CONTRACT_VERSION;
  decisions: number; roles: RoleSummary[]; silentRoles: string[]; handoffs: number;
  crossRole: CrossRoleConsequence[]; collective: Metrics;
  guarantees: {byFictionalRole: true; userIds: false; reasons: false; simulated: true};
};

export function collaborationSummary(contributions: readonly TeamContribution[], assignedRoles: readonly string[]): CollaborationSummary {
  if (!Array.isArray(contributions) || !Array.isArray(assignedRoles)) throw new Error('INVALID_COLLABORATION_INPUT');
  const ordered = [...contributions].sort((a, b) => a.sequence - b.sequence);
  ordered.forEach((c, i) => { if (c.sequence !== i + 1) throw new Error('INVALID_COLLABORATION_INPUT'); });
  const add = (into: Metrics, delta: Metrics) => { for (const [k, v] of Object.entries(delta)) into[k] = (into[k] ?? 0) + v; };
  const roles = new Map<string, RoleSummary>();
  for (const r of assignedRoles) roles.set(r, {role: r, decisions: 0, metricChanges: {}});
  const collective: Metrics = {};
  let handoffs = 0;
  const crossRole: CrossRoleConsequence[] = [];
  ordered.forEach((c, i) => {
    const r = roles.get(c.fictionalActorId) ?? {role: c.fictionalActorId, decisions: 0, metricChanges: {}};
    r.decisions++; add(r.metricChanges, c.metricChanges); roles.set(r.role, r); add(collective, c.metricChanges);
    if (i > 0 && ordered[i - 1].fictionalActorId !== c.fictionalActorId) handoffs++;
    // Engine effect keys are "<causeSequence>-<index>": a delayed effect planted by another role.
    for (const key of c.triggered) {
      const cause = Number(key.split('-')[0]), origin = ordered[cause - 1];
      if (origin && origin.fictionalActorId !== c.fictionalActorId)
        crossRole.push({causeSequence: cause, causeRole: origin.fictionalActorId, surfacedAt: c.sequence, affectedRole: c.fictionalActorId});
    }
  });
  const list = [...roles.values()].sort((a, b) => a.role.localeCompare(b.role));
  return {contractVersion: COLLABORATION_CONTRACT_VERSION, decisions: ordered.length, roles: list,
    silentRoles: list.filter(r => r.decisions === 0).map(r => r.role), handoffs, crossRole, collective,
    guarantees: {byFictionalRole: true, userIds: false, reasons: false, simulated: true}};
}
export function cooperativeMissionsEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_EVOLUTION_MISSIONS === '1';
}
