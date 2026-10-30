import {NextResponse} from 'next/server';
import Stripe from 'stripe';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../../lib/admin';
import {workspaceSandboxEnabled,workspaceProductionEnabled,isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedJson} from '../../../../lib/bounded-json';
import {parseDiscountAuthoringInput} from '../../../../lib/p0/discount-authoring.mjs';
import {assertTestCouponForPlan} from '../../../../lib/p0/stripe-test-coupon.mjs';
import {monthlyAmount,monthlyPriceId} from '../../../../lib/billing-currency';
import {basePriceId} from '../../../../lib/billing-interval';
import {assertCheckoutCoupon} from '../../../../lib/p0/checkout-coupon-guard.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const reject=(error:string,status:number)=>NextResponse.json({error},{status,headers:{'Cache-Control':'no-store'}});
const environment=()=>workspaceSandboxEnabled()?'test':workspaceProductionEnabled()?'live':null;
const writeEnabled=()=>environment()!==null&&process.env.GARCILOGA_P0_DISCOUNT_OWNER==='1';

async function owner(){
 const server=await createServerSupabase();
 const {data:{user}}=await server.auth.getUser();
 if(!user)return null;
 try{await requireOwner(user.id);return user.id;}catch{return null;}
}

export async function GET(){
 if(!environment())return reject('NOT_FOUND',404);
 const actor=await owner();if(!actor)return reject('FORBIDDEN',403);
 const {data,error}=await createAdminSupabase().from('p0_discount_grants')
  .select('id,scope,target_user_id,organization_id,plan_name,purpose,billing_interval,percent_off,active,starts_at,expires_at,max_redemptions,redemptions,created_at')
  .order('created_at',{ascending:false}).limit(100);
 if(error)return reject('DISCOUNT_GRANTS_UNAVAILABLE',503);
 return NextResponse.json({grants:data??[]},{headers:{'Cache-Control':'private, no-store, max-age=0'}});
}

