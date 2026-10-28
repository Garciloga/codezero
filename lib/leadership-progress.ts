/**
 * Read-only dashboard projection. Caller must supply rows preauthorized by the
 * server's organization membership and database RLS; this is not an auth guard.
 */
export type LeadershipPerson = {
  user_id: string;
  display_name: string;
  role?: string | null;
  reports_to?: string | null;
  percent: number | null;
  total: number;
  completed: number;
};
export type LeadershipTeam = {id: string; name: string};
export type LeadershipMembership = {team_id: string; user_id: string};

export function progressRollup(people: readonly LeadershipPerson[]) {
  const assigned = people.filter(p => Number.isInteger(p.total) && p.total > 0);
  const measured = assigned.filter(p => typeof p.percent === 'number' && Number.isFinite(p.percent) && p.percent >= 0 && p.percent <= 100);
  return {
    people: people.length,
    assigned: assigned.length,
    measured: measured.length,
    average: measured.length ? Math.round(measured.reduce((sum,p) => sum + (p.percent as number),0) / measured.length) : null,
    completed: people.reduce((sum,p) => sum + (Number.isInteger(p.completed) && p.completed >= 0 ? p.completed : 0),0),
    total: people.reduce((sum,p) => sum + (Number.isInteger(p.total) && p.total >= 0 ? p.total : 0),0),
  };
}

/** Leaders can also be learners and members of a separate leaders' team.
 * No one becomes a report merely by sharing a team with this viewer. */
export function leadershipProgress(input: {
  viewerId: string;
  viewerRole: string;
  people: readonly LeadershipPerson[];
  teams: readonly LeadershipTeam[];
  memberships: readonly LeadershipMembership[];
  delegatedTeamIds?: readonly string[];
}) {
  const {viewerId,viewerRole} = input;
  const eligible = new Map(input.people.filter(p => p.user_id !== viewerId).map(p => [p.user_id,p]));
  const visible = [...eligible.values()];
  const admins = viewerRole === 'owner' || viewerRole === 'admin';
  const direct = visible.filter(p => p.reports_to === viewerId);
  const reports = new Set<string>();
  const queue = direct.map(p=>p.user_id);
  while(queue.length){
    const id = queue.shift()!;
    if(reports.has(id))continue;
    reports.add(id);
    for(const p of visible)if(p.reports_to === id && !reports.has(p.user_id))queue.push(p.user_id);
  }
  const delegated = new Set(input.delegatedTeamIds ?? []);
  const delegatedMembers = new Set(input.memberships.filter(m=>delegated.has(m.team_id)).map(m=>m.user_id));
  const allowed = visible.filter(p => admins || reports.has(p.user_id) || delegatedMembers.has(p.user_id));
  const ids = new Set(allowed.map(p=>p.user_id));
  const groups = input.teams.map(team=>{
    const members = new Set(input.memberships.filter(m=>m.team_id===team.id).map(m=>m.user_id));
    const people = allowed.filter(p=>members.has(p.user_id));
    return {id:team.id,name:team.name,...progressRollup(people)};
  }).filter(team=>team.people>0);
  return {
    directReports: direct.filter(p=>ids.has(p.user_id)),
    indirectReports: allowed.filter(p=>reports.has(p.user_id) && p.reports_to!==viewerId),
    people: allowed,
    total: progressRollup(allowed),
    groups,
  };
}
