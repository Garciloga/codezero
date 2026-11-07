import Stripe from 'stripe';
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {workspaceUser} from '../../../../../lib/workspace-server';
import {trustedWorkspaceMutation,isUuid} from '../../../../../lib/workspace-sandbox';
import {monthlyPriceId,monthlyAmount,parseBillingCurrency,usdBillingConfigured} from '../../../../../lib/billing-currency';
import {ENTERPRISE_MODULAR_LIVE_PRODUCT_ID} from '../../../../../lib/enterprise-modular-live-stripe-preflight.ts';
import {validSeatPrice,validSeatQuantity} from '../../../../../lib/seat-policy';

/** Free -> paid: creates only an order. The signed, paid Stripe webhook
 * promotes the organization atomically in sync_company_seat_subscription.
 */
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))
  return NextResponse.json({error:'FORBIDDEN'},{status:403});
 const session=await workspaceUser();
 if(!session||!session.user.email_confirmed_at)return NextResponse.json({error:'EMAIL_UNVERIFIED'},{status:401});
 if(session.profile.role==='owner')return NextResponse.json({error:'PLATFORM_OWNER_PRIVATE'},{status:403});
 if(!(await consumeRateLimit('free-org-upgrade:'+session.user.id,5,600)).allowed)
  return NextResponse.json({error:'RATE_LIMITED'},{status:429});
 let form:FormData;
 try{form=await boundedForm(req,4000);}catch{return NextResponse.json({error:'INVALID_REQUEST'},{status:400});}
 const org=String(form.get('organization_id')??''),plan=String(form.get('plan')??'');
 const seats=Number(form.get('seats')),requestId=String(form.get('request_id')??'');
 const currency=parseBillingCurrency(form.get('currency'));
 if(!isUuid(org)||!isUuid(requestId)||!['starter','pro','enterprise'].includes(plan)
  ||!validSeatQuantity(seats)||!currency||form.get('payment_authorization')!=='1'
  ||form.get('permissions_acknowledged')!=='1')
  return NextResponse.json({error:'INVALID_REQUEST'},{status:400});
 if(currency==='usd'&&!usdBillingConfigured())return NextResponse.json({error:'CURRENCY_UNAVAILABLE'},{status:409});
 const enterprise=plan==='enterprise';
 if(enterprise&&(currency!=='mxn'||process.env.GARCILOGA_ENTERPRISE_BASE_DIRECT_UPGRADE!=='1'))
  return NextResponse.json({error:'ENTERPRISE_BASE_NOT_AVAILABLE'},{status:409});
 const key=process.env.STRIPE_SECRET_KEY,base=process.env.NEXT_PUBLIC_APP_URL;
 const priceId=monthlyPriceId(plan as 'starter'|'pro'|'enterprise',currency);
 if(!key||!base||!priceId)return NextResponse.json({error:'STRIPE_NOT_CONFIGURED'},{status:503});
 const db=createAdminSupabase();
 const profileRead=await db.from('profiles').select('stripe_customer_id').eq('id',session.user.id).maybeSingle();
 if(profileRead.error)return NextResponse.json({error:'BILLING_UNAVAILABLE'},{status:503});
 const owner=await db.from('free_organizations').select('id,name,owner_id,active,upgraded_at,upgrade_checkout_expires_at')
  .eq('id',org).eq('owner_id',session.user.id).maybeSingle();
 if(owner.error||!owner.data||!owner.data.active||owner.data.upgraded_at)
  return NextResponse.json({error:'ORGANIZATION_NOT_ELIGIBLE'},{status:403});
 const members=await db.from('free_organization_memberships').select('user_id').eq('organization_id',org);
 const invites=await db.from('free_organization_invitations').select('email').eq('organization_id',org)
  .is('accepted_at',null).is('revoked_at',null).gt('expires_at',new Date().toISOString());
 if(members.error||invites.error)return NextResponse.json({error:'CAPACITY_UNAVAILABLE'},{status:503});
 const occupied=(members.data?.length??0)+new Set((invites.data??[]).map(i=>i.email)).size;
 if(seats<occupied)return NextResponse.json({error:'SEATS_BELOW_USAGE',required:Math.max(5,occupied)},{status:409});
 const stripe=new Stripe(key,{timeout:10000,maxNetworkRetries:1});
 try{
  const price=await stripe.prices.retrieve(priceId);
  if(!price.active||!validSeatPrice(price,monthlyAmount(plan as 'starter'|'pro'|'enterprise',currency),currency))
   return NextResponse.json({error:'PRICE_MISMATCH'},{status:503});
  if(enterprise){
   if(!key.startsWith('sk_live_')||!price.livemode||
      (typeof price.product==='string'?price.product:price.product?.id)!==ENTERPRISE_MODULAR_LIVE_PRODUCT_ID||
      price.tax_behavior!=='exclusive'||
      price.lookup_key!=='gc_enterprise_modular_v1_enterprise_custom_none_month')
    return NextResponse.json({error:'ENTERPRISE_PRICE_NOT_APPROVED'},{status:503});
   const product=await stripe.products.retrieve(ENTERPRISE_MODULAR_LIVE_PRODUCT_ID);
   if('deleted' in product||!product.active||product.metadata?.scope!=='enterprise_modular')
    return NextResponse.json({error:'ENTERPRISE_PRODUCT_UNAVAILABLE'},{status:503});
  }
  const existing=await db.from('company_seat_orders')
   .select('id,requester_id,organization_id,status,stripe_subscription_id,free_upgrade_checkout_id,plan_name,requested_seats,free_upgrade_currency,updated_at')
   .eq('free_organization_id',org).maybeSingle();
  if(existing.error)throw existing.error;
  // Reserve a single deterministic Checkout claim before calling Stripe.
  // Repeated concurrent requests replay the same idempotency key, never charge twice.
  let orderId=requestId,checkoutNonce=requestId,claimTime:string|null=null;
  if(existing.data){
   const order=existing.data;
   if(order.requester_id!==session.user.id)return NextResponse.json({error:'FORBIDDEN'},{status:403});
   if(order.organization_id||order.stripe_subscription_id)
    return NextResponse.json({error:'UPGRADE_PROCESSING'},{status:409});
   orderId=order.id;
   const previousId=order.free_upgrade_checkout_id;
   if(previousId?.startsWith('creating:')){
    const nonce=previousId.slice('creating:'.length);
    if(!isUuid(nonce)||order.plan_name!==plan||order.requested_seats!==seats||order.free_upgrade_currency!==currency)
     return NextResponse.json({error:'UPGRADE_PROCESSING'},{status:409});
    checkoutNonce=nonce;
    claimTime=order.updated_at;
   }else{
    if(previousId){
     const previous=await stripe.checkout.sessions.retrieve(previousId);
     if(previous.payment_status==='paid')return NextResponse.json({error:'UPGRADE_PROCESSING'},{status:409});
     if(previous.status==='open'){
      if(order.plan_name!==plan||order.requested_seats!==seats||order.free_upgrade_currency!==currency)
       return NextResponse.json({error:'CHECKOUT_ALREADY_OPEN',url:previous.url},{status:409});
      if(!previous.url)return NextResponse.json({error:'CHECKOUT_NOT_AVAILABLE'},{status:503});
      return NextResponse.json({url:previous.url,reused:true});
     }
    }
    let update=db.from('company_seat_orders').update({
     company_name:owner.data.name,plan_name:plan,requested_seats:seats,
     free_upgrade_currency:currency,free_upgrade_checkout_id:'creating:'+requestId,
     updated_at:new Date().toISOString()
    }).eq('id',orderId).eq('requester_id',session.user.id).is('stripe_subscription_id',null);
    update=previousId?update.eq('free_upgrade_checkout_id',previousId):update.is('free_upgrade_checkout_id',null);
    const claimed=await update.select('id,updated_at').maybeSingle();
    if(claimed.data)claimTime=claimed.data.updated_at;
    if(claimed.error||!claimed.data)return NextResponse.json({error:'UPGRADE_PROCESSING'},{status:409});
   }
  }else{
   const inserted=await db.from('company_seat_orders').insert({
    id:orderId,requester_id:session.user.id,company_name:owner.data.name,
    plan_name:plan,requested_seats:seats,free_organization_id:org,
    free_upgrade_currency:currency,free_upgrade_checkout_id:'creating:'+requestId
   }).select('updated_at').single();
   if(inserted.data)claimTime=inserted.data.updated_at;
   if(inserted.error)return NextResponse.json({error:'UPGRADE_PROCESSING'},{status:409});
  }
  const expiration=claimTime?Math.floor(Date.parse(claimTime)/1000)+40*60:0;
  if(!Number.isSafeInteger(expiration)||expiration<Math.floor(Date.now()/1000)+30*60)
   return NextResponse.json({error:'UPGRADE_PROCESSING'},{status:409});
  const checkout=await stripe.checkout.sessions.create({
    mode:'subscription',currency,line_items:[{price:priceId,quantity:seats}],
    ...(profileRead.data?.stripe_customer_id?{customer:profileRead.data.stripe_customer_id}:session.user.email?{customer_email:session.user.email}:{}),
    client_reference_id:session.user.id,
    metadata:{user_id:session.user.id,garciloga_seat_order:orderId,
      free_organization_upgrade:org,plan_name:plan,billing_currency:currency},
    subscription_data:{metadata:{user_id:session.user.id,garciloga_seat_order:orderId,
      free_organization_upgrade:org,plan_name:plan,billing_currency:currency}},
    ...(enterprise?{automatic_tax:{enabled:true},tax_id_collection:{enabled:true},billing_address_collection:'required' as const}:{}),
    expires_at:expiration,
    success_url:base+'/organizations/free/'+org+'?upgrade=processing',
    cancel_url:base+'/organizations/free/'+org+'?upgrade=cancelled'
   },{idempotencyKey:'free-org-upgrade-'+checkoutNonce});
  if(!checkout.url)throw Error('CHECKOUT_URL_UNAVAILABLE');
  // Check current capacity under a locked free organization row after creating
  // the Checkout; no URL is handed out unless it can be honored.
  const reserved=await db.rpc('free_org_upgrade_reserve',{
   p_actor:session.user.id,p_org:org,p_expires:new Date((checkout.expires_at+60)*1000).toISOString()
  });
  if(reserved.error||Number(reserved.data)>seats){
   if(checkout.status==='open')await stripe.checkout.sessions.expire(checkout.id);
   return NextResponse.json({error:'SEATS_BELOW_USAGE',required:Math.max(5,Number(reserved.data)||occupied)},{status:409});
  }
  const updated=await db.from('company_seat_orders').update({
    free_upgrade_checkout_id:checkout.id,updated_at:new Date().toISOString()
  }).eq('id',orderId).eq('requester_id',session.user.id).is('stripe_subscription_id',null)
    .eq('free_upgrade_checkout_id','creating:'+checkoutNonce).select('id').maybeSingle();
  if(updated.error){
   await stripe.checkout.sessions.expire(checkout.id);
   return NextResponse.json({error:'UPGRADE_ORDER_UNAVAILABLE'},{status:503});
  }
  if(!updated.data){
   const stored=await db.from('company_seat_orders').select('free_upgrade_checkout_id')
     .eq('id',orderId).eq('requester_id',session.user.id).maybeSingle();
   if(stored.error||stored.data?.free_upgrade_checkout_id!==checkout.id)
    return NextResponse.json({error:'UPGRADE_PROCESSING'},{status:409});
  }
  return NextResponse.json({url:checkout.url});
 }catch{
  return NextResponse.json({error:'UPGRADE_CHECKOUT_FAILED'},{status:503});
 }
}
