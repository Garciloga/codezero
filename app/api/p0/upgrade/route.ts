import Stripe from 'stripe';
import {NextResponse} from 'next/server';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceProductionEnabled,isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedJson} from '../../../../lib/bounded-json';
import {monthlyAmount,monthlyPriceId} from '../../../../lib/billing-currency';
import {prepareStripeTestUpgrade} from '../../../../lib/p0/stripe-upgrade-quote.mjs';
import {prepareOwnerAmendment,releasePreparedAmendment} from '../../../../lib/p0/owner-amendment-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const reject=(error:string,status:number)=>NextResponse.json({error},{status,headers:{'Cache-Control':'private, no-store, max-age=0'}});
/** Customer-confirmed, payment-gated Starter -> Pro upgrade (monthly MXN).
 * Owner authorization affects only the incremental prorated invoice line.
 */
export async function POST(req:Request){
 if(!workspaceProductionEnabled()||process.env.GARCILOGA_P0_DISCOUNT_PRORATION!=='1'||
   !process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_'))return reject('NOT_FOUND',404);
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return reject('INVALID_ORIGIN',403);
 const supabase=await createServerSupabase();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return reject('UNAUTHENTICATED',401);
 const rate=await consumeRateLimit('p0-upgrade-confirm:'+user.id,3,600);
 if(!rate.allowed)return reject('RATE_LIMITED',429);
 let payload:Record<string,unknown>;
 try{
  const raw=await boundedJson(req,4096);
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('INVALID');
  payload=raw as Record<string,unknown>;
 }catch{return reject('INVALID_REQUEST',400);}
 if(payload.paymentAuthorization!==true||!isUuid(payload.requestId)||
  !Number.isSafeInteger(payload.maxAmountDueCents)||Number(payload.maxAmountDueCents)<0||
  typeof payload.quotedAt!=='string')return reject('PAYMENT_AUTHORIZATION_REQUIRED',400);
 const quoteTime=Date.parse(payload.quotedAt);
 if(!Number.isFinite(quoteTime)||Math.abs(Date.now()-quoteTime)>120000)return reject('QUOTE_EXPIRED',409);
 const {data:profile,error:profileError}=await supabase.from('profiles')
  .select('status,deleted_at,plan_name,stripe_customer_id,stripe_subscription_id')
  .eq('id',user.id).maybeSingle();
 if(profileError||!profile||profile.status!=='active'||profile.deleted_at||profile.plan_name!=='starter'||
   !profile.stripe_subscription_id||!profile.stripe_customer_id)return reject('UPGRADE_NOT_AVAILABLE',409);
 const stripe=new Stripe(process.env.STRIPE_SECRET_KEY);
 const admin=createAdminSupabase();
 const starterId=monthlyPriceId('starter','mxn'),proId=monthlyPriceId('pro','mxn');
 if(!starterId||!proId)return reject('STRIPE_PRICE_UNCONFIGURED',503);
 let amendment:Awaited<ReturnType<typeof prepareOwnerAmendment>>=null;
 try{
  const [subscription,target,openInvoices]=await Promise.all([
   stripe.subscriptions.retrieve(profile.stripe_subscription_id),
   stripe.prices.retrieve(proId),
   stripe.invoices.list({customer:profile.stripe_customer_id,status:'open',limit:1})
  ]);
  const customer=typeof subscription.customer==='string'?subscription.customer:subscription.customer.id;
  const item=subscription.items.data[0],price=item?.price;
  if(!subscription.livemode||!target.livemode||customer!==profile.stripe_customer_id||
    subscription.status!=='active'||subscription.pending_update||subscription.pause_collection||
    subscription.cancel_at_period_end||subscription.schedule||
    subscription.items.has_more||subscription.items.data.length!==1||
    !item||item.quantity!==1||price.id!==starterId||
    price.unit_amount!==monthlyAmount('starter','mxn')||price.currency!=='mxn'||
    target.id!==proId||target.currency!=='mxn'||target.unit_amount!==monthlyAmount('pro','mxn')||
    !target.active||openInvoices.data.length||openInvoices.has_more)return reject('UPGRADE_REQUIRES_REVIEW',409);
  const latestId=typeof subscription.latest_invoice==='string'?subscription.latest_invoice:subscription.latest_invoice?.id;
  if(!latestId||((await stripe.invoices.retrieve(latestId)).status!=='paid'))return reject('BASE_INVOICE_NOT_PAID',409);
  const now=Math.floor(Date.now()/1000);
  const previewIntent=prepareStripeTestUpgrade({subscription,customerId:customer,currentPriceId:starterId,targetPriceId:proId,now});
  const originalPreview=await stripe.invoices.createPreview(previewIntent.parameters);
  if(!Number.isSafeInteger(originalPreview.amount_due)||originalPreview.amount_due<0)return reject('INVALID_INVOICE_PREVIEW',409);
  amendment=await prepareOwnerAmendment({
   stripe,admin,userClient:supabase,actorId:user.id,requestId:payload.requestId,
   subscription,currentItem:item,targetPrice:target,plan:'pro',quantity:1,purpose:'plan_upgrade'
  });
  const projectedAmount=amendment?amendment.amountDueCents:originalPreview.amount_due;
  if(projectedAmount>Number(payload.maxAmountDueCents)){
   if(amendment)await releasePreparedAmendment(admin,user.id,payload.requestId);
   return reject('QUOTE_CHANGED',409);
  }
  let changed:Stripe.Subscription;
  try{
   changed=await stripe.subscriptions.update(subscription.id,{
    items:[{id:item.id,price:proId,quantity:1}],
    payment_behavior:'pending_if_incomplete',proration_behavior:'always_invoice',
    ...(amendment?{proration_date:amendment.prorationDate,add_invoice_items:amendment.addInvoiceItems}:{proration_date:now}),
    expand:['latest_invoice']
   },{idempotencyKey:'garciloga-upgrade-'+payload.requestId});
  }catch(e){
   if(amendment)await releasePreparedAmendment(admin,user.id,payload.requestId);
   throw e;
  }
  const invoice=typeof changed.latest_invoice==='object'?changed.latest_invoice:null;
  return NextResponse.json({
   url:invoice?.status==='open'?invoice.hosted_invoice_url:null,
   processing:changed.pending_update!==null,requiresPaymentReview:invoice?.status==='open',
   appliedDiscountCents:amendment?.creditCents??0
  },{headers:{'Cache-Control':'no-store'}});
 }catch{
  return reject('UPGRADE_UNAVAILABLE',409);
 }
}
