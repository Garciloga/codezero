import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {ecosystemEnabled,errorCode,itemFieldsFromForm,moduleInfo,scoreRubric,type ModuleKey,type RubricCriterion} from '../../../../lib/eco/ecosystem';
import {STARTER_CONTENT} from '../../../../lib/eco/starter-content';
import {deliverCompanyInvitation} from '../../../../lib/company-invitation-delivery';

/**
 * Academia 360°: una sola entrada de mutaciones para los diez módulos del Prompt 1.
 * El servidor valida forma y origen; cada función SQL vuelve a autorizar al actor, plan y flag.
 */
export async function POST(req:Request){
 if(!workspaceEnabled()||!ecosystemEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('eco:'+session.user.id,180,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,250000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const get=(k:string)=>{const v=form.get(k);return typeof v==='string'?v:undefined;};
 const org=get('organization_id')??'',action=get('action')??'',module=(get('module')??'') as ModuleKey,item=get('item_id')??'';
 if(!isUuid(org)||(item&&!isUuid(item))||(module&&!moduleInfo(module)))return new Response(null,{status:400});
 const admin=createAdminSupabase(),actor=session.user.id,base='/teams/'+org+'/eco';
 const back=(path:string,p:Record<string,string>)=>{const u=new URL(path,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 const viewOrg=get('view_org')??'';
 // Comunidades de la red: la persona vuelve a la vista de red de su propia organización.
 const home=isUuid(viewOrg)&&module==='guilds'&&item?`/teams/${viewOrg}/eco/network/${item}`:item&&module?`${base}/${module}/${item}`:module?`${base}/${module}`:base;
 const rpc=async(fn:string,args:Record<string,unknown>,ok:Record<string,string>,path=home)=>{
  const {data,error}=await admin.rpc(fn,args);
  return error?back(path,{error:errorCode(error.message)}):back(typeof ok.to==='string'?ok.to.replace(':id',String(data)):path,{done:ok.done??action,...(ok.result?{result:String(data)}:{})});
 };
 switch(action){
  case 'set_module':{
   const enabled=get('enabled')==='1';if(!module)return new Response(null,{status:400});
   return rpc('eco_set_module',{p_org:org,p_actor:actor,p_module:module,p_enabled:enabled},{done:enabled?'enabled':'disabled'},base+'/settings');
  }
  case 'save':{
   const kind=get('kind')??'';const fields=itemFieldsFromForm(module,kind,get);
   const editPath=item?`${base}/${module}/${item}?edit=1`:`${base}/${module}?new=${encodeURIComponent(kind)}`;
   if(!fields)return back(editPath,{error:'INVALID_ITEM'});
   return rpc('eco_save_item',{p_org:org,p_actor:actor,p_item:item||null,p_module:module,p_kind:kind,p_fields:fields},{done:'save',to:`${base}/${module}/:id`},editPath);
  }
  case 'submit':case 'approve':case 'reject':case 'publish':case 'retire':
   if(!item)return new Response(null,{status:400});
   return rpc('eco_transition_item',{p_org:org,p_actor:actor,p_item:item,p_action:action},{done:action});
  case 'assign':{
   const kind=get('target_kind')??'',target=get('target')??'',due=get('due_on')??'';
   if(!item||!['user','team','position'].includes(kind)||!target||target.length>120||((kind==='user'||kind==='team')&&!isUuid(target))||(due&&!/^\d{4}-\d{2}-\d{2}$/.test(due)))return back(home,{error:'INVALID_TARGET'});
   return rpc('eco_assign',{p_org:org,p_actor:actor,p_item:item,p_target_kind:kind,p_target:target,p_due:due||null},{done:'assign',result:'1'});
  }
  case 'progress':{
   const status=get('status')==='completed'?'completed':'in_progress';if(!item)return new Response(null,{status:400});
   const answer=(get('answer')??'').slice(0,8000);
   return rpc('eco_record_progress',{p_org:org,p_actor:actor,p_item:item,p_status:status,p_score:null,p_answers:answer?{text:answer}:{},p_source:'online',p_op:null},{done:'progress',result:'1'});
  }
  case 'grade':{
   // Calificación humana con rúbrica: solo responsables; eco_grade vuelve a exigir eco_can_manage y prohíbe calificarse.
   const learner=get('user_id')??'';if(!item||!isUuid(learner))return new Response(null,{status:400});
   const {data:it}=await admin.from('eco_items').select('content').eq('id',item).eq('organization_id',org).maybeSingle();
   const rubric=((it?.content as {rubric?:RubricCriterion[]})?.rubric)??[];
   const points=rubric.map((_,i)=>Number(get('p'+i)));const s=scoreRubric(rubric,points);if(!s)return back(home,{error:'INVALID_ITEM'});
   return rpc('eco_grade',{p_org:org,p_actor:actor,p_item:item,p_user:learner,p_score:s.percent,p_points:points},{done:'grade'});
  }
  case 'pulse_review':{
   const quality=Number(get('quality'));if(!item||!Number.isInteger(quality))return new Response(null,{status:400});
   return rpc('eco_pulse_review',{p_org:org,p_actor:actor,p_item:item,p_quality:quality},{done:'review',result:'1'},`${base}/pulse`);
  }
  case 'pulse_answer':{
   // La calidad se calcula en servidor comparando con la respuesta guardada; eco_pulse_review vuelve a verificar acceso.
   const option=Number(get('option'));if(!item||!Number.isInteger(option))return new Response(null,{status:400});
   const {data:it}=await admin.from('eco_items').select('content').eq('id',item).eq('organization_id',org).eq('module_key','pulse').maybeSingle();
   const correct=Number((it?.content as {answer?:number})?.answer??-1)===option;
   const {error}=await admin.rpc('eco_pulse_review',{p_org:org,p_actor:actor,p_item:item,p_quality:correct?5:2});
   return back(`${base}/pulse/${item}`,error?{error:errorCode(error.message)}:{done:'review',result:correct?'correct':'incorrect'});
  }
  case 'convert':{
   // Knowledge Hub → Studio: copia un artículo publicado como lección en borrador, conservando la relación.
   if(!item)return new Response(null,{status:400});
   const {data:it}=await admin.from('eco_items').select('title,summary,content,tags,competency_keys,state,module_key').eq('id',item).eq('organization_id',org).maybeSingle();
   if(!it||it.module_key!=='knowledge'||it.state!=='published')return back(home,{error:'NOT_FOUND'});
   return rpc('eco_save_item',{p_org:org,p_actor:actor,p_item:null,p_module:'studio',p_kind:'lesson',p_fields:{title:it.title,summary:it.summary,tags:it.tags,competency_keys:it.competency_keys,
    content:{body:(it.content as {body?:string})?.body??'',source_item:item}}},{done:'save',to:`${base}/studio/:id`});
  }
  case 'pulse_prefs':{
   const goal=Number(get('daily_goal')),hour=get('reminder_hour')?Number(get('reminder_hour')):null;
   if(!Number.isInteger(goal)||goal<1||goal>20||(hour!==null&&(!Number.isInteger(hour)||hour<0||hour>23)))return back(`${base}/pulse`,{error:'INVALID_ITEM'});
   return rpc('eco_pulse_set_preferences',{p_actor:actor,p_goal:goal,p_hour:hour,p_email:get('email_reminder')==='on'},{done:'prefs'},`${base}/pulse`);
  }
  case 'register':case 'cancel':
   if(!item)return new Response(null,{status:400});
   return rpc('eco_session_register',{p_org:org,p_actor:actor,p_item:item,p_action:action},{done:action,result:'1'});
  case 'attendance':{
   const learner=get('user_id')??'';if(!item||!isUuid(learner))return new Response(null,{status:400});
   return rpc('eco_session_attendance',{p_org:org,p_actor:actor,p_item:item,p_user:learner,p_attended:get('attended')==='1'},{done:'attendance'});
  }
  case 'portal_member':{
   const learner=get('user_id')??'',cohort=get('cohort_id')??'';if(!item||!isUuid(learner)||(cohort&&!isUuid(cohort)))return new Response(null,{status:400});
   return rpc('eco_portal_member',{p_org:org,p_actor:actor,p_portal:item,p_user:learner,p_cohort:cohort||null,p_remove:get('remove')==='1'},{done:'portal'});
  }
  case 'launch_start':{
   const learner=get('user_id')??'',mgr=get('manager_id')??'',start=get('start_on')??'';
   if(!item||!isUuid(learner)||(mgr&&!isUuid(mgr))||(start&&!/^\d{4}-\d{2}-\d{2}$/.test(start)))return back(home,{error:'INVALID_TARGET'});
   return rpc('eco_launch_start',{p_org:org,p_actor:actor,p_template:item,p_user:learner,p_manager:mgr||null,p_start:start||null},{done:'launch'},home);
  }
  case 'launch_task':{
   const task=get('task_id')??'',op=get('op')??'';if(!isUuid(task)||!['done','block','reopen'].includes(op))return new Response(null,{status:400});
   return rpc('eco_launch_task',{p_org:org,p_actor:actor,p_task:task,p_action:op,p_reason:(get('reason')??'').slice(0,500)||null},{done:'task'},`${base}/launchpad`);
  }
  case 'guild_join':case 'guild_leave':
   if(!item)return new Response(null,{status:400});
   return rpc('eco_guild_join',{p_org:org,p_actor:actor,p_guild:item,p_leave:action==='guild_leave'},{done:action});
  case 'guild_add':{
   const learner=get('user_id')??'';if(!item||!isUuid(learner))return new Response(null,{status:400});
   return rpc('eco_guild_add',{p_org:org,p_actor:actor,p_guild:item,p_user:learner,p_role:get('role')==='moderator'?'moderator':'member'},{done:'guild_add'});
  }
  case 'post':{
   const parent=get('parent_id')??'';if(!item||(parent&&!isUuid(parent)))return new Response(null,{status:400});
   const body=(get('body')??'').trim(),title=(get('title')??'').trim().slice(0,200),url=(get('resource_url')??'').trim();
   if(body.length<2||body.length>8000||(url&&!/^https:\/\/[A-Za-z0-9.-]+(\/[^\s<>"]*)?$/.test(url)))return back(home,{error:'INVALID_ITEM'});
   return rpc('eco_post',{p_org:org,p_actor:actor,p_guild:item,p_parent:parent||null,p_title:title||null,p_body:body,p_url:url||null},{done:'post'});
  }
  case 'report':case 'moderate':{
   const post=get('post_id')??'';if(!isUuid(post))return new Response(null,{status:400});
   return action==='report'
    ?rpc('eco_report_post',{p_org:org,p_actor:actor,p_post:post,p_reason:(get('reason')??'Reporte sin detalle').slice(0,500)},{done:'report'})
    :rpc('eco_moderate_post',{p_org:org,p_actor:actor,p_post:post,p_hide:get('hide')==='1'},{done:'moderate'});
  }
  case 'award_credential':{
   const learner=get('user_id')??'';if(!item||!isUuid(learner))return new Response(null,{status:400});
   return rpc('eco_award_course_credential',{p_org:org,p_actor:actor,p_course:item,p_user:learner},{done:'credential'});
  }
  case 'invite_partner':{
   const email=(get('email')??'').trim().toLowerCase(),cohort=get('cohort_id')??'';
   if(!item||!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email)||email.length>200||(cohort&&!isUuid(cohort)))return back(home,{error:'INVALID_TARGET'});
   const {data,error}=await admin.rpc('eco_invite_partner',{p_org:org,p_actor:actor,p_portal:item,p_email:email,p_cohort:cohort||null});
   if(error)return back(home,{error:errorCode(error.message)});
   const delivery=await deliverCompanyInvitation(String(data),actor).catch(()=>'failed');
   return back(home,{done:'invite',result:String(delivery)});
  }
  case 'auto_assign':
   if(!item)return new Response(null,{status:400});
   return rpc('eco_set_auto_assign',{p_org:org,p_actor:actor,p_item:item,p_on:get('on')==='1'},{done:'auto'});
  case 'offline_grant':
   if(!item)return new Response(null,{status:400});
   return rpc('eco_offline_grant',{p_org:org,p_actor:actor,p_item:item,p_days:14},{done:'offline'});
  case 'install_starter':{
   // Instala contenido inicial revisable como borradores (AI Readiness / Language Pro).
   const target=module==='language'?'language':'ai_readiness';let n=0;
   for(const s of STARTER_CONTENT.filter(x=>x.module===target)){
    const {error}=await admin.rpc('eco_save_item',{p_org:org,p_actor:actor,p_item:null,p_module:s.module,p_kind:s.kind,p_fields:{title:s.title,summary:s.summary,tags:s.tags,
     competency_keys:s.competency_keys,position_keys:s.position_keys,content:{body:s.body,rubric:s.rubric,...(s.language?{language:s.language}:{}),starter:true}}});
    if(error)return back(`${base}/${target}`,{error:errorCode(error.message)});n++;
   }
   return back(`${base}/${target}`,{done:'starter',result:String(n)});
  }
 }
 return new Response(null,{status:400});
}
