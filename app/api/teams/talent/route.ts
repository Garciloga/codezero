import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {newToken,parseConnectorForm,passportDays,tokenHash} from '../../../../lib/passport-connect';
import {parseLocal,parseProjectForm,parseRequirementForm,parseSessionForm,talentCoreEnabled,talentError} from '../../../../lib/talent-core';

const SECTIONS:Record<string,string>={compliance:'compliance',schedule:'schedule',projects:'projects',passport:'passport',connect:'connect',calendar:'schedule'};
const opt=(v:FormDataEntryValue|null)=>{const s=String(v??'');return isUuid(s)?s:null;};
/** RV-3 (EXP-ENT-03/04/05): compliance, training schedule and internal projects. Rules are enforced again in SQL. */
export async function POST(req:Request){
 if(!workspaceEnabled()||!talentCoreEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('talent:'+session.user.id,60,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,20000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),action=String(form.get('action')??''),section=SECTIONS[action.split('.')[0]];
 if(!isUuid(org)||!section)return new Response(null,{status:400});
 const admin=createAdminSupabase(),actor=session.user.id;
 const back=(p:Record<string,string>)=>{const u=new URL(`/teams/${org}/${section}`,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 const run=async(fn:string,args:Record<string,unknown>)=>{const {error}=await admin.rpc(fn,{p_org:org,p_actor:actor,...args});return error?back({error:talentError(error)}):back({done:action});};
 const id=(k:string)=>opt(form.get(k));

 switch(action){
  case 'compliance.define':{
   const x=parseRequirementForm({name:form.get('name'),norm:form.get('norm_label'),credential:form.get('credential_id'),roles:form.getAll('role'),job_title:form.get('job_title'),grace:form.get('grace_days')});
   if(!x||!isUuid(x.credential))return back({error:'INVALID_INPUT'});
   return run('define_compliance_requirement',{p_name:x.name,p_norm:x.norm,p_credential:x.credential,p_roles:x.roles,p_job_title:x.job_title,p_grace:x.grace});
  }
  case 'compliance.toggle':{const r=id('requirement_id');if(!r)return new Response(null,{status:400});return run('set_compliance_requirement_active',{p_requirement:r,p_active:form.get('active')==='1'});}
  case 'schedule.create':{
   const x=parseSessionForm({title:form.get('title'),starts:form.get('starts_at'),ends:form.get('ends_at'),tz:form.get('tz'),capacity:form.get('capacity'),location:form.get('location')});
   if(!x)return back({error:'INVALID_INPUT'});
   const activity=Number(form.get('activity_id')||0);
   return run('schedule_training_session',{p_title:x.title,p_activity:Number.isSafeInteger(activity)&&activity>0?activity:null,p_facilitator:id('facilitator_id'),p_starts:x.starts,p_ends:x.ends,p_location:x.location,p_capacity:x.capacity});
  }
  case 'schedule.move':case 'schedule.cancel':{
   const s=id('session_id');if(!s)return new Response(null,{status:400});
   if(action==='schedule.cancel')return run('reschedule_training_session',{p_session:s,p_starts:null,p_ends:null,p_cancel:true});
   const tz=Number(form.get('tz')),starts=parseLocal(form.get('starts_at'),tz),ends=parseLocal(form.get('ends_at'),tz);
   if(!starts||!ends||Date.parse(ends)<=Date.parse(starts)||Date.parse(ends)-Date.parse(starts)>12*3600000)return back({error:'INVALID_INPUT'});
   return run('reschedule_training_session',{p_session:s,p_starts:starts,p_ends:ends,p_cancel:false});
  }
  case 'schedule.enroll':{const s=id('session_id'),u=id('user_id');if(!s||!u)return new Response(null,{status:400});return run('enroll_training_session',{p_session:s,p_user:u});}
  case 'schedule.status':{
   const s=id('session_id'),u=id('user_id'),st=String(form.get('status')??'');
   if(!s||!u||!['attended','absent','withdrawn'].includes(st))return new Response(null,{status:400});
   return run('set_training_enrollment_status',{p_session:s,p_user:u,p_status:st});
  }
  case 'schedule.unavailable':{
   const remove=id('remove_id');
   if(remove)return run('declare_training_unavailability',{p_starts:null,p_ends:null,p_note:null,p_remove:remove});
   const tz=Number(form.get('tz')),starts=parseLocal(form.get('starts_at'),tz),ends=parseLocal(form.get('ends_at'),tz),note=String(form.get('note')??'').trim().slice(0,200);
   if(!starts||!ends||Date.parse(ends)<=Date.parse(starts)||Date.parse(ends)-Date.parse(starts)>60*86400000)return back({error:'INVALID_INPUT'});
   return run('declare_training_unavailability',{p_starts:starts,p_ends:ends,p_note:note||null,p_remove:null});
  }
  case 'projects.create':{
   const x=parseProjectForm({title:form.get('title'),summary:form.get('summary'),skills:form.get('skills'),slots:form.get('slots'),hours:form.get('hours_per_week')});
   if(!x)return back({error:'INVALID_INPUT'});
   return run('create_internal_project',{p_title:x.title,p_summary:x.summary,p_skills:x.skills,p_slots:x.slots,p_hours:x.hours});
  }
  case 'projects.status':{const p=id('project_id'),st=String(form.get('status')??'');if(!p)return new Response(null,{status:400});return run('set_internal_project_status',{p_project:p,p_status:st});}
  case 'projects.apply':{
   const p=id('project_id'),m=String(form.get('motivation')??'').trim();if(!p)return new Response(null,{status:400});
   if(m.length<20||m.length>1000)return back({error:'NOTE_REQUIRED'});
   return run('apply_internal_project',{p_project:p,p_motivation:m});
  }
  case 'projects.participation':{
   const p=id('project_id'),u=id('user_id'),step=String(form.get('step')??'');
   if(!p||!u||!['accept','decline','withdraw','evidence','evaluate'].includes(step))return new Response(null,{status:400});
   const text=String(form.get('text')??'').trim().slice(0,2000),ev=String(form.get('evaluation')??'');
   return run('update_internal_participation',{p_project:p,p_user:u,p_action:step,p_text:text||null,p_evaluation:ev||null});
  }
  case 'passport.create':{
   const title=String(form.get('title')??'').trim(),days=passportDays(form.get('days'));
   const awards=form.getAll('award_id').map(String).filter(isUuid),projects=form.getAll('project_id').map(String).filter(isUuid);
   if(title.length<3||title.length>120||!days||!awards.length&&!projects.length||awards.length>50||projects.length>50)return back({error:'INVALID_INPUT'});
   const token=newToken();
   const {error}=await admin.rpc('create_skill_passport',{p_org:org,p_user:actor,p_hash:tokenHash(token),p_title:title,p_awards:awards,p_projects:projects,p_days:days});
   return error?back({error:talentError(error)}):back({done:action,link:token});
  }
  case 'passport.revoke':{const id2=id('passport_id');if(!id2)return new Response(null,{status:400});const {error}=await admin.rpc('revoke_skill_passport',{p_org:org,p_user:actor,p_passport:id2});return error?back({error:talentError(error)}):back({done:action});}
  case 'connect.define':{
   const x=parseConnectorForm({provider:form.get('provider'),label:form.get('label'),url:form.get('webhook_url'),events:form.getAll('event')});
   if(!x||form.get('consent')!=='1')return back({error:'INVALID_INPUT'});
   return run('define_connector',{p_provider:x.provider,p_label:x.label,p_url:x.url,p_events:x.events});
  }
  case 'connect.revoke':{const c=id('connector_id');if(!c)return new Response(null,{status:400});return run('revoke_connector',{p_connector:c});}
  case 'calendar.rotate':case 'calendar.revoke':{
   const token=action==='calendar.rotate'?newToken():null;
   const {error}=await admin.rpc('rotate_calendar_feed',{p_org:org,p_user:actor,p_hash:token?tokenHash(token):null});
   return error?back({error:talentError(error)}):back(token?{done:action,feed:token}:{done:action});
  }
 }
 return new Response(null,{status:400});
}
