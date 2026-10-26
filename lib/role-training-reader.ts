import type {workspaceUser} from './workspace-server';
import {readWorkspacePages} from './workspace-pages.ts';
import {competencyProfile, type CompetencyEvidence, type JobProfile} from './competency-matrix.ts';
import {canonicalCompetencyView, scopedCompetencyEvidence} from './detroid/competency-view.ts';

type TrainingSession = NonNullable<Awaited<ReturnType<typeof workspaceUser>>>;

/** Called only with a fresh roleTrainingSession, never with an admin client.
 * Organization access to another member's history remains enforced by the
 * existing training_history_read RLS policy. Membership alone grants no history.
 * No cache: repeat membership and organization checks on each invocation.
 */
export async function readTrainingPerson(session: TrainingSession, userId: string, org: string | null, now = new Date()) {
  if (!userId.trim() || (org !== null && !org.trim())) return null;
  if (!org && userId !== session.user.id) return null;
  if (org) {
    const actor = await session.supabase.from('organization_memberships').select('user_id')
      .eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle();
    if (actor.error) throw Error('TRAINING_DATA_UNAVAILABLE');
    if (!actor.data) return null;
    const organization = await session.supabase.from('organizations').select('id').eq('id',org).eq('active',true).maybeSingle();
    if (organization.error) throw Error('TRAINING_DATA_UNAVAILABLE');
    if (!organization.data) return null;
  }
  const position = org
    ? await session.supabase.from('organization_memberships').select('learning_position_key').eq('organization_id',org).eq('user_id',userId).eq('active',true).maybeSingle()
    : await session.supabase.from('profiles').select('learning_position_key').eq('id',userId).maybeSingle();
  if (position.error) throw Error('TRAINING_DATA_UNAVAILABLE');
  if (!position.data) return null;
  const history = await readWorkspacePages<CompetencyEvidence>((a,b) => {
    let q = session.supabase.from('learning_evidence_history')
      .select('id,submission_id,user_id,organization_id,activity_key,independent_key,kind,competency_scores,assistance,review_source,observed_at,reevaluation_of,critical_errors,feedback,approval_submission_id')
      .eq('user_id',userId);
    q = org ? q.eq('organization_id',org) : q.is('organization_id',null);
    return q.order('observed_at').order('id').range(a,b);
  });
  if (history.error) throw Error('TRAINING_DATA_UNAVAILABLE');
  const profiles = await readWorkspacePages<JobProfile>((a,b) => session.supabase.from('learning_job_profiles')
    .select('position_key,version,weights,expected').order('version',{ascending:false}).order('position_key').range(a,b));
  if (profiles.error) throw Error('TRAINING_DATA_UNAVAILABLE');
  const selected = (position.data.learning_position_key as string | null | undefined) ?? null;
  const profile = (profiles.data ?? []).find(p => p.position_key === selected) ?? null;
  const evidence = scopedCompetencyEvidence(history.data ?? [], {userId,organizationId:org}, now);
  // One scope, profile version and read clock for both contracts. Existing
  // callers retain summary/evidence; new integrations use competencyView.
  return {session, evidence, profile, summary:competencyProfile(evidence,profile,now),
    competencyView:canonicalCompetencyView(evidence,{userId,organizationId:org},profile,now),
    profiles:profiles.data ?? [], position:selected};
}
