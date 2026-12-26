import 'server-only';
import {organizationView} from '../organization-server';
import {readWorkspacePages} from '../workspace-pages';
import type {CompetencyEvidence, JobProfile} from '../competency-matrix';
import {latestJobProfiles} from '../detroid/competency-intelligence-reader';
import {impactCenter, leaderScope, type ImpactPerson} from './impact-center';

export type ImpactRole = 'organization' | 'leader';
const ORG_ROLES = ['owner', 'admin'], LEADER_ROLES = ['manager', 'supervisor'];

/**
 * Same gate and data path as loadMonthlyReport: organizationView with the user's session (RLS),
 * owner/admin see the organization, manager/supervisor only their transitive reports and their
 * teams (including read-only team grants). Learners get null and use their personal views.
 * The viewer is always excluded from the aggregate.
 */
export async function loadImpactCenter(org: string, range: {fromMonth: string; toMonth: string}, now = new Date(), groupBy: 'position' | 'team' = 'position') {
  const d = await organizationView(org, [...ORG_ROLES, ...LEADER_ROLES]);
  if (!d) return null;
  const role: ImpactRole = ORG_ROLES.includes(d.own.role) ? 'organization' : 'leader';
  const [members, history, profiles, ownTeams, grants] = await Promise.all([
    readWorkspacePages<{user_id: string; reports_to: string | null; learning_position_key: string | null}>((a, b) =>
      d.supabase.from('organization_memberships').select('user_id,reports_to,learning_position_key').eq('organization_id', org).eq('active', true).order('user_id').range(a, b)),
    readWorkspacePages<CompetencyEvidence>((a, b) =>
      d.supabase.from('learning_evidence_history').select('*').eq('organization_id', org).order('observed_at').order('id').range(a, b)),
    readWorkspacePages<JobProfile>((a, b) =>
      d.supabase.from('learning_job_profiles').select('*').order('version', {ascending: false}).order('position_key').range(a, b)),
    readWorkspacePages<{team_id: string}>((a, b) =>
      d.supabase.from('organization_team_members').select('team_id').eq('organization_id', org).eq('user_id', d.user.id).order('team_id').range(a, b)),
    readWorkspacePages<{team_id: string}>((a, b) =>
      d.supabase.from('organization_team_grants').select('team_id').eq('organization_id', org).eq('user_id', d.user.id).eq('can_view', true).order('team_id').range(a, b)),
  ]);
  if ([members, history, profiles, ownTeams, grants].some(r => r.error)) throw Error('IMPACT_UNAVAILABLE');
  let allowed: Set<string>;
  if (role === 'organization') allowed = new Set((members.data ?? []).map(m => m.user_id).filter(id => id !== d.user.id));
  else {
    const teamIds = [...new Set([...(ownTeams.data ?? []), ...(grants.data ?? [])].map(t => t.team_id))];
    const mates = teamIds.length ? await readWorkspacePages<{user_id: string}>((a, b) =>
      d.supabase.from('organization_team_members').select('user_id').eq('organization_id', org).in('team_id', teamIds).order('user_id').range(a, b)) : {data: [], error: null};
    if (mates.error) throw Error('IMPACT_UNAVAILABLE');
    allowed = leaderScope(d.user.id, members.data ?? [], (mates.data ?? []).map(m => m.user_id));
  }
  const teamsOf = new Map<string, string[]>();
  if (groupBy === 'team') {
    const [teamRows, links] = await Promise.all([
      readWorkspacePages<{id: string; name: string}>((a, b) => d.supabase.from('organization_teams').select('id,name').eq('organization_id', org).order('name').range(a, b)),
      readWorkspacePages<{team_id: string; user_id: string}>((a, b) => d.supabase.from('organization_team_members').select('team_id,user_id').eq('organization_id', org).order('team_id').order('user_id').range(a, b)),
    ]);
    if (teamRows.error || links.error) throw Error('IMPACT_UNAVAILABLE');
    const name = new Map((teamRows.data ?? []).map(t => [t.id, t.name]));
    for (const l of links.data ?? []) if (name.has(l.team_id)) teamsOf.set(l.user_id, [...(teamsOf.get(l.user_id) ?? []), name.get(l.team_id)!]);
  }
  const latest = latestJobProfiles(profiles.data ?? []);
  const people: ImpactPerson[] = (members.data ?? []).filter(m => allowed.has(m.user_id))
    .map(m => ({user_id: m.user_id, group: m.learning_position_key, ...(groupBy === 'team' ? {groups: teamsOf.get(m.user_id) ?? []} : {}),
      profile: m.learning_position_key ? latest.get(m.learning_position_key) ?? null : null}));
  return {role, organizationName: d.organization?.name as string | undefined,
    view: impactCenter({people, evidence: history.data ?? [], ...range, now})};
}
