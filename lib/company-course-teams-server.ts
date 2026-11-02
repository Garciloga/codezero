import 'server-only';
import {controllablePeerTeams} from './team-peer-visibility-server';
import {organizationView} from './organization-server';
import type {trainingPlanContext} from './training-plans-server';
type Context=NonNullable<Awaited<ReturnType<typeof trainingPlanContext>>>;
/** A team leader may only see team choices within their authorized oversight scope.
 * Final recipient eligibility is always checked separately by company_course_assign RPC.
 */
export async function companyCourseTeamOptions(context:Context,org:string){
 // trainingPlanContext narrows people to label/ID pairs. Recover the full RLS-scoped
 // organization view required by controllablePeerTeams; never fabricate a cast.
 const fullView=await organizationView(org,['owner','admin','manager','supervisor']);
 if(!fullView||fullView.user.id!==context.user.id)return [];
 const scoped=await controllablePeerTeams(fullView,org);
 if(!scoped.length)return [];
 const ids=scoped.map(t=>t.id);
 // Never load unrestricted organization team names through the service client.
 const {data,error}=await context.admin.from('organization_team_members')
  .select('team_id,user_id').eq('organization_id',org).in('team_id',ids).limit(5000);
 if(error)throw Error('COMPANY_TEAM_OPTIONS_UNAVAILABLE');
 if(context.own.role==='owner'||context.own.role==='admin')return scoped.map(({id,name})=>({id,name}));
 const visible=new Set(context.people.map(p=>p.user_id));
 const membersByTeam=new Map<string,string[]>();
 for(const member of data??[])membersByTeam.set(member.team_id,[...(membersByTeam.get(member.team_id)??[]),member.user_id]);
 // Avoid showing a selectable group that contains people outside the manager's scope.
 return scoped.filter(t=>{
  const members=membersByTeam.get(t.id)??[];
  return members.length>0&&members.every(id=>visible.has(id)||id===context.user.id);
 }).map(({id,name})=>({id,name}));
}
