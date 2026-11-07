import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedForm} from '../../../../lib/bounded-form';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import {isCrmStage,parseCrmAccount,CRM_LOST_REASONS} from '../../../../lib/crm';
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();if(!staff||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('admin-crm:'+staff.user.id,120,3600);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,16000);}catch{return new Response(null,{status:413});}
 const text=(key:string)=>String(form.get(key)??'');
 const action=text('action'),admin=createAdminSupabase(),actor=staff.user.id;
 let result:{error:unknown}|null=null;
 if(action==='create'){
  const input=parseCrmAccount({name:text('name'),source:text('source'),contact_name:text('contact_name'),contact_email:text('contact_email'),contact_phone:text('contact_phone'),expected_seats:text('expected_seats'),expected_mxn:text('expected_mxn'),next_step:text('next_step'),next_step_at:text('next_step_at')});
  if(!input)return NextResponse.redirect(new URL('/admin/crm?result=invalid',req.url),303);
  const {data,error}=await admin.rpc('crm_register_prospect',{p_actor:actor,p_name:input.name,p_source:input.source,p_contact_name:input.contact_name,p_contact_email:input.contact_email,p_contact_phone:input.contact_phone,p_seats:input.expected_seats,p_cents:input.expected_mxn_cents,p_next_step:input.next_step,p_next_at:input.next_step_at,p_identity_source:null,p_external_ref:null});
  if(error||!data)return NextResponse.redirect(new URL('/admin/crm?view=cuentas&result=failed',req.url),303);
  const registration=data as {account_id:string;archived:boolean;created:boolean};
  const params=new URLSearchParams({view:'cuentas',archivo:registration.archived?'archivadas':'activas',account:registration.account_id,
    result:registration.created?'saved':registration.archived?'archived_match':'existing'});
  return NextResponse.redirect(new URL('/admin/crm?'+params.toString()+'#detalle',req.url),303);
 }else if(action==='archive_account'||action==='restore_account'){
  if(staff.profile.role!=='owner')return new Response(null,{status:403});
  const id=text('account_id');
  if(!isUuid(id))return new Response(null,{status:400});
  const archived=action==='archive_account';
  const {data,error}=await admin.rpc('crm_account_set_archived',{p_actor:actor,p_account:id,p_archived:archived});
  if(error||data!==true)return NextResponse.redirect(new URL('/admin/crm?view=cuentas&result=failed',req.url),303);
  const params=new URLSearchParams({view:'cuentas',archivo:archived?'archivadas':'activas',
    account:id,result:archived?'archived':'restored'});
  return NextResponse.redirect(new URL('/admin/crm?'+params.toString()+'#detalle',req.url),303);
 }else if(action==='move'){
  const account=text('account_id'),stage=text('stage'),reason=text('lost_reason')||null,org=text('organization_id')||null;
  const next=text('next_step').trim(),at=text('next_step_at').trim(),needsFollowup=stage==='nurture'||stage==='on_hold';
  const validDate=!at||(/^\d{4}-\d{2}-\d{2}$/.test(at)&&!Number.isNaN(Date.parse(at))&&new Date(at).toISOString().slice(0,10)===at);
  if(!isUuid(account)||!isCrmStage(stage)||(stage==='lost'&&!(CRM_LOST_REASONS as readonly string[]).includes(reason??''))||
    (org&&!isUuid(org))||text('note').length>2000||next.length>300||!validDate||(needsFollowup&&(!next||!at)))
    return NextResponse.redirect(new URL('/admin/crm?result=invalid',req.url),303);
  // Atomic change: status, next action and audit event are committed together by the RPC.
  result=await admin.rpc('crm_move_stage_with_followup',{p_actor:actor,p_account:account,p_stage:stage,
   p_lost_reason:stage==='lost'?reason:null,p_organization:stage==='won'?org:null,p_note:text('note'),
   p_next_step:stage==='won'||stage==='lost'?null:next||null,
   p_next_at:stage==='won'||stage==='lost'||!at?null:new Date(at+'T12:00:00-06:00').toISOString()});
 }else if(action==='note'){
  const account=text('account_id'),at=text('next_step_at');
  if(!isUuid(account)||text('body').length>2000||text('next_step').length>300||(at&&Number.isNaN(Date.parse(at))))return new Response(null,{status:400});
  result=await admin.rpc('crm_add_note',{p_actor:actor,p_account:account,p_body:text('body'),p_next_step:text('next_step')||null,p_next_at:at?new Date(at).toISOString():null});
 }else if(action==='resolve_alert'){
  const alert=text('alert_id');if(!isUuid(alert))return new Response(null,{status:400});
  result=await admin.rpc('resolve_retention_alert',{p_actor:actor,p_alert:alert});
 }else return new Response(null,{status:400});
 return NextResponse.redirect(new URL('/admin/crm?result='+(result.error?'failed':'saved'),req.url),303);
}
