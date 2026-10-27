import type {readTrainingPerson} from './role-training-reader.ts';
import {roleTrainingEnabled} from './role-training-policy.ts';
import {hasCustomerSuccessCourse} from './customer-success-course.ts';
import {validDevelopmentGoals,type DevelopmentGoal} from './development-plan.ts';
import {recommendLearning,recommendationSignals} from './learning-recommendations.ts';
import {recommendationCatalog} from './learning-recommendation-catalog.ts';
import {readControls,recommendationControlsEnabled} from './learning-recommendation-controls.ts';

type Training = NonNullable<Awaited<ReturnType<typeof readTrainingPerson>>>;

/** G2 · Recommendations for the session's OWN profile, from the snapshot trainingPerson
 * already authorized. Reads only existing tables under the same RLS session
 * (accepted plans + current assignments); any read error hides the panel instead of
 * showing guesses. Durable controls (C1) apply when enabled; otherwise the UI keeps
 * its per-device fallback. A failed control read degrades to no server controls. */
export async function readOwnRecommendations(training: Training, userId: string, org: string|null, locale: string, now = new Date()) {
  const s = training.session;
  if (userId !== s.user.id) return null;
  let goals: DevelopmentGoal[] = [], assigned: string[] = [];
  if (org) {
    const plans = await s.supabase.from('learning_development_plans').select('goals,state,due_at').eq('organization_id', org).eq('user_id', userId);
    const assignments = await s.supabase.from('learning_assignments').select('activity_key').eq('organization_id', org).eq('user_id', userId);
    if (plans.error || assignments.error) return null;
    goals = (plans.data ?? []).filter(p => p.state === 'accepted' && Date.parse(p.due_at) >= now.getTime() && validDevelopmentGoals(p.goals))
      .flatMap(p => p.goals as DevelopmentGoal[]);
    assigned = (assignments.data ?? []).map(a => String(a.activity_key));
  }
  const catalog = recommendationCatalog({roleTrainingEnabled: roleTrainingEnabled(), customerSuccessEntitled: hasCustomerSuccessCourse(s.profile), organizationId: org, now});
  const durable = recommendationControlsEnabled();
  const controls = durable ? await readControls(s.supabase as unknown as Parameters<typeof readControls>[0], org).catch(() => []) : [];
  return {...recommendLearning({view: training.competencyView, catalog, ...recommendationSignals(training.evidence),
    assignedActivityKeys: assigned, planGoals: goals, controls, locale, now}), durableControls: durable};
}
