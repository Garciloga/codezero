import {operationsEnabled} from '../../../../../lib/operations-feature';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireAdmin,createAdminSupabase} from '../../../../../lib/admin';
import {supportSession} from '../../../../../lib/support-session';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../lib/bounded-form';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {CRM_LOST_REASONS,isCrmStage,crmCanMove,type CrmStage} from '../../../../../lib/crm';
import {evaluateCustomerAdoption,type CustomerUsageSnapshot} from '../../../../../lib/crm-customer-adoption';
import {evaluateCustomerSupport,type CustomerSupportSnapshot} from '../../../../../lib/crm-customer-support';
import {evaluateCustomerPulse,type CustomerPulseSnapshot} from '../../../../../lib/crm-customer-pulse';
import {customerCommercialSummary,type CustomerContract} from '../../../../../lib/crm-customer-commercial';
import {customerSuccessPriorities} from '../../../../../lib/crm-customer-success-priorities';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const dateOk=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 !Number.isNaN(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
export async function POST(req:Request){
 if(!operationsEnabled())return new Response(null,{status:404});
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const {data:{user}}=await getServerUser();
 if(!user||await supportSession())return new Response(null,{status:403});
 try{if((await requireAdmin(user.id)).role!=='owner')return new Response(null,{status:403});}
 catch{return new Response(null,{status:403});}
 const rate=await consumeRateLimit('owner-crm-actions:'+user.id,60,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,6000).catch(()=>null);
 if(!form)return new Response(null,{status:400});
 const value=(key:string)=>String(form.get(key)??'').trim();
 const id=value('account_id'),action=value('action');
 if(!uuid.test(id))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data:account,error:readError}=await admin.from('crm_accounts')
 .select('id,name,source,stage,organization_id').eq('id',id).maybeSingle();
 if(readError)return new Response(null,{status:503});
 if(!account||!isCrmStage(account.stage))return new Response(null,{status:404});
 let error:unknown=null;
 if(action==='note'){
  const body=value('body'),next=value('next_step'),when=value('next_step_at');
  if(body.length>2000||next.length>300||(!body&&!next)||when&&!dateOk(when))return new Response(null,{status:400});
  if(account.stage==='lost')return new Response(null,{status:409});
  if(account.stage==='won'){
   // Closed deals remain immutable; post-sale notes are separate auditable activities.
   if(!body||next||when)return new Response(null,{status:400});
   const result=await admin.from('crm_activities').insert({
    account_id:id,actor_id:user.id,kind:'note',body,metadata:{source:'customer360',kind:'post_sale_note'},
   });
   error=result.error;
  }else{
   const result=await admin.rpc('crm_add_note',{
    p_actor:user.id,p_account:id,p_body:body,
    p_next_step:next||null,p_next_at:when?new Date(when+'T12:00:00Z').toISOString():null,
   });
   error=result.error;
  }
 }else if(action==='customer_contact'){
  if(account.stage!=='won')return new Response(null,{status:409});
  const contactId=value('contact_id');
  const name=value('full_name'),email=value('email').toLowerCase(),phone=value('phone');
  const jobTitle=value('job_title');
  const validRoles=['primary','champion','decision_maker','billing','technical','administrator'];
  const roles=[...new Set(form.getAll('role').map(String))];
  if((contactId&&!uuid.test(contactId))||name.length<2||name.length>120||jobTitle.length>120||
     ((!contactId||email)&&!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email))||
     (phone&&(!/^\+?[0-9 ()-]{7,25}$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15))||
     roles.some(r=>!validRoles.includes(r)))return new Response(null,{status:400});
  let selectedContact=contactId;
  if(selectedContact){
   const existing=await admin.from('crm_contacts').select('email,phone')
    .eq('id',selectedContact).eq('account_id',id).maybeSingle();
   if(existing.error||!existing.data)return new Response(null,{status:404});
   // Roles and title may change; canonical CRM contact email and phone need their own identity flow.
   if((existing.data.email??'').toLowerCase()!==email||(existing.data.phone??'')!==phone)
    return new Response(null,{status:409});
  }
  if(!selectedContact){
   // Use the existing canonical identity resolver: no duplicate account on conversion.
   const registration=await admin.rpc('crm_register_prospect',{
    p_actor:user.id,p_name:account.name,p_source:account.source,
    p_contact_name:name,p_contact_email:email,p_contact_phone:phone,
    p_seats:null,p_cents:null,p_next_step:null,p_next_at:null,
    p_identity_source:null,p_external_ref:null,
   });
   if(registration.error)return new Response(null,{status:409});
   if(registration.data?.account_id!==id||registration.data?.archived)return new Response(null,{status:409});
   const found=await admin.from('crm_contacts').select('id')
    .eq('account_id',id).eq('email',email).maybeSingle();
   if(found.error||!found.data)return new Response(null,{status:503});
   selectedContact=found.data.id;
  }
  const update=await admin.from('crm_contacts')
   .update({full_name:name,job_title:jobTitle||null,relationship_roles:roles})
   .eq('id',selectedContact).eq('account_id',id).select('id').maybeSingle();
  if(update.error||!update.data)return new Response(null,{status:409});
  const log=await admin.from('crm_activities').insert({
   account_id:id,actor_id:user.id,kind:'note',body:'Contacto empresarial actualizado',
   metadata:{source:'customer360',action:'contact_updated',contact_id:selectedContact},
  });
  error=log.error;
 }else if(action==='customer_task_add'){
  if(account.stage!=='won')return new Response(null,{status:409});
  const title=value('title'),due=value('due_on');
  if(title.length<2||title.length>250||(due&&!dateOk(due)))return new Response(null,{status:400});
  const created=await admin.from('crm_customer_tasks')
   .insert({account_id:id,title,due_on:due||null,created_by:user.id})
   .select('id').single();
  if(created.error||!created.data){error=created.error??new Error('TASK_NOT_CREATED');}
  else{
   const log=await admin.from('crm_activities').insert({
    account_id:id,actor_id:user.id,kind:'note',body:'Acción de Customer Success creada: '+title,
    metadata:{source:'customer360',action:'task_created',task_id:created.data.id},
   });error=log.error;
  }
 }else if(action==='customer_onboarding_plan'){
  if(account.stage!=='won')return new Response(null,{status:409});
  // The SQL function enforces an owner/staff actor and unique account milestones.
  const planned=await admin.rpc('crm_create_onboarding_plan',{p_account:id,p_actor:user.id});
  if(planned.error)return new Response(null,{status:409});
  const created=Number(planned.data?.created??0);
  if(!Number.isInteger(created)||created<0||created>4)return new Response(null,{status:503});
  if(created>0){
   const log=await admin.from('crm_activities').insert({
    account_id:id,actor_id:user.id,kind:'note',
    body:'Plan de onboarding Customer Success 7/30/60/90 creado',
    metadata:{source:'customer360',action:'onboarding_plan_created',milestones_created:created},
   });
   error=log.error;
  }
 }else if(action==='customer_support_link'){
  if(account.stage!=='won')return new Response(null,{status:409});
  const ticket=Number(value('ticket_id'));
  if(!Number.isSafeInteger(ticket)||ticket<=0||value('confirm_link')!=='yes')
   return new Response(null,{status:400});
  // DB independently enforces owner, a unique verified tenant membership,
  // excluded sensitive categories and one account per ticket.
  const linked=await admin.rpc('crm_link_customer_support_ticket',{
   p_account:id,p_ticket:ticket,p_actor:user.id,
  });
  if(linked.error)return new Response(null,{status:409});
 }else if(action==='customer_success_draft_capture'){
  if(account.stage!=='won'||!account.organization_id)return new Response(null,{status:409});
  const key=value('signal_key');
  if(!/^[a-z_]{4,50}$/.test(key))return new Response(null,{status:400});
  // Recalculate from fresh server-side evidence; never trust priority/title/reason in the form.
  const org=account.organization_id;
  const [usage,support,pulse,contract,seats,enabled,tasks]=await Promise.all([
   admin.rpc('crm_customer_usage_snapshot',{p_account:id}),
   admin.rpc('crm_customer_support_summary',{p_account:id}),
   admin.rpc('crm_customer_pulse_summary',{p_account:id}),
   admin.from('organization_contracts').select('plan_name,seat_limit,active,valid_until').eq('organization_id',org).maybeSingle(),
   admin.from('organization_memberships').select('*',{count:'exact',head:true}).eq('organization_id',org),
   admin.from('organization_memberships').select('*',{count:'exact',head:true}).eq('organization_id',org).eq('active',true),
   admin.from('crm_customer_tasks').select('milestone_key,status').eq('account_id',id).limit(101),
  ]);
  if(usage.error||support.error||pulse.error||contract.error||seats.error||enabled.error||tasks.error)
   return new Response(null,{status:503});
  const milestones=(tasks.data??[]).filter(t=>t.milestone_key);
  const commercial=customerCommercialSummary({
   contract:contract.data as CustomerContract|null,
   assignedSeats:seats.count,enabledMembers:enabled.count,
   entitlements:[],subscriptions:[],receipts:[],
  });
  const suggestions=customerSuccessPriorities({
   adoption:evaluateCustomerAdoption((usage.data??null) as CustomerUsageSnapshot|null),
   support:evaluateCustomerSupport((support.data??null) as CustomerSupportSnapshot|null),
   commercial,
   pulse:evaluateCustomerPulse((pulse.data??null) as CustomerPulseSnapshot|null),
   onboarding:{
    established:milestones.length,completed:milestones.filter(t=>t.status==='done').length,
    partial:(tasks.data?.length??0)>100,
   },
  });
  const candidate=suggestions.find(s=>s.key===key);
  if(!candidate)return new Response(null,{status:409});
  const captured=await admin.rpc('crm_capture_customer_success_draft',{
   p_account:id,p_actor:user.id,p_key:candidate.key,p_priority:candidate.priority,
   p_title:candidate.title,p_reason:candidate.reason,
  });
  if(captured.error)return new Response(null,{status:409});
 }else if(action==='customer_success_draft_archive'){
  if(account.stage!=='won'||!account.organization_id)return new Response(null,{status:409});
  const draftId=value('draft_id');
  if(!uuid.test(draftId))return new Response(null,{status:400});
  const archived=await admin.rpc('crm_archive_customer_success_draft',{
   p_account:id,p_actor:user.id,p_draft:draftId,
  });
  if(archived.error)return new Response(null,{status:409});
 }else if(action==='customer_task_complete'){
  if(account.stage!=='won')return new Response(null,{status:409});
  const taskId=value('task_id');
  if(!uuid.test(taskId))return new Response(null,{status:400});
  const completed=await admin.from('crm_customer_tasks').update({
   status:'done',completed_by:user.id,completed_at:new Date().toISOString(),
  }).eq('id',taskId).eq('account_id',id).eq('status','open').select('id,title').maybeSingle();
  if(completed.error||!completed.data)return new Response(null,{status:409});
  const log=await admin.from('crm_activities').insert({
   account_id:id,actor_id:user.id,kind:'note',body:'Acción completada: '+completed.data.title,
   metadata:{source:'customer360',action:'task_completed',task_id:taskId},
  });error=log.error;
 }else if(action==='move'){
  const stage=value('stage'),reason=value('lost_reason'),organization=value('organization_id'),note=value('note');
  if(!isCrmStage(stage)||!crmCanMove(account.stage as CrmStage,stage)||
     note.length>2000||(stage==='lost'&&!(CRM_LOST_REASONS as readonly string[]).includes(reason))||
     organization&&!uuid.test(organization))return new Response(null,{status:400});
  const result=await admin.rpc('crm_move_stage',{
   p_actor:user.id,p_account:id,p_stage:stage,
   p_lost_reason:stage==='lost'?reason:null,
   p_organization:stage==='won'&&organization?organization:null,
   p_note:note,
  });
  error=result.error;
 }else return new Response(null,{status:400});
 const url=new URL('/admin/direccion/clientes/'+id,req.url);
 url.searchParams.set('result',error?'failed':'saved');
 return Response.redirect(url,303);
}
