import {NextResponse} from 'next/server';
import Stripe from 'stripe';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../../lib/admin';
import {workspaceSandboxEnabled,isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedJson} from '../../../../lib/bounded-json';
import {parseDiscountAuthoringInput} from '../../../../lib/p0/discount-authoring.mjs';
import {assertTestCouponForPlan} from '../../../../lib/p0/stripe-test-coupon.mjs';
import {monthlyAmount} from '../../../../lib/billing-currency';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reject=(error:string,status:number)=>NextResponse.json({error},{status,headers:{'Cache-Control':'no-store'}});
const enabled=()=>workspaceSandboxEnabled()&&process.env.GARCILOGA_P0_DISCOUNT_OWNER==='1';
async function owner(){
 const server=await createServerSupabase();
 const {data:{user}}=await server.auth.getUser();
 if(!user)return null;
 try{await requireOwner(user.id);return user.id;}catch{return null;}
}
export async function GET(){
 if(!enabled())return reject('NOT_FOUND',404);
 const actor=await owner();if(!actor)return reject('FORBIDDEN',403);
 const {data,error}=await createAdminSupabase().from('p0_discount_grants')
  .select('id,scope,target_user_id,organization_id,plan_name,percent_off,active,starts_at,expires_at,max_redemptions,redemptions,created_at')
  .order('created_at',{ascending:false}).limit(100);
 if(error)return reject('DISCOUNT_GRANTS_UNAVAILABLE',503);
 return NextResponse.json({grants:data??[]},{headers:{'Cache-Control':'private, no-store, max-age=0'}});
}
export async function POST(req:Request){
 if(!enabled())return reject('NOT_FOUND',404);
 if(!trustedWorkspaceMutation(req))return reject('INVALID_ORIGIN',403);
 const actor=await owner();if(!actor)return reject('FORBIDDEN',403);
 const rate=await consumeRateLimit('p0-discount-owner:'+actor,20,300);
 if(!rate.allowed)return reject('RATE_LIMITED',429);
 let body:Record<string,unknown>;
 try{
  const parsed=await boundedJson(req,4096);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('INVALID');
  body=parsed as Record<string,unknown>;
 }catch{return reject('INVALID_REQUEST',400);}
 const admin=createAdminSupabase();
 if(body.action==='revoke'){
  if(!isUuid(body.grantId))return reject('INVALID_GRANT',400);
  const {data,error}=await admin.rpc('p0_discount_grant_revoke',{p_actor:actor,p_grant_id:body.grantId});
  if(error)return reject('REVOKE_REQUIRES_REVIEW',409);
  return NextResponse.json({revoked:data===true},{headers:{'Cache-Control':'no-store'}});
 }
 if(body.action!=='create')return reject('INVALID_ACTION',400);
 let input:ReturnType<typeof parseDiscountAuthoringInput>;
 try{input=parseDiscountAuthoringInput(body,new Date().toISOString());}catch{return reject('INVALID_GRANT',400);}
 const couponKey=process.env.GARCILOGA_STRIPE_TEST_SECRET_KEY;
 // A coupon must apply to the real Stripe Test product for the selected plan;
 // otherwise the owner would see an accepted discount that cannot be redeemed.
 const planPriceId=input.plan==='starter'
  ?process.env.GARCILOGA_STRIPE_TEST_STARTER_PRICE_ID
  :process.env.GARCILOGA_STRIPE_TEST_PRO_PRICE_ID;
 // Never verify with the existing live key; this operation cannot initiate payments.
 if(!couponKey?.startsWith('sk_test_'))return reject('STRIPE_TEST_KEY_REQUIRED',503);
 if(!planPriceId?.startsWith('price_'))return reject('STRIPE_TEST_PRICE_UNCONFIGURED',503);
 try{
  const stripe=new Stripe(couponKey);
  const [coupon,price]=await Promise.all([
    stripe.coupons.retrieve(input.couponId),
    stripe.prices.retrieve(planPriceId)
  ]);
  try{
   assertTestCouponForPlan({
    coupon,price,couponId:input.couponId,priceId:planPriceId,
    percentOff:input.percentOff,nowSeconds:Math.floor(Date.now()/1000)
   });
   if(price.unit_amount!==monthlyAmount(input.plan,price.currency as 'mxn'|'usd'))
    return reject('PLAN_PRICE_MISMATCH',409);
  }catch{return reject('COUPON_MISMATCH',409);}
 }catch{return reject('COUPON_VERIFICATION_FAILED',503);}
 // Keep all identity, ownership, uniqueness and audit checks in the atomic DB function.
 const {data,error}=await admin.rpc('p0_discount_grant_create',{
  p_actor:actor,p_grant_id:input.requestId,p_scope:input.scope,p_user:input.userId,
  p_organization:input.organizationId,p_plan:input.plan,p_percent:input.percentOff,
  p_coupon:input.couponId,p_start:input.startsAt,p_end:input.expiresAt,p_max:input.maxRedemptions
 });
 if(error)return reject('DISCOUNT_SAVE_FAILED',409);
 return NextResponse.json({id:data,active:true},{headers:{'Cache-Control':'no-store'}});
}