export async function POST(req:Request){
 const mode=environment();
 if(!mode)return reject('NOT_FOUND',404);
 if(!writeEnabled())return reject('DISCOUNT_AUTHORIZATION_DISABLED',503);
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
  // Revocation affects future Checkout sessions. Already-paid sessions remain unchanged.
  return NextResponse.json({revoked:data===true},{headers:{'Cache-Control':'no-store'}});
 }
 if(body.action!=='create')return reject('INVALID_ACTION',400);
 const purpose=body.purpose??'first_purchase';
 if(!['first_purchase','add_seats','plan_upgrade'].includes(purpose as string))return reject('INVALID_PURPOSE',400);
 if(purpose==='plan_upgrade'&&body.plan!=='pro')return reject('INVALID_PURPOSE',400);
 const interval=body.billingInterval??'month';
 if(interval!=='month'&&interval!=='year')return reject('INVALID_BILLING_INTERVAL',400);
 if(interval==='year'&&
    (mode!=='live'||purpose!=='first_purchase'||body.scope!=='user'||body.maxRedemptions!==1))
    return reject('ANNUAL_ACCOUNT_ONLY',409);
 // For annual plans the owner can enter the customer's verified account email,
 // without needing to discover/copy a raw user UUID.
 if(interval==='year'&&typeof body.userId==='string'&&!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.userId)){
  const email=body.userId.trim().toLowerCase();
  if(email.length>254||!email.includes('@'))return reject('INVALID_RECIPIENT',400);
  const {data:recipient,error}=await admin.from('profiles').select('id')
    .eq('email',email).eq('status','active').is('deleted_at',null).maybeSingle();
  if(error||!recipient)return reject('ACCOUNT_NOT_FOUND',404);
  body={...body,userId:recipient.id};
 }
 // In production the owner authorizes the terms. The server, not the browser,
 // creates a once-only coupon restricted to the approved plan's Stripe product.
 let input:ReturnType<typeof parseDiscountAuthoringInput>;
 try{input=parseDiscountAuthoringInput(mode==='live'?{...body,couponId:'GARCILOGA_AUTO_COUPON'}:body,new Date().toISOString());}
 catch{return reject('INVALID_GRANT',400);}
 const key=mode==='test'?process.env.GARCILOGA_STRIPE_TEST_SECRET_KEY:process.env.STRIPE_SECRET_KEY;
 if(!key?.startsWith(mode==='test'?'sk_test_':'sk_live_'))return reject('STRIPE_KEY_REQUIRED',503);
 const planPriceId=mode==='test'
  ?(input.plan==='starter'?process.env.GARCILOGA_STRIPE_TEST_STARTER_PRICE_ID:process.env.GARCILOGA_STRIPE_TEST_PRO_PRICE_ID)
  :interval==='year'?basePriceId(input.plan,'year',process.env):monthlyPriceId(input.plan,'mxn');
 if(!planPriceId?.startsWith('price_'))return reject('STRIPE_PRICE_UNCONFIGURED',503);

 // Check the recipient before any live Stripe write. The database RPC repeats
 // the ownership and recipient checks in a single atomic transaction.
 if(mode==='live'){
  const {data:recipient,error:recipientError}=input.scope==='user'
   ?await admin.from('profiles').select('id').eq('id',input.userId).eq('status','active').is('deleted_at',null).maybeSingle()
   :await admin.from('organizations').select('id').eq('id',input.organizationId).eq('active',true).maybeSingle();
  if(recipientError||!recipient)return reject('INVALID_RECIPIENT',409);
 }
 let couponId=input.couponId;
 try{
  const stripe=new Stripe(key);
  const price=await stripe.prices.retrieve(planPriceId);
  if(price.livemode!==(mode==='live')||price.active!==true||
     price.unit_amount!==monthlyAmount(input.plan,price.currency as 'mxn'|'usd')*(interval==='year'?12:1)||
     price.currency!=='mxn'||price.recurring?.interval!==interval||
     price.recurring?.interval_count!==1||price.recurring?.usage_type!=='licensed'||
     price.billing_scheme!=='per_unit'||price.transform_quantity){
    return reject('PLAN_PRICE_MISMATCH',409);
  }
  if(mode==='live'){
   const product=typeof price.product==='string'?price.product:price.product?.id;
   if(!product?.startsWith('prod_'))return reject('PLAN_PRICE_MISMATCH',409);
   const coupon=await stripe.coupons.create({
    duration:'once',percent_off:input.percentOff,
    applies_to:{products:[product]},
    ...(input.maxRedemptions?{max_redemptions:input.maxRedemptions}:{}),
    ...(input.expiresAt?{redeem_by:Math.floor(Date.parse(input.expiresAt)/1000)}:{}),
    name:'Garciloga · autorización privada · '+input.plan.toUpperCase()+' · '+interval
   },{idempotencyKey:'garciloga-p0-grant-coupon-'+input.requestId});
   couponId=coupon.id;
   if(interval==='year'){
    assertCheckoutCoupon({
     discount:{couponId,percentOff:input.percentOff},coupon,price,live:true,
     nowSeconds:Math.floor(Date.now()/1000),interval:'year'
    });
   }else{
    assertTestCouponForPlan({coupon,price,couponId,priceId:planPriceId,
     percentOff:input.percentOff,nowSeconds:Math.floor(Date.now()/1000)});
   }
  }else{
   const coupon=await stripe.coupons.retrieve(couponId);
   assertTestCouponForPlan({coupon,price,couponId,priceId:planPriceId,
    percentOff:input.percentOff,nowSeconds:Math.floor(Date.now()/1000)});
  }
 }catch{return reject('COUPON_VERIFICATION_FAILED',503);}

 const grantFunction=interval==='year'?'p0_discount_grant_create_annual'
   :purpose==='first_purchase'?'p0_discount_grant_create':'p0_discount_grant_create_purpose';
 const {data,error}=await admin.rpc(grantFunction,{
  p_actor:actor,p_grant_id:input.requestId,p_scope:input.scope,p_user:input.userId,
  p_organization:input.organizationId,p_plan:input.plan,p_percent:input.percentOff,
  p_coupon:couponId,p_start:input.startsAt,p_end:input.expiresAt,p_max:input.maxRedemptions,
  ...(purpose==='first_purchase'?{}:{p_purpose:purpose})
 });
 if(error)return reject('DISCOUNT_SAVE_FAILED',409);
 return NextResponse.json({id:data,active:true,appliedToCheckout:false},{headers:{'Cache-Control':'no-store'}});
}
