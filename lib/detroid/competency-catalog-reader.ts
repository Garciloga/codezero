import {createHash} from 'node:crypto';
import {TRAINING_ACTIVITIES, ROLE_TRAINING_VERSION} from '../role-training-content.ts';
import {PROFESSIONAL_ACTIVITIES} from '../professional-route-content.ts';
import {publishedWeeklyCases} from '../weekly-cases.ts';
import {roleTrainingEnabled} from '../role-training-policy.ts';
import type {readTrainingPerson} from '../role-training-reader.ts';
import {createCompetencyCatalogPort, type CompetencyCatalogPort, type OrganizationActivityCatalog} from './competency-catalog-port.ts';

/**
 * Server reader for the activity catalog behind CompetencyCatalogPort. The catalog is the SAME
 * set the app already validates against (findTrainingActivity: role training + professional
 * route + weekly cases already released), so a goal or opportunity the port resolves is one the
 * plan API will also accept. featureEnabled follows the existing roleTrainingEnabled() switch.
 * For an organization, the session user must be an active member of an active organization
 * (checked on every call, user session only, never an admin client).
 */
export const PERSONAL_CATALOG_SCOPE = 'personal' as const;
type Session = Parameters<typeof readTrainingPerson>[0];
type Activity = {key: string; competencies: readonly string[]};

/** Pure: build the catalog snapshot from the code-defined sources. */
export function trainingCompetencyCatalog(organizationId: string, now: Date, enabled: boolean,
  sources: {training: readonly Activity[]; professional: readonly Activity[]; weekly: readonly Activity[]}): OrganizationActivityCatalog {
  const items = [...sources.training, ...sources.professional, ...sources.weekly].map(a => ({
    id: a.key, publication: 'published' as const, featureEnabled: enabled, competencies: [...a.competencies],
  }));
  // Revision changes whenever content version, released weekly cases, competencies or the switch change.
  const revision = 'tc_' + createHash('sha256').update(JSON.stringify({v: ROLE_TRAINING_VERSION, enabled,
    items: items.map(i => [i.id, [...i.competencies].sort()])})).digest('hex').slice(0, 40);
  return {organizationId, revision, checkedAt: now.toISOString(), complete: true, items};
}

export async function readCompetencyCatalogPort(session: Session, organizationId: string | null, input: {
  now?: Date; env?: Record<string, string | undefined>;
} = {}): Promise<CompetencyCatalogPort | null> {
  const now = input.now ?? new Date();
  if (!session?.user?.id) return null;
  if (organizationId !== null) {
    const member = await session.supabase.from('organization_memberships').select('user_id')
      .eq('organization_id', organizationId).eq('user_id', session.user.id).eq('active', true).maybeSingle();
    if (member.error) throw Error('CATALOG_UNAVAILABLE');
    if (!member.data) return null;
    const org = await session.supabase.from('organizations').select('id').eq('id', organizationId).eq('active', true).maybeSingle();
    if (org.error) throw Error('CATALOG_UNAVAILABLE');
    if (!org.data) return null;
  }
  const scope = organizationId ?? PERSONAL_CATALOG_SCOPE;
  const catalog = trainingCompetencyCatalog(scope, now, roleTrainingEnabled(input.env ?? process.env),
    {training: TRAINING_ACTIVITIES, professional: PROFESSIONAL_ACTIVITIES, weekly: publishedWeeklyCases(now)});
  return createCompetencyCatalogPort(catalog, scope, now);
}
