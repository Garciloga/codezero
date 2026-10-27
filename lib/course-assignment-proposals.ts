import type {CompetencyKey} from './competency-matrix.ts';
import type {canonicalCompetencyView} from './detroid/competency-view.ts';
import type {Emphasis,DraftCourseKey} from './draft-course-assignment-policy.ts';
import {approvedAcademyLinks,type AcademyCourseLink} from './academy-competency-links.ts';

/** G2 · PROPOSALS of Academy courses for a leader's existing assignment flow. Pure:
 * the caller passes RLS-authorized members and their canonical views. A proposal is
 * never an assignment, never ranks people and never changes a level; the leader
 * accepts it through the current form (course + competency + emphasis + due date). */
export const COURSE_PROPOSALS_VERSION = 'course-assignment-proposals-v1' as const;
export const MAX_PROPOSALS_PER_PERSON = 2;
type View = ReturnType<typeof canonicalCompetencyView>;
export type ProposalCandidate = {userId: string; active: boolean; view: View; assignedCourses: DraftCourseKey[]};
export type ProposalReason = 'observed_gap_after_review';
/** Missing evidence is not a gap: people without reviewed gaps get no proposal. */
export type SkipReason = 'inactive'|'other_context'|'no_observed_gap'|'no_matching_course';

export function proposeCourseAssignments(candidates: ProposalCandidate[], organizationId: string,
  links: readonly AcademyCourseLink[] = approvedAcademyLinks()) {
  const approved = links.filter(l => l.approvedBy !== null);
  const proposals = [], skipped: {userId: string; reason: SkipReason}[] = [];
  for (const c of [...candidates].sort((a, b) => a.userId.localeCompare(b.userId))) {
    if (!c.active) { skipped.push({userId: c.userId, reason: 'inactive'}); continue; }
    if (c.view.context.kind !== 'organization' || c.view.context.id !== organizationId) { skipped.push({userId: c.userId, reason: 'other_context'}); continue; }
    // Pending human review: wait for it; met targets need nothing.
    const needs = c.view.competencies.flatMap(row => {
      if (row.requiredLevel === null || row.reviewState === 'pending_review') return [];
      if (row.validatedLevel === null || row.validatedLevel >= row.requiredLevel) return [];
      if (row.reviewState !== 'reviewed' || row.independentCaseCount < 3) return [];
      return [{key: row.key, reason: 'observed_gap_after_review' as ProposalReason,
        gap: row.requiredLevel - row.validatedLevel, current: row.validatedLevel, target: row.requiredLevel, evidenceRefs: [...row.sourceRefs]}];
    }).sort((a, b) => b.gap - a.gap || a.key.localeCompare(b.key));
    if (!needs.length) { skipped.push({userId: c.userId, reason: 'no_observed_gap'}); continue; }
    const usedCourses = new Set<string>(c.assignedCourses), usedKeys = new Set<CompetencyKey>(), mine = [];
    for (const need of needs) {
      if (mine.length >= MAX_PROPOSALS_PER_PERSON) break;
      if (usedKeys.has(need.key)) continue;
      // Prefer: competency listed first, then courses whose primaries matter most for this
      // person's role profile (sum of expected levels), then fewer primaries, then key.
      const roleFit = (l: AcademyCourseLink) => l.primary.reduce((n, k) => n + (c.view.competencies.find(r => r.key === k)?.requiredLevel ?? 0), 0);
      const course = approved.filter(l => !usedCourses.has(l.course) && l.primary.includes(need.key))
        .sort((a, b) => a.primary.indexOf(need.key) - b.primary.indexOf(need.key) || roleFit(b) - roleFit(a)
          || a.primary.length - b.primary.length || a.course.localeCompare(b.course))[0];
      if (!course) continue;
      usedCourses.add(course.course); usedKeys.add(need.key);
      const emphasis: Emphasis = need.gap >= 2 ? 'intensive' : 'focused';
      mine.push({userId: c.userId, course: course.course, competency: need.key, emphasis, reasonCodes: [need.reason],
        currentValidatedLevel: need.current, targetLevel: need.target, evidenceRefs: need.evidenceRefs,
        state: 'proposed' as const, requiresLeaderApproval: true as const, isAssignment: false as const});
    }
    if (!mine.length) skipped.push({userId: c.userId, reason: 'no_matching_course'});
    proposals.push(...mine);
  }
  return {version: COURSE_PROPOSALS_VERSION, organizationId, proposals, skipped, changesLevels: false as const};
}
