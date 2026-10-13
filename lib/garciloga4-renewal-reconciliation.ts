/**
 * Garciloga 4.0 / F02-F03-F06-F10 — deterministic renewal reconciliation.
 *
 * This does not make provider calls or grant access. The caller must first
 * verify the Stripe signature and retrieve the current subscription/invoice
 * with a TEST-only Stripe client in the isolated environment.
 * The authoritative DB write must be atomic and bound to the same tenant.
 */
export type RenewalEventType = "invoice.paid" | "invoice.payment_failed";
export type RenewalInvoice = {
  id: string;
  /** Stripe may add statuses; ONLY the literal paid grants renewal. */
  status: string;
  customerId: string;
  subscriptionId: string;
  /** Found in the invoice lines, not just in subscription metadata. */
  billedPriceIds: readonly string[];
};
export type RenewalSubscription = {
  id: string;
  customerId: string;
  latestInvoiceId: string | null;
  status: string;
  /** The unique BASE item, never the optional add-on item. */
  basePriceId: string | null;
  basePeriodStart: string | null;
  basePeriodEnd: string | null;
};
export type RenewalAccount = {
  stripeSubscriptionId: string | null;
  stripeCustomerId: string | null;
  paidAccessUntil: string | null;
};
export type RenewalDecision =
  | { action: "ignore"; reason: "wrong_owner"|"stale_invoice"|"invalid_period"|"unconfirmed_payment"|"unrecognized_plan"|"provider_already_recovered" }
  | { action: "renewed"; paidAccessUntil: string; billingStatus: "active" }
  | { action: "payment_failed"; paidAccessUntil: string | null; billingStatus: "past_due" };

const validId=(value:string,prefix:string)=>new RegExp("^"+prefix+"_[A-Za-z0-9]+$").test(value);
const parseIso=(value:string|null)=>{
  if(!value)return null;
  const n=Date.parse(value);
  return Number.isFinite(n)&&new Date(n).toISOString()===value?n:null;
};

/**
 * A retry notification is not proof of debt if the provider has already
 * recovered. An earlier invoice is never allowed to change the current cycle.
 * An invoice with mismatched price/customer/subscription cannot create access.
 * No Stripe metadata alone is ever sufficient for an entitlement.
 */
export function decideRenewal(input:{
  eventType:RenewalEventType;
  invoice:RenewalInvoice;
  subscription:RenewalSubscription;
  account:RenewalAccount;
  allowedBasePriceIds:readonly string[];
}):RenewalDecision{
  const {eventType,invoice,subscription,account,allowedBasePriceIds}=input;
  if(!validId(invoice.id,"in")||!validId(subscription.id,"sub")||
    !validId(subscription.customerId,"cus")||
    !account.stripeSubscriptionId||account.stripeSubscriptionId!==subscription.id||
    !account.stripeCustomerId||account.stripeCustomerId!==subscription.customerId||
    invoice.customerId!==subscription.customerId||invoice.subscriptionId!==subscription.id)
    return {action:"ignore",reason:"wrong_owner"};
  if(subscription.latestInvoiceId!==invoice.id)
    return {action:"ignore",reason:"stale_invoice"};
  if(!subscription.basePriceId||
    !allowedBasePriceIds.includes(subscription.basePriceId)||
    !invoice.billedPriceIds.includes(subscription.basePriceId))
    return {action:"ignore",reason:"unrecognized_plan"};
  const start=parseIso(subscription.basePeriodStart),end=parseIso(subscription.basePeriodEnd);
  if(start===null||end===null||end<=start||end-start>370*86400000)
    return {action:"ignore",reason:"invalid_period"};
  const existing=parseIso(account.paidAccessUntil);
  // Fail closed for invalid local timestamps, rather than lowering or
  // accidentally extending a paid entitlement.
  if(account.paidAccessUntil!==null&&existing===null)
    return {action:"ignore",reason:"invalid_period"};

  if(eventType==="invoice.payment_failed"){
    if(invoice.status==="paid"||["active","trialing"].includes(subscription.status))
      return {action:"ignore",reason:"provider_already_recovered"};
    if(!["past_due","unpaid"].includes(subscription.status))
      return {action:"ignore",reason:"unconfirmed_payment"};
    return {action:"payment_failed",billingStatus:"past_due",
      paidAccessUntil:account.paidAccessUntil};
  }
  if(invoice.status!=="paid"||subscription.status!=="active")
    return {action:"ignore",reason:"unconfirmed_payment"};
  return {action:"renewed",billingStatus:"active",
    paidAccessUntil:new Date(Math.max(end,existing??0)).toISOString()};
}
