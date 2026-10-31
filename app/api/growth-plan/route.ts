import {randomUUID} from 'node:crypto';
import {workspaceUser} from '../../../lib/workspace-server';
import {createAdminSupabase} from '../../../lib/admin';
import {createServerSupabase} from '../../../lib/supabase-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../lib/workspace-sandbox';
import {boundedForm} from '../../../lib/bounded-form';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {readTrainingPerson} from '../../../lib/role-training-reader';
import {trainingPlanContext} from '../../../lib/training-plans-server';
import {eligibleDevelopmentOffers,selectedDevelopmentGoals} from '../../../lib/growth-suite/development-offers';

const ERRORS=['FORBIDDEN','INVALID_PLAN','INVALID_GOAL','INVALID_ACTIVITY','INVALID_REINFORCEMENT','PLAN_CONFLICT','INVALID_TARGET'];
/** Manager proposals and employee consent are separate actions.
 * Authorization is checked in session-scoped readers AND inside SQL RPCs.
 */
export async function POST(req:Request){
 if(!workspaceEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('growth-plan:'+session.user.id,20,600);
 if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,12000).catch(()=>null);
 if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??'');
 if(!isUuid(org))return new Response(null,{status:400});
 const action=String(form.get('action')??'');
 const back=(actor:'manager'|'employee',p:Record<string,string>)=>{
  const url=new URL(actor==='manager'?'/teams/'+org+'/growth-plan':'/plan-90',req.url);
  if(actor==='employee')url.searchParams.set('organization_id',org);
  for(const [k,v] of Object.entries(p))url.searchParams.set(k,v);
  return Response.redirect(url,303);
 };
 const done=(error:{message?:string}|null,who:'manager'|'employee',label:string)=>
  error?back(who,{error:ERRORS.find(k=>error.message?.includes(k))??'SAVE_FAILED'}):back(who,{done:label});
 if(action==='propose'){
  if(String(form.get('confirm_assign')??'')!=='yes')return back('manager',{error:'CONFIRM_REQUIRED'});
  const subject=String(form.get('target')??'');
  const due=String(form.get('due')??'');
  const selected=form.getAll('goal').map(String);
  const dueMs=Date.parse(due+'T12:00:00Z');
  if(!isUuid(subject)||subject===session.user.id||!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(dueMs)||
   dueMs<=Date.now()+86400000||dueMs>Date.now()+366*86400000)return back('manager',{error:'INVALID_PLAN'});
  const manager=await trainingPlanContext(org);
  if(!manager||manager.user.id!==session.user.id||!manager.people.some(p=>p.user_id===subject))
   return new Response(null,{status:403});
  let person:Awaited<ReturnType<typeof readTrainingPerson>>=null;
  try{person=await readTrainingPerson(session,subject,org);}catch{return back('manager',{error:'EVIDENCE_UNAVAILABLE'});}
  if(!person)return back('manager',{error:'EVIDENCE_UNAVAILABLE'});
  const offers=eligibleDevelopmentOffers(person.summary.competencies,manager.catalog,person.profile);
  const goals=selectedDevelopmentGoals(offers,selected);
  if(!goals)return back('manager',{error:'INVALID_GOAL'});
  const before={source:'reviewed_competencies',as_of:new Date().toISOString(),
   levels:goals.map(g=>({key:g.key,level:g.baseline,count:person!.summary.competencies.find(s=>s.key===g.key)?.count??0}))};
  const {error}=await createAdminSupabase().rpc('propose_learning_development_plan',{
   p_actor:session.user.id,p_org:org,p_user:subject,p_id:randomUUID(),p_goals:goals,
   p_due:new Date(dueMs).toISOString(),p_before:before});
  return done(error,'manager','proposed');
 }
 if(action==='accept'||action==='comment'){
  const planId=String(form.get('plan_id')??''),revision=Number(form.get('revision'));
  const comment=String(form.get('comment')??'').trim();
  if(!isUuid(planId)||!Number.isSafeInteger(revision)||revision<1||
   comment.length>2000||(action==='comment'&&comment.length<1))return back('employee',{error:'INVALID_PLAN'});
  // Require a current, session RLS-visible record before invoking privileged SQL.
  const supabase=await createServerSupabase();
  const {data,error:readError}=await supabase.from('learning_development_plans')
   .select('id,revision,organization_id,user_id').eq('id',planId)
   .eq('organization_id',org).eq('user_id',session.user.id).maybeSingle();
  if(readError||!data)return new Response(null,{status:403});
  if(data.revision!==revision)return back('employee',{error:'PLAN_CONFLICT'});
  const {error}=await createAdminSupabase().rpc('respond_learning_development_plan',{
   p_actor:session.user.id,p_id:planId,p_revision:revision,p_action:action,p_comment:comment});
  return done(error,'employee',action);
 }
 return new Response(null,{status:400});
}
