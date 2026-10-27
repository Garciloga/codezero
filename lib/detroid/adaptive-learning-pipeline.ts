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
  const recommendations = recommendLearningActivities({...input, limit:10});
  return selectAdaptiveAcademyNext({
    scope:input.scope,
    catalog:input.catalog,
    recommendations,
    history:input.history,
    now:input.now,
    maxNext:input.maxNext,
  });
}
