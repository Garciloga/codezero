/** Read-only Stripe Test upgrade pricing contracts.
 * This file has no Stripe dependency and performs no payment mutation.
 */
import {buildUpgradePreviewIntent} from './upgrade-proration.mjs';
const fail=(code)=>{throw Error(code)};
const stringId=(value,prefix)=>typeof value==='string'&&value.startsWith(prefix)&&value.length>prefix.length+2;
const period=(item)=>({start:item?.current_period_start,end:item?.current_period_end});
export function prepareStripeTestUpgrade({subscription,customerId,currentPriceId,targetPriceId,now}){
 if(!subscription||!Number.isSafeInteger(now)||!stringId(customerId,'cus_')||!stringId(currentPriceId,'price_')||!stringId(targetPriceId,'price_'))fail('INVALID_QUOTE_CONTEXT');
 if(!stringId(subscription.id,'sub_')||(typeof subscription.customer==='string'?subscription.customer:subscription.customer?.id)!==customerId)fail('SUBSCRIPTION_OWNER_MISMATCH');
 if(subscription.status!=='active'||subscription.pending_update||subscription.pause_collection||subscription.cancel_at_period_end||subscription.schedule)fail('SUBSCRIPTION_NOT_ELIGIBLE');
 const items=subscription.items?.data;
 if(!Array.isArray(items)||items.length!==1||subscription.items.has_more)fail('SUBSCRIPTION_ITEMS_REQUIRE_REVIEW');
 const base=items[0];const price=base?.price;
 if(!stringId(base?.id,'si_')||price?.id!==currentPriceId||base.quantity!==1||price?.recurring?.usage_type!=='licensed'||price?.recurring?.interval!=='month'||price?.recurring?.interval_count!==1)fail('BASE_PRICE_NOT_ELIGIBLE');
 if(!['mxn','usd'].includes(price?.currency)||!period(base).start||!period(base).end)fail('INVALID_BILLING_PERIOD');
 if(!Number.isSafeInteger(period(base).start)||!Number.isSafeInteger(period(base).end))fail('INVALID_BILLING_PERIOD');
 const intent=buildUpgradePreviewIntent({
  subscriptionId:subscription.id,baseItemId:base.id,plan:'starter',currency:price.currency,interval:'month',
  status:'active',pendingUpdate:false,hasUnpaidInvoice:false,quantity:1,
  periodStart:base.current_period_start,periodEnd:base.current_period_end,
  items:[{id:base.id,priceId:price.id,quantity:1}]
 },{plan:'pro',currency:price.currency,interval:'month',priceId:targetPriceId,prorationDate:now});
 return Object.freeze({intent,parameters:Object.freeze({
   subscription:subscription.id,
   subscription_details:{
    items:[{id:base.id,price:targetPriceId,quantity:1}],
    proration_date:now,
    proration_behavior:'always_invoice'
   }
 })});
}
export function summarizeStripeUpgradePreview(invoice,expectedCurrency){
 if(!invoice||invoice.currency!==expectedCurrency||!Number.isSafeInteger(invoice.amount_due)||!Number.isSafeInteger(invoice.total)||!invoice.lines||!Array.isArray(invoice.lines.data)||invoice.lines.has_more)fail('STRIPE_PREVIEW_UNAVAILABLE');
 if(invoice.amount_due<0||invoice.lines.data.some(line=>!line||
    !Number.isSafeInteger(line.amount)||(line.currency!=null&&line.currency!==expectedCurrency)))
  fail('STRIPE_PREVIEW_INVALID_LINES');
 const adjustments=invoice.lines.data.filter(line=>line?.parent?.subscription_item_details?.proration===true || line?.proration===true);
 return Object.freeze({
  currency:invoice.currency,amountDueCents:invoice.amount_due,totalCents:invoice.total,
  creditCents:adjustments.filter(line=>Number.isSafeInteger(line.amount)&&line.amount<0).reduce((sum,line)=>sum+line.amount,0),
  additionalChargeCents:adjustments.filter(line=>Number.isSafeInteger(line.amount)&&line.amount>0).reduce((sum,line)=>sum+line.amount,0),
  previewOnly:true,requiresConfirmation:true,source:'stripe_test_invoice_preview'
 });
}
