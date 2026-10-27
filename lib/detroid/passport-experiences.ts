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
    for (const item of page.attempts) {
      const attempt: Attempt|null = await deps.repository.read(item.id);
      if (!attempt) { skip('unavailable'); continue; }
      if (attempt.ownerId !== actor.id) { skip('not_owned'); continue; }
      if (attempt.organizationId !== null) { skip('other_context'); continue; }
      const [scenario, mapping] = await Promise.all([deps.scenario(attempt.scenarioId, attempt.scenarioVersion),
        deps.evidenceMapping(attempt.scenarioId, attempt.scenarioVersion)]);
      if (!scenario || !mapping) { skip('no_mapping'); continue; }
      try { proposals.push(proposeDecisionEvidence(attempt, scenario, mapping)); }
      catch (error) { if (error instanceof Error && error.message === 'ATTEMPT_NOT_FINISHED') skip('not_finished'); else throw error; }
    }
    before = page.nextCursor; pages++;
  } while (before !== null && pages < MAX_EXPERIENCE_PAGES);
  return {supported: true as const, experiences: passportDetroidExperiences(proposals), skipped, truncated: before !== null};
}
