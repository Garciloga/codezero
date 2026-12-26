import 'server-only';
import {createAdminSupabase} from '../admin';
import {workspaceProductionEnabled} from '../workspace-sandbox';
import {sendNotificationEmail} from '../notification-email-adapters.mjs';
import {notificationEmailProductionEnabled,approvedEmailRecipient} from '../notification-email-policy.mjs';
type Admin=ReturnType<typeof createAdminSupabase>;
export async function prepareCustomOfferPostSale(admin:Admin,offerId:string){
 const r=await admin.rpc('custom_offer_prepare_post_sale',{p_offer:offerId});
 if(r.error||!['linked','review','duplicate'].includes(String(r.data)))throw Error('CUSTOM_POST_SALE_UNAVAILABLE');
 return r.data as 'linked'|'review'|'duplicate';
}
export function customWelcomeEnabled(){
 return workspaceProductionEnabled()&&notificationEmailProductionEnabled()&&
  process.env.GARCILOGA_CUSTOM_OFFER_SCHEMA_VERIFIED==='1'&&
  process.env.GARCILOGA_CUSTOM_OFFER_WELCOME_ENABLED==='1'&&
  process.env.CODEZERO_NOTIFICATION_SEND_MODE==='resend'&&
  process.env.CODEZERO_NOTIFICATION_SENDING_APPROVED==='1'&&Boolean(process.env.RESEND_API_KEY&&process.env.CODEZERO_NOTIFICATION_FROM);
}
/** Transactional welcome, not a marketing campaign. Recheck current verified
 * recipient, suppression, organization and paid contract before sending.
 * Provider acceptance is not a delivery confirmation. */
export async function dispatchCustomWelcome(){
 if(!customWelcomeEnabled())return 'disabled';
 const admin=createAdminSupabase();
 const r=await admin.rpc('custom_offer_claim_welcome');
 if(r.error||!Array.isArray(r.data))throw Error('CUSTOM_WELCOME_QUEUE_UNAVAILABLE');
 const job=r.data[0];
 if(!job)return 'empty';
 async function finish(state:string,provider:string|null=null){
  const result=await admin.rpc('custom_offer_finish_welcome',{p_offer:job.offer_id,p_attempt:job.attempts,p_state:state,p_provider:provider});
  if(result.error||result.data!==true)throw Error('CUSTOM_WELCOME_FINISH_UNAVAILABLE');
  return state;
 }
 let called=false;
 try{
  const [offer,order,delivery,contract,org]=await Promise.all([
   admin.from('custom_commercial_offers').select('recipient_email,company_name').eq('id',job.offer_id).maybeSingle(),
   admin.from('custom_commercial_offer_orders').select('requester_id,organization_id,stripe_subscription_id').eq('offer_id',job.offer_id).maybeSingle(),
   admin.from('custom_commercial_offer_deliveries').select('state,paid_until,seats,organization_id').eq('offer_id',job.offer_id).maybeSingle(),
   admin.from('organization_contracts').select('reference,plan_name,active,valid_until').eq('organization_id',job.organization_id).maybeSingle(),
   admin.from('organizations').select('active').eq('id',job.organization_id).maybeSingle()
  ]);
  if([offer,order,delivery,contract,org].some(x=>x.error))throw Error('LOOKUP_UNAVAILABLE');
  const o=order.data,d=delivery.data,k=contract.data;
  if(!offer.data||!o||!d||!k||org.data?.active!==true||o.organization_id!==job.organization_id||
   d.organization_id!==job.organization_id||d.state!=='active'||!(Date.parse(d.paid_until)>Date.now())||
   k.plan_name!=='custom_modular'||k.reference!==o.stripe_subscription_id||!k.active||!(Date.parse(k.valid_until)>Date.now()))
   return await finish('suppressed');
  const [user,profile,member,blocked]=await Promise.all([
   admin.auth.admin.getUserById(o.requester_id),
   admin.from('profiles').select('status').eq('id',o.requester_id).maybeSingle(),
   admin.from('organization_memberships').select('active,role').eq('organization_id',job.organization_id).eq('user_id',o.requester_id).maybeSingle(),
   admin.from('notification_email_suppressions').select('user_id').eq('user_id',o.requester_id).maybeSingle()
  ]);
  if([user,profile,member,blocked].some(x=>x.error))throw Error('LOOKUP_UNAVAILABLE');
  const email=user.data.user?.email?.toLowerCase();
  if(!email||!user.data.user?.email_confirmed_at||email!==offer.data.recipient_email||
   profile.data?.status!=='active'||member.data?.active!==true||member.data?.role!=='owner'||blocked.data||
   !approvedEmailRecipient(email))return await finish('suppressed');
  const origin=new URL(process.env.NEXT_PUBLIC_APP_URL??'');
  if(origin.protocol!=='https:'||!['www.garciloga.com','garciloga.com'].includes(origin.hostname)||origin.port||origin.username||origin.password)
   return await finish('review');
  const text='Tu empresa ya está activada en Garciloga.\n\nLicencias contratadas: '+d.seats+
   '.\nAccede con tu cuenta autorizada: '+origin.origin+'/teams/'+job.organization_id+'/mi-plan'+
   '\n\nConsulta tu plan y empieza a configurar tu equipo.\nGarciloga';
  called=true;
  const result=await sendNotificationEmail({id:job.welcome_id,recipient:email,subject:'Garciloga · Bienvenida a tu empresa',text});
  if(result.status!=='accepted')return await finish('review');
  return await finish('accepted',result.providerId);
 }catch(e){
  // Only a pre-call lookup error or confirmed 429 can be retried. If the
  // provider may have accepted the message, quarantine rather than replay.
  const code=e instanceof Error?e.message:'UNKNOWN';
  return await finish(!called||code==='PROVIDER_TEMPORARY'?'pending':'review');
 }
}
