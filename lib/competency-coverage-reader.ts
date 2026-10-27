import type {workspaceUser} from './workspace-server';
import {readWorkspacePages} from './workspace-pages.ts';
import type {CompetencyEvidence,JobProfile} from './competency-matrix.ts';
import {canonicalCompetencyView} from './detroid/competency-view.ts';
import {coverageEvolution,type CoverageMember} from './competency-coverage.ts';

type Session = NonNullable<Awaited<ReturnType<typeof workspaceUser>>>;

/** G13 · Aggregate coverage read with the viewer's RLS session (never service_role).
 * `authorizedUserIds` MUST come from the same authority that grants the leader history
 * access (training_history_read); people outside it are excluded, never "zero".
 * Repeats actor/organization checks on each call and never returns per-person rows.
 * Not wired to a page yet: enterprise permissions are pending (see F4 doc). */
export async function readTeamCoverage(session: Session, org: string, authorizedUserIds: string[],
  filters: {team?: string|null; position?: string|null} = {}, now = new Date()) {
  return (await readTeamCoverageSeries(session, org, authorizedUserIds, filters, [now]))?.[0]?.coverage ?? null;
}

/** Evolution by period from ONE authorized read: each date is an as-of canonical
 * calculation over the same roster, so periods are comparable (same denominator rules). */
export async function readTeamCoverageSeries(session: Session, org: string, authorizedUserIds: string[],
  filters: {team?: string|null; position?: string|null} = {}, dates: Date[] = [new Date()]) {
  if (!org.trim() || !dates.length || dates.some(d => !Number.isFinite(d.getTime()))) return null;
  const actor = await session.supabase.from('organization_memberships').select('user_id')
    .eq('organization_id', org).eq('user_id', session.user.id).eq('active', true).maybeSingle();
  if (actor.error) throw Error('COVERAGE_DATA_UNAVAILABLE');
  if (!actor.data) return null;
  const organization = await session.supabase.from('organizations').select('id').eq('id', org).eq('active', true).maybeSingle();
  if (organization.error) throw Error('COVERAGE_DATA_UNAVAILABLE');
  if (!organization.data) return null;
  const allowed = new Set(authorizedUserIds);
  const [members, teams, history, profiles] = await Promise.all([
    readWorkspacePages<{user_id: string; active: boolean; learning_position_key: string|null}>((a, b) => session.supabase.from('organization_memberships')
      .select('user_id,active,learning_position_key').eq('organization_id', org).order('user_id').range(a, b)),
    readWorkspacePages<{team_id: string; user_id: string}>((a, b) => session.supabase.from('organization_team_members')
      .select('team_id,user_id').eq('organization_id', org).order('team_id').order('user_id').range(a, b)),
    readWorkspacePages<CompetencyEvidence>((a, b) => session.supabase.from('learning_evidence_history')
      .select('id,submission_id,user_id,organization_id,activity_key,independent_key,kind,competency_scores,assistance,review_source,observed_at,reevaluation_of,critical_errors,feedback,approval_submission_id')
      .eq('organization_id', org).order('observed_at').order('id').range(a, b)),
    readWorkspacePages<JobProfile>((a, b) => session.supabase.from('learning_job_profiles')
      .select('position_key,version,weights,expected').order('version', {ascending: false}).order('position_key').range(a, b)),
  ]);
  // Partial reads would bias the denominator: fail closed instead of guessing.
  if (members.error || teams.error || history.error || profiles.error) throw Error('COVERAGE_DATA_UNAVAILABLE');
  const roster: CoverageMember[] = (members.data ?? []).filter(m => allowed.has(m.user_id)).map(m => ({
    userId: m.user_id, active: m.active === true, positionKey: m.learning_position_key ?? null,
    teamIds: (teams.data ?? []).filter(t => t.user_id === m.user_id).map(t => t.team_id)}));
  const latest = (key: string|null) => (profiles.data ?? []).find(p => p.position_key === key) ?? null;
  return coverageEvolution([...dates].map(at => ({at: at.toISOString(), input: {organizationId: org, members: roster, filters,
    views: new Map(roster.filter(m => m.active).map(m => [m.userId,
      canonicalCompetencyView(history.data ?? [], {userId: m.userId, organizationId: org}, latest(m.positionKey), at)]))}})));
}
