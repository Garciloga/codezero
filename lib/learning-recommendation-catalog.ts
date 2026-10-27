import {TRAINING_ACTIVITIES,type TrainingActivity} from './role-training-content.ts';
import {PROFESSIONAL_ACTIVITIES} from './professional-route-content.ts';
import {WEEKLY_CASES,publishedWeeklyCases} from './weekly-cases.ts';
import {DRAFT_COURSES,draftCoursesActive} from './draft-course-assignment-policy.ts';
import type {CatalogItem} from './learning-recommendations.ts';
import {approvedAcademyLinks} from './academy-competency-links.ts';

/** G2 · Adapter from Garciloga's real catalog to recommender entries. It mirrors the
 * gates of /role-training (feature activation + Customer Success entitlement for
 * non-common routes + publication date of weekly cases). The 19 Academy courses
 * (#263, published in production by #266) stay `draft` unless their activation gate
 * is on; even then practice needs an active corporate assignment, so they are listed
 * for audit with `requiresAssignment` and are never recommended. */
export type CatalogGates = {roleTrainingEnabled: boolean; customerSuccessEntitled: boolean; organizationId: string|null; now: Date; academyCoursesActive?: boolean};

const href = (a: TrainingActivity, org: string|null, route: string|null) => '/role-training?' + [
  org ? 'organization_id=' + encodeURIComponent(org) : null, route ? 'route=' + encodeURIComponent(route) : null,
  'activity=' + encodeURIComponent(a.key)].filter(Boolean).join('&');

export function recommendationCatalog(gates: CatalogGates): CatalogItem[] {
  const published = new Set(publishedWeeklyCases(gates.now).map(c => c.key));
  const links = new Map(approvedAcademyLinks().map(l => [l.course, l.primary]));
  const entry = (a: TrainingActivity, route: string|null, status: CatalogItem['status']): CatalogItem => ({
    activityKey: a.key, title: a.title, href: href(a, gates.organizationId, route), competencies: [...a.competencies],
    kind: a.kind, level: a.level, status: gates.roleTrainingEnabled ? status : 'disabled',
    entitled: a.route === 'common' || gates.customerSuccessEntitled, locales: ['es'], reevaluationOf: a.reevaluationOf ?? null,
  });
  return [
    ...TRAINING_ACTIVITIES.map(a => entry(a, null, 'published')),
    ...PROFESSIONAL_ACTIVITIES.filter(a => a.route !== 'common').map(a => entry(a, a.route, 'published')),
    ...WEEKLY_CASES.map(a => entry(a, null, published.has(a.key) ? 'published' : 'draft')),
    // Owner-approved links (§17) for audit; access only through an assignment, never recommended.
    ...DRAFT_COURSES.map(key => ({activityKey: 'draft-course:' + key, title: key, href: '', competencies: [...(links.get(key) ?? [])], kind: 'deliverable' as const,
      level: 0, status: (gates.academyCoursesActive ?? draftCoursesActive()) ? 'published' as const : 'draft' as const,
      entitled: false, locales: [], reevaluationOf: null, requiresAssignment: true})),
  ];
}
