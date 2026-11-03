import 'server-only';
import { getTalentContext } from '../server/authz';
import { TalentError, talentErrorFromDb } from '../core';
import { createServerSupabase } from '../../supabase-server';
import { createAdminSupabase } from '../../admin';
import { trainingPerson } from '../../role-training-server';
import { readWorkspacePages } from '../../workspace-pages';
import { isUuid } from '../../workspace-sandbox';
import { developmentEnabled, developmentEnvironmentEnabled, outcomes, type Bridge, type Review, type CareerEvent } from './model';
import { readLearningProjection } from './learning-adapter';

const bridgeColumns = 'id,organization_id,placement_id,user_id,position_key,profile_version,start_date,state,skills_shared,mobility_shared,version,accepted_at';

export async function developmentContext(org: string) {
  if (!developmentEnvironmentEnabled(process.env)) throw new TalentError('TALENT_DISABLED');
  if (!isUuid(org)) throw new TalentError('TALENT_INVALID_INPUT');
  const ctx = await getTalentContext(org);
  if (!ctx) throw new TalentError('TALENT_FORBIDDEN');
  if (!developmentEnabled(process.env, ctx.flags)) throw new TalentError('TALENT_DISABLED');
  const supabase = await createServerSupabase();
  const { data: member, error } = await supabase.from('organization_memberships').select('role')
    .eq('organization_id', org).eq('user_id', ctx.userId).eq('active', true).maybeSingle();
  if (error || !member) throw new TalentError('TALENT_FORBIDDEN');
  return { ...ctx, supabase, owner: ctx.role === 'owner' && ['owner','admin'].includes(member.role) };
}

export async function developmentDashboard(org: string) {
  const ctx = await developmentContext(org);
  const [bridges, reviews, events] = await Promise.all([
    readWorkspacePages<Bridge>((a,b) => ctx.supabase.from('talent_development_bridges').select(bridgeColumns)
      .eq('organization_id', org).order('id').range(a,b)),
    readWorkspacePages<Review>((a,b) => ctx.supabase.from('talent_development_reviews')
      .select('id,bridge_id,phase,retained,adaptation,source,recorded_at,next_review_on,summary')
      .eq('organization_id', org).order('id').range(a,b)),
    readWorkspacePages<CareerEvent>((a,b) => ctx.supabase.from('talent_development_events')
      .select('id,bridge_id,kind,position_key,profile_version,effective_on,recorded_at,actor_id,version')
      .eq('organization_id', org).order('version').order('id').range(a,b)),
  ]);
  if (bridges.error || reviews.error || events.error) throw new TalentError('TALENT_NOT_FOUND');
  const today = new Date().toISOString().slice(0,10);
  return { ctx, bridges: bridges.data!, reviews: reviews.data!, events: events.data!, today,
    indicators: outcomes(bridges.data!, reviews.data!, today) };
}

/** Consent is necessary AND existing training_history_read RLS must independently grant access. */
export async function developmentLearning(org: string, bridgeId: string, targetPosition?: string) {
  const ctx = await developmentContext(org);
  return readLearningProjection(ctx, {
    bridge: async () => {
      const {data,error} = await ctx.supabase.from('talent_development_bridges').select(bridgeColumns)
        .eq('organization_id',org).eq('id',bridgeId).maybeSingle();
      return error ? null : data;
    },
    person: userId => trainingPerson(userId,org),
  },targetPosition);
}

export async function internalMobility(org: string, vacancyId: string, positionKey: string) {
  const dashboard = await developmentDashboard(org);
  if (!dashboard.ctx.owner || !isUuid(vacancyId)) throw new TalentError('TALENT_FORBIDDEN');
  const { data: vacancy, error } = await dashboard.ctx.supabase.from('talent_vacancies').select('id,title')
    .eq('organization_id', org).eq('id', vacancyId).eq('status', 'open').maybeSingle();
  if (error || !vacancy) throw new TalentError('TALENT_NOT_FOUND');
  const matches = [];
  for (const bridge of dashboard.bridges.filter(b => b.state === 'active' && b.skills_shared && b.mobility_shared)) {
    const learning = await developmentLearning(org, bridge.id, positionKey);
    if (learning) matches.push({ bridgeId: bridge.id, userId: bridge.user_id, ...learning.fit });
  }
  return { vacancy, positionKey, matches };
}

/** All durable mutations live in one transaction. No raw evaluation/learning transfer exists. */
export async function developmentCommand(org: string, action: string, id: string, version: number, data: Record<string, unknown>) {
  const ctx = await developmentContext(org);
  if (!isUuid(id) || !Number.isInteger(version) || version < 0) throw new TalentError('TALENT_INVALID_INPUT');
  if (!['invite','consent','review','position_changed','promoted'].includes(action)) throw new TalentError('TALENT_INVALID_INPUT');
  if (['invite','position_changed','promoted'].includes(action) && !ctx.owner) throw new TalentError('TALENT_FORBIDDEN');
  const { error } = await createAdminSupabase().rpc('talent_development_command_v1', {
    p_org: org, p_actor: ctx.userId, p_action: action, p_id: id, p_version: version, p_data: data,
  });
  if (error) throw new TalentError(talentErrorFromDb(error.message));
}
