import {recommendLearningActivities, type LearningRecommendationInput} from './learning-recommendations.ts';
import {
  selectAdaptiveAcademyNext, type AdaptiveAcademyPlan, type AuthorizedAcademicHistory,
} from './adaptive-academy.ts';

/** One pure entry point for the integrator. All three inputs MUST originate
 * from the same authenticated, live academic read (user/context/permissions).
 * Not an authorization boundary, enrollment endpoint or background task.
 *
 * The D engine re-evaluates goals, evidence coverage, catalog publication,
 * entitlements, enrollment eligibility and prerequisites. The E selector
 * reconciles human-reviewed history, resumption and revision permissions.
 * No writes or automatic competency certifications happen in this function.
 */
export function planAdaptiveAcademy(
  input: LearningRecommendationInput & {
    history: AuthorizedAcademicHistory;
    maxNext?: number;
  },
): AdaptiveAcademyPlan {
  // These are navigation hints, not proof of eligibility. D rechecks the authorized
  // current catalog and E validates the entire human-reviewed history before return.
  // Resolve duplicate history revisions by deduping IDs; never treat a raw state
  // as an academic award or as permission to reopen a submission.
  const items = Array.isArray(input.catalog?.items) ? input.catalog.items : [];
  const events = Array.isArray(input.history?.events) ? input.history.events : [];
  const listed = new Set(items.map(item => item?.id));
  const latest = new Map<string, (typeof events)[number]>();
  for (const event of events) {
    if (!event || typeof event.activityId !== 'string' || !listed.has(event.activityId)) continue;
    const prior = latest.get(event.activityId);
    if (!prior || event.revision > prior.revision) latest.set(event.activityId,event);
  }
  // Only latest known states supply ranking hints. E validates the entire
  // immutable history, conflicting revisions and current enrollment policy.
  const continuity: string[] = [];
  const deferred: string[] = [];
  for (const event of latest.values()) {
    if (event.state === 'started' ||
        (event.state === 'needs_revision' && event.canRevise)) {
      continuity.push(event.activityId);
    } else if (event.state === 'submitted' || event.state === 'under_review' ||
        event.state === 'completed' || event.state === 'reviewed' ||
        (event.state === 'needs_revision' && !event.canRevise)) {
      deferred.push(event.activityId);
    }
  }
  continuity.sort();
  deferred.sort();
  const recommendations = recommendLearningActivities({
    ...input, limit:50, priorityActivityIds:continuity,
    deferredActivityIds:deferred,
  });
  return selectAdaptiveAcademyNext({
    scope:input.scope,
    catalog:input.catalog,
    recommendations,
    history:input.history,
    now:input.now,
    maxNext:input.maxNext,
  });
}
