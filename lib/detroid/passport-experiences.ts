import type {Actor,Attempt,Dependencies} from './attempt-service.ts';
import {proposeDecisionEvidence} from './evidence-candidates.ts';
import {passportDetroidExperiences} from '../professional-passport.ts';

/** C2 · Read-only source of Detroid experiences for the OWN passport. Reuses the
 * private attempt index and the per-id read (both recheck the live profile); no new
 * table or endpoint. Personal context only: the current store rejects organizations.
 * Never writes, never grants a level or certificate, never exposes commands. */
export const MAX_EXPERIENCE_PAGES = 5;
export type ExperienceSkip = 'not_owned'|'other_context'|'not_finished'|'no_mapping'|'unavailable';
type Sources = Pick<Dependencies,'repository'|'scenario'|'evidenceMapping'|'listAttempts'>;

export async function readOwnPassportExperiences(actor: Actor, organizationId: string|null, deps: Sources) {
  if (!actor.active || !actor.id) throw Error('FORBIDDEN');
  if (organizationId !== null) return {supported: false as const, experiences: [], skipped: {} as Partial<Record<ExperienceSkip, number>>, truncated: false};
  if (!deps.listAttempts || !deps.evidenceMapping) throw Error('ATTEMPT_LIST_UNAVAILABLE');
  const skipped: Partial<Record<ExperienceSkip, number>> = {};
  const skip = (reason: ExperienceSkip) => { skipped[reason] = (skipped[reason] ?? 0) + 1; };
  const proposals = [];
  let before: string|null = null, pages = 0;
  do {
    const page = await deps.listAttempts(actor, before);
    // One page (≤10) in parallel; each read still rechecks the live profile.
    const results = await Promise.all(page.attempts.map(async item => {
      const attempt: Attempt|null = await deps.repository.read(item.id);
      if (!attempt) return 'unavailable' as const;
      if (attempt.ownerId !== actor.id) return 'not_owned' as const;
      if (attempt.organizationId !== null) return 'other_context' as const;
      const [scenario, mapping] = await Promise.all([deps.scenario(attempt.scenarioId, attempt.scenarioVersion),
        deps.evidenceMapping!(attempt.scenarioId, attempt.scenarioVersion)]);
      if (!scenario || !mapping) return 'no_mapping' as const;
      try { return proposeDecisionEvidence(attempt, scenario, mapping); }
      catch (error) { if (error instanceof Error && error.message === 'ATTEMPT_NOT_FINISHED') return 'not_finished' as const; throw error; }
    }));
    for (const r of results) if (typeof r === 'string') skip(r); else proposals.push(r);
    before = page.nextCursor; pages++;
  } while (before !== null && pages < MAX_EXPERIENCE_PAGES);
  return {supported: true as const, experiences: passportDetroidExperiences(proposals), skipped, truncated: before !== null};
}
