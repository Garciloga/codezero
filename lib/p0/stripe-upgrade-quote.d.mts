export type StripeTestUpgradeIntent={
 kind:'preview_only';subscriptionId:string;subscriptionItemId:string;oldPlan:'starter';newPlan:'pro';
 newPriceId:string;currency:'mxn'|'usd';interval:'month';prorationDate:number;
 preservedItems:readonly {id:string;priceId:string;quantity:number}[];
 stripePreviewRequired:true;customerConfirmationRequired:true;
 paymentBehavior:'pending_if_incomplete';prorationBehavior:'always_invoice';
};
export type StripeTestUpgradeParameters={
 subscription:string;
 subscription_details:{
  items:{id:string;price:string;quantity:number}[];
  proration_date:number;
  proration_behavior:'always_invoice';
 };
};
export function prepareStripeTestUpgrade(args:{
 subscription:unknown;customerId:string;currentPriceId:string;targetPriceId:string;now:number
}):Readonly<{intent:StripeTestUpgradeIntent;parameters:StripeTestUpgradeParameters}>;
export type StripeTestQuoteSummary=Readonly<{
 currency:'mxn'|'usd';amountDueCents:number;totalCents:number;creditCents:number;
 additionalChargeCents:number;previewOnly:true;requiresConfirmation:true;source:'stripe_test_invoice_preview';
}>;
export function summarizeStripeUpgradePreview(invoice:unknown,expectedCurrency:string):StripeTestQuoteSummary;