import Stripe from 'stripe';
import {companyContext} from '../../../../lib/company-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {enterpriseLiveCheckoutGate} from '../../../../lib/enterprise-live-checkout-policy.ts';
import {createEnterpriseLiveCheckout} from '../../../../lib/enterprise-live-checkout-server.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const fail=(code:string,status:number)=>Response.json({error:code},{status,headers:{'Cache-Control':'private, no-store'}});
/** Fail-closed. This route must remain unavailable until fulfillment verified. */
export async function POST(req:Request){
 if(!enterpriseLiveCheckoutGate())return fail('ENTERPRISE_LIVE_NOT_READY',404);
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return fail('UNTRUSTED_ORIGIN',403);
 const bodyText=await req.text().catch(()=>null);
 if(!bodyText||bodyText.length>4096)return fail('INVALID_BODY',400);
 let data:unknown;
 try{data=JSON.parse(bodyText);}catch{return fail('INVALID_BODY',400);}
 if(!data||typeof data!=='object'||Array.isArray(data))return fail('INVALID_BODY',400);
 const b=data as Record<string,unknown>;
 const org=b.organization_id;
 if(typeof org!=='string'||!isUuid(org))return fail('INVALID_ORGANIZATION',400);
 const ctx=await companyContext(org);
 if(!ctx||!ctx.manager)return fail('FORBIDDEN',403);
 if(b.terms_accepted!==true)return fail('TERMS_REQUIRED',400);
 if(typeof b.price_id!=='string'||typeof b.request_key!=='string'||typeof b.seats!=='number')
  return fail('INVALID_SELECTION',400);
 try{
  const rate=await consumeRateLimit('enterprise-live-checkout:'+ctx.user.id+':'+org,5,3600);
  if(!rate.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 try{
  const stripeKey=process.env.STRIPE_SECRET_KEY;
  if(!stripeKey?.startsWith('sk_live_'))throw Error('STRIPE_LIVE_NOT_CONFIGURED');
  const session=await createEnterpriseLiveCheckout({
   organizationId:org,userId:ctx.user.id,userEmail:ctx.user.email??null,
   requestKey:b.request_key,sku:b.price_id,seats:b.seats,termsAccepted:true,
   admin:createAdminSupabase(),stripe:new Stripe(stripeKey)
  });
  return Response.json(session,{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){
  const code=e instanceof Error?e.message.split(':')[0]:'ENTERPRISE_CHECKOUT_UNAVAILABLE';
  const allowed=['ENTERPRISE_LIVE_NOT_READY','INTERNAL_ORG_NO_CHARGE','LEGACY_CONTRACT_MIGRATION_REQUIRED',
   'ENTERPRISE_LIVE_PRICE_NOT_RELEASED','INVALID_ENTERPRISE_SELECTION','UNKNOWN_ENTERPRISE_PRICE',
   'ENTERPRISE_ORDER_CONFLICT','ENTERPRISE_ORDER_REPLAY_MISMATCH','TERMS_ACCEPTANCE_REQUIRED'];
  return fail(allowed.includes(code)?code:'ENTERPRISE_CHECKOUT_UNAVAILABLE',
   allowed.includes(code)?409:503);
 }
}
