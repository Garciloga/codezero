import {getServerUser} from '../../../../lib/supabase-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {enterpriseQaPaidActivationEnabled,applyEnterpriseQaPaidActivation}
 from '../../../../lib/enterprise-qa-paid-contract-activation-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(status:number,error:string)=>Response.json({error},{status,headers});

/** Owner-only, explicit QA TEST entitlement activation. Never Stripe Live. */
export async function POST(req:Request){
 if(!enterpriseQaPaidActivationEnabled())return fail(404,'QA_ACTIVATION_DISABLED');
 if(!trustedWorkspaceMutation(req))return fail(403,'UNTRUSTED_ORIGIN');
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email_confirmed_at)
  return fail(401,'VERIFIED_OWNER_SESSION_REQUIRED');
 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return fail(400,'INVALID_FORM');}
 const organizationId=form.get('organization_id');
 const quoteId=form.get('quote_id');
 const requestKey=form.get('request_key');
 const revision=form.get('expected_revision');
 const invoiceId=form.get('stripe_invoice_id');
 const confirmation=form.get('confirmation');
 if(typeof organizationId!=='string'||!isUuid(organizationId)||
    typeof quoteId!=='string'||!isUuid(quoteId)||
    typeof requestKey!=='string'||!isUuid(requestKey)||
    typeof revision!=='string'||!/^([1-9][0-9]{0,8})$/.test(revision)||
    typeof invoiceId!=='string'||!/^in_[A-Za-z0-9]+$/.test(invoiceId)||
    confirmation!=='I_APPROVE_QA_PAID_ENTITLEMENT_ACTIVATION'||
    ['organization_id','quote_id','request_key','expected_revision',
     'stripe_invoice_id','confirmation'].some(k=>form.getAll(k).length!==1))
  return fail(400,'INVALID_ACTIVATION_REQUEST');

 // Explicit consent, durable rate limiting and one idempotent request key.
 try{
  const check=await consumeRateLimit('enterprise-qa-entitlement:'+user.id,3,600);
  if(!check.allowed)return fail(429,'RATE_LIMITED');
 }catch{return fail(503,'RATE_LIMIT_UNAVAILABLE');}
 try{
  const result=await applyEnterpriseQaPaidActivation({
   organizationId,quoteId,requestKey,stripeInvoiceId:invoiceId,
   expectedRevision:Number(revision),ownerUserId:user.id
  });
  return Response.json({...result,qaOnly:true},{headers});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(['REVIEW_FORBIDDEN','QA_ACTIVATION_OWNER_FORBIDDEN'].includes(code))
   return fail(403,'FORBIDDEN');
  if(['QA_ACTIVATION_NOT_READY','QA_ACTIVATION_QUOTE_NOT_APPROVED'].includes(code))
   return fail(409,'ACTIVATION_NOT_READY');
  return fail(503,'QA_ACTIVATION_UNAVAILABLE');
 }
}
