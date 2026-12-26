import 'server-only';
import type {OrganizationCommand} from './organization-command';
import type {DevelopmentPanel} from './enterprise-development-operations';
import type {requireOrganization} from './organization-server';
import {activeMentoringPair,type MentoringPair} from './growth-suite/mentoring-sessions';
import {trainingPlanContext} from './training-plans-server';

type Session=Awaited<ReturnType<typeof requireOrganization>>;
/** Read-only server projection; all meeting and mentoring rows pass through the
 * current viewer's RLS client. Write endpoints recheck membership, hierarchy,
 * mutually accepted pairs and revision. */
export async function enterpriseDevelopmentPanel(org:string,session:Session,command:OrganizationCommand,growth:boolean):Promise<DevelopmentPanel>{
 const viewer=session.user.id;
 const allowed=new Set(command.people.filter(p=>p.href&&p.href.startsWith('/teams/'+encodeURIComponent(org)+'/person/')&&!p.cycle).map(p=>p.id));
 const candidates=command.people.filter(p=>p.parentId===viewer&&allowed.has(p.id)&&p.id!==viewer)
  .map(p=>({id:p.id,name:p.name})).slice(0,100);
 const result:DevelopmentPanel={
  viewerId:viewer,meetings:null,meetingCandidates:candidates,
  mentorPairs:null,sessions:null,planPeople:null,activities:null,plans:null,
  today:new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'}),
 };
 if(growth){
  const [meetings,pairs,sessions]=await Promise.all([
   session.supabase.from('suite_one_on_ones')
    .select('id,employee_id,manager_id,starts_at,status,meeting_url,agenda,revision')
    .eq('organization_id',org).order('starts_at',{ascending:false}).limit(20),
   session.supabase.from('mentoring_pairs')
    .select('id,organization_id,mentor_id,mentee_id,mentor_accepted_at,mentee_accepted_at,ended_at')
    .eq('organization_id',org).or('mentor_id.eq.'+viewer+',mentee_id.eq.'+viewer).limit(100),
   session.supabase.from('suite_mentoring_sessions')
    .select('id,pair_id,scheduled_at,state,agenda,revision')
    .eq('organization_id',org).order('scheduled_at',{ascending:false}).limit(30),
  ]);
  if(!meetings.error)result.meetings=(meetings.data??[]).filter(m=>m.employee_id===viewer||m.manager_id===viewer);
  if(!pairs.error){
   const active=(pairs.data??[] as MentoringPair[]).filter(p=>activeMentoringPair(p,viewer,org));
   const activeIds=new Set(active.map(p=>p.id));
   result.mentorPairs=active.map(p=>{
    const peer=p.mentor_id===viewer?p.mentee_id:p.mentor_id;
    const name=command.people.find(x=>x.id===peer&&allowed.has(x.id))?.name??'Participante de mi mentoría';
    return {id:p.id,label:name};
   }).slice(0,50);
   if(!sessions.error)result.sessions=(sessions.data??[]).filter(row=>activeIds.has(row.pair_id)).slice(0,12);
  }
 }
 try{
  const c=await trainingPlanContext(org);
  if(c){
   result.planPeople=c.people.filter(p=>allowed.has(p.user_id)).map(p=>({id:p.user_id,name:p.name})).slice(0,100);
   result.activities=c.catalog.filter(a=>Number.isSafeInteger(a.id)&&a.id>0)
    .map(a=>({id:a.id,title:a.title})).slice(0,250);
   const plans=await session.supabase.from('training_plans').select('id,name,due_date,state')
    .eq('organization_id',org).eq('owner_id',viewer).order('due_date',{ascending:true}).limit(12);
   if(!plans.error)result.plans=plans.data??[];
  }
 }catch{ /* fail closed: never invent a plan when the RLS source is unavailable */ }
 return result;
}
