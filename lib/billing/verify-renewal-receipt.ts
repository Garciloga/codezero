import {BASE_PRICES} from '../modular-offers.ts';
import {validSeatQuantity} from '../seat-policy.ts';

/**
 * Side-effect-free TEST-mode gate for a pending Billing renewal receipt.
 * It accepts ONLY snapshots assembled from independently retrieved Stripe
 * objects by trusted server code AFTER Stripe signature verification.
 * Not a signature verifier or an authoritative record of payment on its own.
 */
export type ScheduledReduction={
 id:string;organizationId:string;subscriptionId:string;customerId:string;
 scheduleId:string;plan:'starter'|'pro';targetSeats:number;
 effectiveAt:string;status:'scheduled'|'processing'|'pending'|'needs_reconciliation'|'applied'|'cancelled';
};
export type VerifiedRenewalInvoice={
 livemode:boolean;webhookSignatureValid:boolean;invoiceRetrieved:boolean;paymentSourceVerified:boolean;
 eventId:string;invoiceId:string;status:string;paidOutOfBand:boolean;
 customerId:string;subscriptionId:string;scheduleId:string|null;
 periodStart:string;periodEnd:string;verifiedAt:string;
 currency:string;subtotalCents:number;amountPaidCents:number;taxCents:number;
 lines:readonly {priceId:string;quantity:number;subtotalCents:number}[];
};
export type RenewalPriceIds={starter:string;pro:string};
const ID=/^[A-Za-z0-9_]+$/;
function providerId(value:string,prefix:string){
 return typeof value==='string'&&value.startsWith(prefix)&&value.length>prefix.length+3&&ID.test(value);
}
function instant(value:string){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)||!Number.isFinite(Date.parse(value)))throw Error('INVALID_RENEWAL_TIMESTAMP');
 const canonical=new Date(value).toISOString();
 if(value!==canonical&&value!==canonical.replace(/\.000Z$/,'Z'))throw Error('INVALID_RENEWAL_TIMESTAMP');
 return Date.parse(value);
}
export function verifyStripeTestRenewalReceipt(intent:ScheduledReduction,invoice:VerifiedRenewalInvoice,prices:RenewalPriceIds){
 if(invoice.livemode!==false)throw Error('TEST_ONLY_RECEIPT');
 if(!invoice.webhookSignatureValid||!invoice.invoiceRetrieved||!invoice.paymentSourceVerified)throw Error('UNVERIFIED_PROVIDER_EVIDENCE');
 if(intent.status!=='scheduled')throw Error('INTENT_NOT_SCHEDULED');
 if(!providerId(intent.subscriptionId,'sub_')||!providerId(intent.customerId,'cus_')||
    !providerId(intent.scheduleId,'sub_sched_')||!providerId(invoice.eventId,'evt_')||
    !providerId(invoice.invoiceId,'in_'))throw Error('INVALID_STRIPE_REFERENCE');
 if(invoice.customerId!==intent.customerId||invoice.subscriptionId!==intent.subscriptionId||
    invoice.scheduleId!==intent.scheduleId)throw Error('RENEWAL_OWNER_MISMATCH');
 const due=instant(intent.effectiveAt),now=instant(invoice.verifiedAt);
 const start=instant(invoice.periodStart),end=instant(invoice.periodEnd);
 // A paid invoice from a later renewal or a historic cycle does not
 // discharge THIS reduction. Stripe line service period must begin at due.
 if(now<due||start!==due||end<=start||now<start||now>=end)throw Error('RENEWAL_PERIOD_NOT_DUE');
 if(invoice.status!=='paid'||invoice.paidOutOfBand)throw Error('UNVERIFIED_PAID_INVOICE');
 if(!['starter','pro'].includes(intent.plan)||!validSeatQuantity(intent.targetSeats))throw Error('INVALID_PAID_TEAM_PLAN');
 const expectedPrice=prices[intent.plan];
 if(!providerId(expectedPrice,'price_')||invoice.lines.length!==1||
    invoice.lines[0].priceId!==expectedPrice||invoice.lines[0].quantity!==intent.targetSeats)throw Error('RENEWAL_LINE_MISMATCH');
 const expected=BASE_PRICES[intent.plan]*intent.targetSeats;
 const line=invoice.lines[0];
 if(invoice.currency!=='mxn'||!Number.isSafeInteger(invoice.subtotalCents)||!Number.isSafeInteger(invoice.amountPaidCents)||
    !Number.isSafeInteger(invoice.taxCents)||invoice.taxCents<0||line.subtotalCents!==expected||
    invoice.subtotalCents!==expected||invoice.amountPaidCents!==expected+invoice.taxCents)throw Error('RENEWAL_AMOUNT_MISMATCH');
 return {
  intentId:intent.id,eventId:invoice.eventId,invoiceId:invoice.invoiceId,
  subscriptionId:intent.subscriptionId,scheduleId:intent.scheduleId,
  periodStart:invoice.periodStart,periodEnd:invoice.periodEnd,
  paidBaseCents:expected,paidTaxCents:invoice.taxCents,
  applyStripe:false as const,requiresContractSync:true as const
 };
}
