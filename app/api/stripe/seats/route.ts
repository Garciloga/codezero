import Stripe from 'stripe';
import {PUBLIC_TERMS_VERSION} from '../../../../lib/legal-document-version';
import {createHash} from 'node:crypto';
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {getServerUser,createServerSupabase} from '../../../../lib/supabase-server';
import {trustedWorkspaceMutation,isUuid,workspaceSandboxEnabled,workspaceProductionEnabled} from '../../../../lib/workspace-sandbox';
import {eligibleDiscount} from '../../../../lib/p0/discount-eligibility-server';
import {assertCheckoutCoupon} from '../../../../lib/p0/checkout-coupon-guard.mjs';
import {prepareOwnerAmendment,releasePreparedAmendment} from '../../../../lib/p0/owner-amendment-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {validSeatQuantity,validSeatPrice} from '../../../../lib/seat-policy';
import {syncSeatSubscription} from '../../../../lib/seat-billing';
import {parseBillingCurrency,monthlyAmount,monthlyPriceId,monthlyPriceBinding,usdBillingConfigured} from '../../../../lib/billing-currency';
import {ENTERPRISE_MODULAR_LIVE_PRODUCT_ID} from '../../../../lib/enterprise-modular-live-stripe-preflight.ts';
import {legacyNewSeatCheckoutPaused} from '../../../../lib/commercial/pricing-transition';
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return NextResponse.json({error:'FORBIDDEN'},{status:403});
 const {data:{user}}=await getServerUser();if(!user)return NextResponse.json({error:'UNAUTHENTICATED'},{status:401});
 if(!user.email_confirmed_at)return NextResponse.json({error:'EMAIL_UNVERIFIED'},{status:403});
 const supabase=await createServerSupabase(),{data:profile}=await supabase.from('profiles').select('role,status,stripe_customer_id,stripe_subscription_id').eq('id',user.id).single();
 if(!profile||profile.status!=='active')return NextResponse.json({error:'FORBIDDEN'},{status:403});if(profile.role==='owner')return NextResponse.json({error:'OWNER_PRIVATE'},{status:403});
 const rate=await consumeRateLimit('seat-checkout:'+user.id,5,600);if(!rate.allowed)return NextResponse.json({error:'RATE_LIMITED'},{status:429});
 let form:FormData;try{form=await boundedForm(req,4096);}catch{return NextResponse.json({error:'INVALID_REQUEST'},{status:400});}
 const seats=Number(form.get('seats')),plan=String(form.get('plan')),name=String(form.get('company_name')??'').trim(),request=String(form.get('request_id'));
 if(!isUuid(request)||!validSeatQuantity(seats)||!['starter','pro','enterprise'].includes(plan)||name.length<2||name.length>120||form.get('payment_authorization')!=='1'||form.get('permissions_acknowledged')!=='1')return NextResponse.json({error:'INVALID_REQUEST'},{status:400});
 if(form.get('terms_accepted')!=='1')return NextResponse.json({error:'TERMS_ACCEPTANCE_REQUIRED'},{status:400});
 const currency=parseBillingCurrency(form.get('currency'));
 if(!currency)return NextResponse.json({error:'INVALID_CURRENCY'},{status:400});
 if(currency==='usd'&&!usdBillingConfigured())return NextResponse.json({error:'CURRENCY_NOT_AVAILABLE'},{status:409});
 // Keep existing company subscriptions serviceable; stop new live legacy seat orders during pricing transition.
 if(legacyNewSeatCheckoutPaused()){
  if(!profile.stripe_subscription_id)return NextResponse.json({error:'LEGACY_NEW_SEAT_CHECKOUT_PAUSED'},{status:409});
  const {data:existingCompany,error}=await createAdminSupabase().from('company_seat_orders').select('organization_id').eq('requester_id',user.id).eq('stripe_subscription_id',profile.stripe_subscription_id).maybeSingle();
  if(error)return NextResponse.json({error:'BILLING_UNAVAILABLE'},{status:503});
  if(!existingCompany?.organization_id)return NextResponse.json({error:'LEGACY_NEW_SEAT_CHECKOUT_PAUSED'},{status:409});
 }
 const enterprise=plan==='enterprise';
 // Only new MXN subscriptions can select the approved Enterprise Base offer.
 // Existing subscriptions require separate migration review to prevent double billing.
 if(enterprise&&(currency!=='mxn'||profile.stripe_subscription_id||
  !workspaceProductionEnabled()||process.env.GARCILOGA_ENTERPRISE_BASE_DIRECT_UPGRADE!=='1'||
  !process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')))
  return NextResponse.json({error:'ENTERPRISE_BASE_NOT_AVAILABLE'},{status:409});
 const priceId=monthlyPriceId(plan as 'starter'|'pro'|'enterprise',currency);
 if(!priceId||!process.env.STRIPE_SECRET_KEY)return NextResponse.json({error:'STRIPE_NOT_CONFIGURED'},{status:503});
 const stripe=new Stripe(process.env.STRIPE_SECRET_KEY),admin=createAdminSupabase(),base=process.env.NEXT_PUBLIC_APP_URL!;
 try{
  const price=await stripe.prices.retrieve(priceId);if(!price.active||!validSeatPrice(price,monthlyAmount(plan as 'starter'|'pro'|'enterprise',currency),currency))return NextResponse.json({error:'PRICE_MISMATCH'},{status:503});
  if(enterprise){
   if(!price.livemode||price.tax_behavior!=='exclusive'||
      (typeof price.product==='string'?price.product:price.product.id)!==ENTERPRISE_MODULAR_LIVE_PRODUCT_ID||
      price.lookup_key!=='gc_enterprise_modular_v1_enterprise_custom_none_month')
    return NextResponse.json({error:'ENTERPRISE_PRICE_NOT_APPROVED'},{status:503});
   const product=await stripe.products.retrieve(ENTERPRISE_MODULAR_LIVE_PRODUCT_ID);
   if('deleted' in product||!product.active||!product.livemode||product.metadata?.scope!=='enterprise_modular')
    return NextResponse.json({error:'ENTERPRISE_PRODUCT_UNAVAILABLE'},{status:503});
  }
  let orderId=request;
  if(profile.stripe_subscription_id){
   const subscription=await stripe.subscriptions.retrieve(profile.stripe_subscription_id,{expand:['latest_invoice']});
   const customer=typeof subscription.customer==='string'?subscription.customer:subscription.customer.id;
   if(customer!==profile.stripe_customer_id||!['active','trialing'].includes(subscription.status))return NextResponse.json({error:'INVALID_SUBSCRIPTION'},{status:409});
   if(subscription.pending_update||(typeof subscription.latest_invoice==='object'&&subscription.latest_invoice?.status==='open'))return NextResponse.json({error:'PENDING_PAYMENT'},{status:409});
   const item=subscription.items.data.find(i=>monthlyPriceBinding(i.price.id));if(!item||subscription.items.data.length!==1)return NextResponse.json({error:'INVALID_SUBSCRIPTION'},{status:409});
   if(item.price.currency!==currency)return NextResponse.json({error:'CURRENCY_CHANGE_REQUIRES_NEW_SUBSCRIPTION'},{status:409});
   if(seats<(item.quantity??1))return NextResponse.json({error:'SEATS_BELOW_USAGE'},{status:409});
   let amendment:Awaited<ReturnType<typeof prepareOwnerAmendment>>=null;
   if(seats>(item.quantity??1)&&item.price.id===priceId&&currency==='mxn'){
    // Authorize only seats added to the current plan. Combined price+seat
    // changes are not eligible for an implicit discount.
    amendment=await prepareOwnerAmendment({
     stripe,admin,userClient:supabase,actorId:user.id,requestId:request,
     subscription,currentItem:item,targetPrice:price,
     plan:plan as 'starter'|'pro',quantity:seats,purpose:'add_seats'
    });
   }
   const lookup=await admin.from('company_seat_orders').select('id,requester_id,organization_id').eq('stripe_subscription_id',subscription.id).maybeSingle();if(lookup.error)throw lookup.error;
   if(lookup.data){if(lookup.data.requester_id!==user.id)return NextResponse.json({error:'FORBIDDEN'},{status:403});orderId=lookup.data.id;if(lookup.data.organization_id){const used=await admin.rpc('company_seat_usage',{p_org:lookup.data.organization_id});if(used.error)throw used.error;if(Number(used.data)>seats)return NextResponse.json({error:'SEATS_BELOW_USAGE'},{status:409});}}
   else{const insert=await admin.from('company_seat_orders').insert({id:orderId,requester_id:user.id,company_name:name,plan_name:plan,requested_seats:seats,stripe_subscription_id:subscription.id,stripe_customer_id:customer});if(insert.error)throw insert.error;}
   const saved=await admin.from('company_seat_orders').update({plan_name:plan,requested_seats:seats,updated_at:new Date().toISOString()}).eq('id',orderId).eq('requester_id',user.id);if(saved.error)throw saved.error;
   await stripe.subscriptions.update(subscription.id,{metadata:{...subscription.metadata,garciloga_seat_order:orderId,terms_version:PUBLIC_TERMS_VERSION,terms_acceptance_confirmed:'true',terms_acceptance_confirmed_at:new Date().toISOString()}},{idempotencyKey:'garciloga-seat-metadata-'+request});
   let changed:Stripe.Subscription;
   try{
    changed=await stripe.subscriptions.update(subscription.id,{
     items:[{id:item.id,price:priceId,quantity:seats}],
     payment_behavior:'pending_if_incomplete',proration_behavior:'always_invoice',
     ...(amendment?{proration_date:amendment.prorationDate,add_invoice_items:amendment.addInvoiceItems}:{}),
     expand:['latest_invoice']
    },{idempotencyKey:'garciloga-seat-update-'+request});
   }catch(e){
    if(amendment)await releasePreparedAmendment(admin,user.id,request);
    throw e;
   }
   await syncSeatSubscription(stripe,changed);
   const invoice=typeof changed.latest_invoice==='object'?changed.latest_invoice:null;
   return NextResponse.json({url:invoice?.status==='open'?invoice.hosted_invoice_url:base+'/teams?seats=processing'});
  }
  const previous=await admin.from('company_seat_orders').select('id,requester_id,requested_seats,plan_name,company_name').eq('id',request).maybeSingle();if(previous.error)throw previous.error;
  if(previous.data){if(previous.data.requester_id!==user.id||previous.data.requested_seats!==seats||previous.data.plan_name!==plan||previous.data.company_name!==name)return NextResponse.json({error:'INVALID_REQUEST'},{status:409});}
  else{const insert=await admin.from('company_seat_orders').insert({id:request,requester_id:user.id,company_name:name,plan_name:plan,requested_seats:seats,stripe_customer_id:profile.stripe_customer_id});if(insert.error)throw insert.error;}
  // A seat subscription starts with one owner-approved, single-use grant; it
  // cannot be chosen by the customer. Stripe Live deliberately remains excluded.
  let discount: {grantId:string;couponId:string;reservationId:string}|null=null;
  const discountEnabled=(workspaceSandboxEnabled()&&process.env.GARCILOGA_P0_DISCOUNT_CHECKOUT==='1'&&process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_'))||
    (currency==='mxn'&&workspaceProductionEnabled()&&process.env.GARCILOGA_P0_DISCOUNT_OWNER==='1'&&
      process.env.GARCILOGA_P0_DISCOUNT_LIVE_CHECKOUT==='1'&&process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_'));
  if(discountEnabled&&!enterprise){
   const eligibility=await eligibleDiscount(admin,supabase,user.id,plan as 'starter'|'pro');
   if(!eligibility.ok)return NextResponse.json({error:eligibility.error},{status:eligibility.status});
   if(eligibility.discount){
    const selected=eligibility.discount;
    try{assertCheckoutCoupon({
      discount:selected,coupon:await stripe.coupons.retrieve(selected.couponId),
      price,live:process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true,
      nowSeconds:Math.floor(Date.now()/1000),
    });}
    catch{return NextResponse.json({error:'DISCOUNT_COUPON_MISMATCH'},{status:409});}
    const reserved=await admin.rpc('p0_discount_reserve_checkout',{p_actor:user.id,p_grant_id:selected.grantId,p_checkout_request_id:request,p_plan:plan});
    if(reserved.error||typeof reserved.data!=='string')return NextResponse.json({error:'DISCOUNT_NOT_AVAILABLE'},{status:409});
    discount={grantId:selected.grantId,couponId:selected.couponId,reservationId:reserved.data};
   }
  }
  const metadata={user_id:user.id,plan_name:plan,billing_currency:currency,garciloga_seat_order:request,payment_authorization_confirmed:'true',permissions_acknowledged:'true',terms_version:PUBLIC_TERMS_VERSION,terms_acceptance_confirmed:'true',terms_acceptance_confirmed_at:new Date().toISOString(),
   ...(discount?{p0_discount_grant_id:discount.grantId,p0_discount_reservation_id:discount.reservationId}:{})};
  const suffix=Array.from(createHash('sha256').update(request).digest().subarray(0,8),n=>String.fromCharCode(97+n%26)).join('');
  let checkout:Stripe.Checkout.Session;
  try{
   checkout=await stripe.checkout.sessions.create({integration_identifier:'garciloga-seats-'+suffix,mode:'subscription',currency,line_items:[{price:priceId,quantity:seats}],
    ...(profile.stripe_customer_id?{customer:profile.stripe_customer_id}:{customer_email:user.email}),
    client_reference_id:user.id,metadata,subscription_data:{metadata},
    ...(enterprise?{automatic_tax:{enabled:true},tax_id_collection:{enabled:true},billing_address_collection:'required' as const}:{}),
    ...(discount?{discounts:[{coupon:discount.couponId}],expires_at:Math.floor(Date.now()/1000)+30*60}:{}),
    success_url:base+'/teams?seats=processing',cancel_url:base+'/teams/seats?checkout=cancelled'},{idempotencyKey:'garciloga-seat-checkout-'+request});
  }catch(e){
   if(discount){const released=await admin.rpc('p0_discount_release_checkout',{p_actor:user.id,p_checkout_request_id:request});if(released.error)throw released.error;}
   throw e;
  }
  return NextResponse.json({url:checkout.url});
 }catch{return NextResponse.json({error:'SEAT_CHECKOUT_FAILED'},{status:409});}
}
