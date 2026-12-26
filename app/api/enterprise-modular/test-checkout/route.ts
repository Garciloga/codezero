import {getServerUser} from '../../../../lib/supabase-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {
 enterpriseStripeTestCheckoutEnabled,createEnterpriseStripeTestCheckout
} from '../../../../lib/enterprise-stripe-test-checkout-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(error:string,status:number)=>Response.json({error},{status,headers});

/** Explicit customer action only. Stripe TEST, never purchases or entitlement grants. */
export async function POST(req:Request){
 if(!enterpriseStripeTestCheckoutEnabled())return fail('TEST_CHECKOUT_DISABLED',404);
 if(!trustedWorkspaceMutation(req))return fail('UNTRUSTED_ORIGIN',403);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email||!user.email_confirmed_at)
  return fail('VERIFIED_SESSION_REQUIRED',401);
 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return fail('INVALID_REQUEST',400);}
 const organizationId=form.get('organization_id');
 const quoteId=form.get('quote_id');
 const requestKey=form.get('request_key');
 const revision=form.get('expected_revision');
 if(typeof organizationId!=='string'||!isUuid(organizationId)||
    typeof quoteId!=='string'||!isUuid(quoteId)||
    typeof requestKey!=='string'||!isUuid(requestKey)||
    typeof revision!=='string'||!/^[1-9][0-9]{0,8}$/.test(revision)||
    form.get('confirmation')!=='I_AUTHORIZE_TEST_CARD_ONLY'||
    form.get('terms_accepted')!=='yes'||
    ['organization_id','quote_id','request_key','expected_revision',
      'confirmation','terms_accepted'].some(k=>form.getAll(k).length!==1))
  return fail('INVALID_TEST_CHECKOUT_REQUEST',400);
 try{
  const throttle=await consumeRateLimit('enterprise-test-checkout:'+user.id+':'+organizationId,5,600);
  if(!throttle.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 try{
  const session=await createEnterpriseStripeTestCheckout({
   organizationId,quoteId,expectedRevision:Number(revision),requestKey,
   actorId:user.id,email:user.email,origin:new URL(req.url).origin
  });
  return Response.json({
   kind:'stripe_test_checkout',sessionId:session.sessionId,url:session.url,
   livemode:false,createsLiveCharge:false,grantsEntitlements:false
  },{headers});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(['TEST_CHECKOUT_QUOTE_NOT_APPROVED','QUOTE_NOT_FOUND_OR_STALE','LEGACY_CONTRACT_MIGRATION_REQUIRED'].includes(code))
   return fail('QUOTE_NOT_APPROVED_OR_EXPIRED',409);
  if(['TEST_PRICE_NOT_UNIQUE','TEST_PRICE_MISMATCH','TEST_CHECKOUT_AMOUNT_MISMATCH'].includes(code))
   return fail('STRIPE_TEST_PRICE_NOT_READY',503);
  if(['CUSTOMER_QUOTE_FORBIDDEN','COMPANY_MANAGER_REQUIRED','INTERNAL_ORG_NO_CHARGE',
      'TEST_CHECKOUT_FORBIDDEN'].includes(code))return fail('FORBIDDEN',403);
  return fail('STRIPE_TEST_UNAVAILABLE',503);
 }
}
