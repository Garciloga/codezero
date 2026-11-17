import {randomUUID} from 'node:crypto';
import {selectNextCommercialRecipient} from '../../../../../../lib/harkat/commercial-next-recipient-server';
import {commercialFeedback,commercialNoRecipientCode,commercialSendingConfigured,commercialConfigurationGaps,commercialErrorReason,type CommercialDiagnostics} from '../../../../../../lib/harkat/commercial-send-feedback.mjs';
import {NextResponse} from 'next/server';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {prepareCommercialTemplate,queueCommercialTemplate} from '../../../../../../lib/harkat/commercial-template-server';
import {processHarkatEmailBatch} from '../../../../../../lib/harkat/communications-delivery-server';

export const maxDuration=60;
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const wantsJson=req.headers.get('accept')?.includes('application/json')===true;
 let account='',email='',requestId='';let diagnostic:CommercialDiagnostics|undefined;
 const reply=(code:string,campaignId?:string,status=200)=>{
  // Codes and request UUID only: no email, body, consent evidence or secret values.
  console.info('harkat_commercial_result',{code,requestId:requestId||undefined});
  if(wantsJson)return NextResponse.json({...commercialFeedback(code),campaignId,diagnostic,
   nextRequestId:randomUUID(),requestDay:new Date().toISOString().slice(0,10)},
   {status,headers:{'Cache-Control':'private, no-store'}});
  const path=campaignId?'/admin/crm/comunicaciones/'+campaignId+'?result='+code
   :'/admin/crm?view=cuentas'+(account?'&account='+encodeURIComponent(account):'')+'&result='+code+'#envio-comercial';
  return NextResponse.redirect(new URL(path,req.url),303);
 };
 const rate=await consumeRateLimit('harkat-commercial-single:'+staff.user.id,30,3600);
 if(!rate.allowed)return reply('commercial_rate_limited',undefined,429);
 let form:FormData;try{form=await boundedForm(req,1500);}catch{return new Response(null,{status:413});}
 account=String(form.get('account_id')??'');email=String(form.get('email')??'').trim().toLowerCase();
 const action=String(form.get('action')??'');const automatic=action==='send_next';
 if((!automatic&&(!isUuid(account)||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)))||!['preview','send','send_next'].includes(action))
  return new Response(null,{status:400});
 if((action==='send'||automatic)&&!commercialSendingConfigured(process.env)){
  console.warn('harkat_commercial_configuration_incomplete',{gaps:commercialConfigurationGaps(process.env)});
  return reply('commercial_disabled');
 }
 if(automatic){
  requestId=String(form.get('request_id')??'');
  if(!isUuid(requestId))return new Response(null,{status:400});
  if(form.get('request_day')!==new Date().toISOString().slice(0,10))return reply('commercial_expired');
  const once=await consumeRateLimit('harkat-commercial-click:'+staff.user.id+':'+requestId,1,86400);
  if(!once.allowed)return reply('commercial_repeated');
  try{
   const selection=await selectNextCommercialRecipient();diagnostic=selection.diagnostic;
   if(!selection.recipient)return reply(commercialNoRecipientCode(diagnostic));
   account=selection.recipient.account_id;email=selection.recipient.email;
  }catch(error){console.warn('harkat_commercial_selection_unavailable',{reason:commercialErrorReason(error)});return reply('commercial_selection_unavailable');}
 }
 let id:string;
 try{
  const prepared=await prepareCommercialTemplate(staff.user.id,account,email);id=prepared.id;
  if(action==='preview')return reply('commercial_preview',id);
  if(prepared.status!=='draft')return reply('commercial_existing',id);
  await queueCommercialTemplate(staff.user.id,id,email);
  try{
   const result=await processHarkatEmailBatch({campaignId:id,actorId:staff.user.id});
   return reply(result.accepted===1?'commercial_accepted':result.uncertain?'commercial_uncertain':'commercial_queued',id);
  }catch{return reply('commercial_queued',id);}
 }catch{return reply('commercial_unavailable');}
}
