import Stripe from 'stripe';
import {NextResponse} from 'next/server';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceSandboxEnabled,workspaceProductionEnabled} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {monthlyAmount,monthlyPriceId} from '../../../../lib/billing-currency';
import {eligibleDiscount} from '../../../../lib/p0/discount-eligibility-server';
import {calculateAmendmentCredit} from '../../../../lib/p0/stripe-proration-discount.mjs';
import {prepareStripeTestUpgrade,summarizeStripeUpgradePreview} from '../../../../lib/p0/stripe-upgrade-quote.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const fail=(code:string,status:number)=>NextResponse.json({error:code},{status,headers:{'Cache-Control':'private, no-store, max-age=0'}});
/** Read-only Stripe preview. No subscription mutation or payment. */
export async function GET(){
 const sandbox=workspaceSandboxEnabled()&&process.env.GARCILOGA_P0_UPGRADE_PREVIEW==='1';
 const live=workspaceProductionEnabled()&&process.env.GARCILOGA_P0_DISCOUNT_OWNER==='1'&&
   process.env.GARCILOGA_P0_DISCOUNT_PRORATION==='1';
 if(!sandbox&&!live)return fail('NOT_FOUND',404);
 const key=sandbox?process.env.GARCILOGA_STRIPE_TEST_SECRET_KEY:process.env.STRIPE_SECRET_KEY;
 const starterId=sandbox?process.env.GARCILOGA_STRIPE_TEST_STARTER_PRICE_ID:monthlyPriceId('starter','mxn');
 const proId=sandbox?process.env.GARCILOGA_STRIPE_TEST_PRO_PRICE_ID:monthlyPriceId('pro','mxn');
 if(!key?.startsWith(sandbox?'sk_test_':'sk_live_')||!starterId?.startsWith('price_')||
    !proId?.startsWith('price_')||starterId===proId)return fail('STRIPE_UNCONFIGURED',503);
 const supabase=await createServerSupabase();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return fail('UNAUTHENTICATED',401);
 const rate=await consumeRateLimit('p0-upgrade-preview:'+user.id,10,600);
 if(!rate.allowed)return fail('RATE_LIMITED',429);
 const {data:profile,error:profileError}=await supabase.from('profiles')
 .select('status,deleted_at,plan_name,stripe_customer_id,stripe_subscription_id')
 .eq('id',user.id).maybeSingle();
 if(profileError||!profile||profile.status!=='active'||profile.deleted_at)return fail('ACCOUNT_INACTIVE',403);
 if(profile.plan_name!=='starter'||!profile.stripe_customer_id||!profile.stripe_subscription_id)return fail('UPGRADE_NOT_AVAILABLE',409);
 try{
  const stripe=new Stripe(key);
  const [subscription,price,openInvoices]=await Promise.all([
   stripe.subscriptions.retrieve(profile.stripe_subscription_id),
   stripe.prices.retrieve(proId),
   stripe.invoices.list({customer:profile.stripe_customer_id,status:'open',limit:1})
  ]);
  if(subscription.livemode!==live||price.livemode!==live)return fail('STRIPE_MODE_MISMATCH',409);
  if(openInvoices.data.length||openInvoices.has_more)return fail('UNPAID_INVOICE_REQUIRES_REVIEW',409);
  const latestId=typeof subscription.latest_invoice==='string'?subscription.latest_invoice:subscription.latest_invoice?.id;
  if(!latestId)return fail('NO_PAID_BASE_INVOICE',409);
  const latest=await stripe.invoices.retrieve(latestId);
  if(latest.status!=='paid')return fail('NO_PAID_BASE_INVOICE',409);
  const base=subscription.items.data[0]?.price;
  if(!base||base.id!==starterId||!base.active||base.currency!==price.currency||
    base.unit_amount!==monthlyAmount('starter',base.currency as 'mxn'|'usd'))return fail('CURRENT_PLAN_PRICE_MISMATCH',409);
  if(!price.active||price.unit_amount!==monthlyAmount('pro',price.currency as 'mxn'|'usd')||
    !['mxn','usd'].includes(price.currency)||price.billing_scheme!=='per_unit'||
    price.transform_quantity||price.recurring?.usage_type!=='licensed'||
    price.recurring?.interval!=='month'||price.recurring?.interval_count!==1)return fail('TARGET_PRICE_MISMATCH',409);
  const now=Math.floor(Date.now()/1000);
  const quote=prepareStripeTestUpgrade({subscription,customerId:profile.stripe_customer_id,
    currentPriceId:starterId,targetPriceId:proId,now});
  const preview=await stripe.invoices.createPreview(quote.parameters);
  const summary=summarizeStripeUpgradePreview(preview,price.currency);
  let authorizedDiscountPreview:null|{percentOff:number;creditCents:number;estimatedAmountDueCents:number;appliedToStripe:false}=null;
  if(live&&price.currency==='mxn'){
   const grant=await eligibleDiscount(createAdminSupabase(),supabase,user.id,'pro','plan_upgrade');
   if(!grant.ok)return fail(grant.error,grant.status);
   if(grant.discount){
    const result=calculateAmendmentCredit(preview,{currency:'mxn',percentOff:grant.discount.percentOff,expectedSubscriptionId:subscription.id});
    authorizedDiscountPreview={percentOff:result.percentOff,creditCents:result.creditCents,
      estimatedAmountDueCents:result.amountDueCents,appliedToStripe:false};
   }
  }
  return NextResponse.json({
    ...summary,source:live?'stripe_live_invoice_preview':'stripe_test_invoice_preview',
    authorizedDiscountPreview,fromPlan:'starter',toPlan:'pro',
    billingPeriodEnd:new Date(subscription.items.data[0].current_period_end*1000).toISOString(),
    quotedAt:new Date(now*1000).toISOString(),quoteExpiresInSeconds:120,
    previewOnly:true,requiresConfirmation:true,actualChargeScheduled:false,
    mayConfirm:live,message:live?
      'Cotización proporcional. Confirma expresamente antes de modificar la suscripción y generar un cobro.':
      'Cotización de prueba. No confirma un upgrade ni modifica la suscripción.'
   },{headers:{'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'}});
 }catch{
  return fail('STRIPE_QUOTE_UNAVAILABLE',503);
 }
}
