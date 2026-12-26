import 'server-only';
import type {HomeInsights} from './home-insights';
import {leadershipProgress,type LeadershipPerson} from './leadership-progress';
import type {organizationView} from './organization-server';

type TeamView=NonNullable<Awaited<ReturnType<typeof organizationView>>>;
export type LeaderDashboardData={
  own:LeadershipPerson|null;
  supervisorName:string|null;
  reportsToSomeone:boolean;
  ownTeamNames:string[]|null;
  hierarchy:ReturnType<typeof leadershipProgress>;
};
/** Hierarchical projection of authorized rows, without new access or bypass RLS. */
export async function loadLeaderDashboard(
  team:TeamView,insight:HomeInsights,viewerId:string,orgId:string,
):Promise<LeaderDashboardData>{
 const personal=team.people.find(p=>p.user_id===viewerId)??null;
 const supervisorId=team.own.reports_to;
 const supervisor=supervisorId?team.people.find(p=>p.user_id===supervisorId):null;
 const [members,grants]=await Promise.all([
   team.supabase.from('organization_team_members').select('team_id')
     .eq('organization_id',orgId).eq('user_id',viewerId),
   team.supabase.from('organization_team_grants').select('team_id')
     .eq('organization_id',orgId).eq('user_id',viewerId).eq('can_view',true),
 ]);
 const memberIds=[...new Set((members.data??[]).map(m=>m.team_id))];
 const names=members.error||!memberIds.length?null:
   await team.supabase.from('organization_teams').select('name')
      .eq('organization_id',orgId).in('id',memberIds);
 const ownTeamNames=members.error||names?.error?null:(names?.data??[]).map(t=>t.name).sort();
 const validRows=new Map(insight.rows.map(row=>[row.user_id,row]));
 const authorized:LeadershipPerson[]=team.people.filter(p=>p.user_id!==viewerId&&validRows.has(p.user_id)).map(p=>{
  const row=validRows.get(p.user_id)!;
  return {user_id:p.user_id,display_name:p.display_name,reports_to:p.reports_to,
    role:p.role,percent:row.percent,total:row.total,completed:row.completed};
 });
 return {
  own:personal?{user_id:personal.user_id,display_name:personal.display_name,
    role:personal.role,reports_to:personal.reports_to,
    percent:personal.percent,total:personal.total,completed:personal.completed}:null,
  supervisorName:supervisor?.display_name??null,
  reportsToSomeone:Boolean(supervisorId),
  ownTeamNames,
  hierarchy:leadershipProgress({
    viewerId,viewerRole:team.own.role,people:authorized,
    teams:insight.teams,memberships:insight.teamMemberships,
    delegatedTeamIds:grants.error?[]:(grants.data??[]).map(g=>g.team_id),
  }),
 };
}
