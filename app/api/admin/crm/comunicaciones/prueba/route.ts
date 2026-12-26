import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {harkatSelfTestQaEnvironment} from '../../../../../../lib/harkat/communications-test-qa';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {sendApprovedHarkatMessage} from '../../../../../../lib/harkat/communications-resend-adapter.mjs';
import {HARKAT_REPLY_TO,HARKAT_ATTACHMENT_BUCKET,HARKAT_FILE_MAX_BYTES,matchingFileSignature,renderHarkatEmail}
 from '../../../../../../lib/harkat/communications-email.mjs';

const redirect=(req:Request,id:string,result:string)=>
 NextResponse.redirect(new URL('/admin/crm/comunicaciones/'+id+'?result='+result,req.url),303);
export async function POST(req:Request){
 // Absolutely no provider call or database write from a non-QA or production-backed Preview.
 if(!harkatSelfTestQaEnvironment())return new Response('Harkat QA isolation is not verified',{status:503});
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 if(process.env.HARKAT_EMAIL_TEST_ENABLED!=='1'||process.env.HARKAT_EMAIL_SEND_MODE!=='resend'
  ||process.env.HARKAT_EMAIL_SENDING_APPROVED!=='1'||!process.env.RESEND_API_KEY)
  return new Response('Corporate email test is not configured',{status:503});
 const rate=await consumeRateLimit('harkat-owner-test-email:'+staff.user.id,3,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,2000);}catch{return new Response(null,{status:413});}
 const id=String(form.get('campaign_id')??'');
 if(!isUuid(id)||form.get('action')!=='send_test')return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const [campaign,attachments]=await Promise.all([
  admin.from('harkat_communication_campaigns').select('id,subject,body,status')
   .eq('id',id).eq('created_by',staff.user.id).maybeSingle(),
  admin.from('harkat_communication_attachments')
   .select('storage_path,filename,mime_type,file_size,is_inline,content_id')
   .eq('campaign_id',id).limit(11)
 ]);
 if(campaign.error||!campaign.data||campaign.data.status!=='draft'||attachments.error
  ||!attachments.data||attachments.data.length>10)return new Response(null,{status:404});
 const prepared=[];
 for(const a of attachments.data){
  if(a.file_size>HARKAT_FILE_MAX_BYTES)return redirect(req,id,'invalid_file');
  const downloaded=await admin.storage.from(HARKAT_ATTACHMENT_BUCKET).download(a.storage_path);
  if(downloaded.error||!downloaded.data)return redirect(req,id,'storage_error');
  const bytes=new Uint8Array(await downloaded.data.arrayBuffer());
  if(bytes.length!==a.file_size||!matchingFileSignature(a.mime_type,bytes))
   return redirect(req,id,'invalid_file');
  prepared.push({
   filename:a.filename,mime_type:a.mime_type,is_inline:a.is_inline,content_id:a.content_id,
   base64:Buffer.from(bytes).toString('base64')
  });
 }
 // Validate the exact HTML/CID references before reserving a provider
 // attempt; otherwise a draft with a removed inline image would record
 // an ambiguous send despite never contacting Resend.
 try{
  renderHarkatEmail({body:campaign.data.body,category:'service_notice',attachments:prepared});
 }catch{return redirect(req,id,'invalid');}
 // A test is addressed ONLY to the actual owner inbox; it is never a
 // campaign and cannot target the CRM or an arbitrary user-provided address.
 const jobId=crypto.randomUUID();
 const reserved=await admin.from('harkat_communication_test_sends').insert({
  id:jobId,campaign_id:id,actor_user_id:staff.user.id,recipient_email:HARKAT_REPLY_TO,state:'reserved'
 });
 if(reserved.error)return redirect(req,id,'storage_error');
 try{
  const sent=await sendApprovedHarkatMessage({
   authorization:'verified',jobId,testId:jobId,to:HARKAT_REPLY_TO,
   subject:('[PRUEBA] '+campaign.data.subject).slice(0,180),
   body:campaign.data.body,category:'service_notice',attachments:prepared
  });
  // Provider acceptance is not proof of inbox delivery.
  await admin.from('harkat_communication_test_sends')
   .update({state:'accepted',provider_message_id:sent.providerId,accepted_at:new Date().toISOString()})
   .eq('id',jobId);
  return redirect(req,id,'test_accepted');
 }catch{
  // No automatic retries on ambiguous responses or provider network errors.
  await admin.from('harkat_communication_test_sends')
   .update({state:'uncertain'}).eq('id',jobId).eq('state','reserved');
  return redirect(req,id,'test_uncertain');
 }
}
