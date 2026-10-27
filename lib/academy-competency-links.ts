import type {CompetencyKey} from './competency-matrix.ts';
import {DRAFT_COURSES,type DraftCourseKey} from './draft-course-assignment-policy.ts';

/** G3/G2 · EDITORIAL PROPOSAL of primary competencies for the 19 Academy courses
 * (#263, published by #266). Every course's units share one six-focus template that
 * spreads all ten keys evenly, so course-level relevance cannot be derived: it needs
 * an owner decision. Only entries with `approvedBy` reach the registry. */
export const ACADEMY_LINKS_PROPOSAL_VERSION = 'academy-competency-links-proposal-v1' as const;
export type AcademyCourseLink = {course: DraftCourseKey; primary: CompetencyKey[]; approvedBy: string|null; approvedAt: string|null};
// Owner approved the whole table unchanged in the F4 session of 2026-10-27.
const p = (course: DraftCourseKey, ...primary: CompetencyKey[]): AcademyCourseLink => ({course, primary, approvedBy: 'owner:Garciloga', approvedAt: '2026-10-27'});
export const ACADEMY_COURSE_LINK_PROPOSAL: readonly AcademyCourseLink[] = [
  p('grc_advanced', 'documentation', 'planning', 'diagnosis'), p('red_flags', 'diagnosis', 'data', 'deescalation'),
  p('cross_sell', 'negotiation', 'diagnosis', 'communication'), p('upsell', 'negotiation', 'data', 'communication'),
  p('retention', 'communication', 'planning', 'deescalation'), p('onboarding_30_60_90', 'planning', 'collaboration', 'documentation'),
  p('ai_at_work', 'technical', 'documentation', 'data'), p('professional_languages', 'communication'),
  p('candidate_assessment', 'diagnosis', 'documentation', 'collaboration'), p('metrics_lab', 'data', 'technical'),
  p('employability', 'communication', 'planning'), p('manager_toolkit', 'collaboration', 'prioritization', 'planning'),
  p('qbr_executive', 'communication', 'data', 'negotiation'), p('forecast_pipeline', 'data', 'planning', 'prioritization'),
  p('discovery_objections', 'diagnosis', 'deescalation', 'communication'), p('difficult_conversations', 'deescalation', 'communication'),
  p('incident_crisis', 'prioritization', 'communication', 'collaboration'), p('professional_writing', 'documentation', 'communication'),
  p('industry_cases', 'diagnosis', 'data', 'planning'),
];

export function validateAcademyLinks(links: readonly AcademyCourseLink[] = ACADEMY_COURSE_LINK_PROPOSAL) {
  const courses = new Set(links.map(l => l.course));
  if (links.length !== DRAFT_COURSES.length || courses.size !== links.length || DRAFT_COURSES.some(c => !courses.has(c))) throw Error('ACADEMY_LINKS_INCOMPLETE');
  for (const l of links) if (!l.primary.length || l.primary.length > 3 || new Set(l.primary).size !== l.primary.length
    || (l.approvedBy === null) !== (l.approvedAt === null)) throw Error('INVALID_ACADEMY_LINK:' + l.course);
  return links;
}
/** Only owner-approved links reach the registry. */
export const approvedAcademyLinks = (links: readonly AcademyCourseLink[] = ACADEMY_COURSE_LINK_PROPOSAL) =>
  validateAcademyLinks(links).filter(l => l.approvedBy !== null);
