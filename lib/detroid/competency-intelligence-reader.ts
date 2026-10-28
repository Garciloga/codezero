import {readTrainingPerson} from '../role-training-reader.ts';
import type {JobProfile} from '../competency-matrix.ts';
import {projectPositionRoutes, type PositionRoutesProjection} from './position-routes.ts';
import {competencyEvolution, type CompetencyEvolution} from './competency-evolution.ts';
import {draftDevelopmentGoals, type DevelopmentPlanDraft, type DraftActivity} from './development-plan-draft.ts';
import type {CompetencyCatalogPort} from './competency-catalog-port.ts';

/**
 * Server readers for the professional-intelligence projections. They do NOT query anything new:
 * every read goes through the existing readTrainingPerson (user session, RLS
 * training_history_read, active membership and organization checks, canonical evidence scope,
 * published learning_job_profiles). Call only from a server handler with a fresh
 * roleTrainingSession — never with an admin/service client.
 */
type Session = Parameters<typeof readTrainingPerson>[0];
type Person = NonNullable<Awaited<ReturnType<typeof readTrainingPerson>>>;
function fail(code: string): never { throw new Error(code); }

/** Latest published version per position (the reader already orders by version desc). */
export function latestJobProfiles(profiles: readonly JobProfile[]): Map<string, JobProfile> {
  const out = new Map<string, JobProfile>();
  for (const p of profiles) {
    const prev = out.get(p.position_key);
    if (!prev || p.version > prev.version) out.set(p.position_key, p);
  }
  return out;
}
/** Owner-private projections: the session user must be the subject. */
async function readOwn(session: Session, userId: string, org: string | null, now: Date): Promise<Person | null> {
  if (!session?.user?.id || userId !== session.user.id) return null; // indistinguishable from "not found"
  return readTrainingPerson(session, userId, org, now);
}
function targetsFrom(person: Person, keys: readonly string[]): JobProfile[] {
  const latest = latestJobProfiles(person.profiles as JobProfile[]);
  if (!Array.isArray(keys) || keys.length === 0 || keys.length > 4) fail('INVALID_POSITION_TARGETS');
  return keys.map(k => latest.get(k) ?? fail('INVALID_POSITION_TARGETS'));
}

export async function readPositionRoutes(session: Session, input: {
  userId: string; organizationId: string | null; targetPositionKeys: readonly string[];
  candidateActivityKeys: readonly string[]; catalog: CompetencyCatalogPort; now?: Date;
}): Promise<PositionRoutesProjection | null> {
  const now = input.now ?? new Date();
  const person = await readOwn(session, input.userId, input.organizationId, now);
  if (!person) return null;
  if (!person.profile) fail('NO_CURRENT_POSITION');
  return projectPositionRoutes({summary: person.summary, currentProfile: person.profile,
    targetProfiles: targetsFrom(person, input.targetPositionKeys), candidateActivityKeys: input.candidateActivityKeys, catalog: input.catalog});
}

export async function readCompetencyEvolution(session: Session, input: {
  userId: string; organizationId: string | null; fromMonth: string; toMonth: string; now?: Date;
}): Promise<CompetencyEvolution | null> {
  const now = input.now ?? new Date();
  const person = await readOwn(session, input.userId, input.organizationId, now);
  if (!person) return null;
  return competencyEvolution({scope: {userId: input.userId, organizationId: input.organizationId}, evidence: person.evidence,
    profile: person.profile, fromMonth: input.fromMonth, toMonth: input.toMonth, now});
}

/**
 * Pre-fill for the existing development-plan form. The subject may be another member: the
 * existing RLS decides whether this session may read their history (as app/api/development-plan does).
 */
export async function readDevelopmentPlanDraft(session: Session, input: {
  userId: string; organizationId: string | null; targetPositionKey: string | null;
  activities: readonly DraftActivity[]; catalog: CompetencyCatalogPort; now?: Date;
}): Promise<DevelopmentPlanDraft | null> {
  const now = input.now ?? new Date();
  if (!session?.user?.id) return null;
  const person = await readTrainingPerson(session, input.userId, input.organizationId, now);
  if (!person) return null;
  let route = null;
  if (input.targetPositionKey !== null) {
    if (!person.profile) fail('NO_CURRENT_POSITION');
    route = projectPositionRoutes({summary: person.summary, currentProfile: person.profile,
      targetProfiles: targetsFrom(person, [input.targetPositionKey]), candidateActivityKeys: [], catalog: input.catalog}).routes[0];
  }
  return draftDevelopmentGoals({summary: person.summary, route, activities: input.activities});
}
