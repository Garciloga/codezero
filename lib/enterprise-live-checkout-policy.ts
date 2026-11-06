import {ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS,enterpriseLiveCatalogQuotes,
 enterpriseModularLivePaymentsEnabled} from './enterprise-modular-live-stripe-preflight.ts';

/** Fixed approved-SKU allowlist. Never accept an arbitrary Price ID, bundle or amount. */
export function enterpriseLiveCheckoutSelection(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_ENTERPRISE_SELECTION');
 const s=value as Record<string,unknown>;
 if(typeof s.sku!=='string'||!Number.isSafeInteger(s.seats)||
    (s.seats as number)<5||(s.seats as number)>1000)
  throw Error('INVALID_ENTERPRISE_SELECTION');
 const spec=ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS.find(x=>x.priceId===s.sku);
 if(!spec)throw Error('UNKNOWN_ENTERPRISE_PRICE');
 const quote=enterpriseLiveCatalogQuotes().find(q=>q.priceId===spec.priceId);
 if(!quote||quote.annualSeatCents!==spec.annualSeatCents)
  throw Error('ENTERPRISE_CATALOG_MISMATCH');
 const annualSubtotalCents=spec.annualSeatCents*(s.seats as number);
 if(!Number.isSafeInteger(annualSubtotalCents))throw Error('ENTERPRISE_AMOUNT_OVERFLOW');
 return {priceId:spec.priceId,lookupKey:quote.lookupKey,
  quantity:s.seats as number,annualUnitCents:spec.annualSeatCents,
  annualSubtotalCents,currency:'mxn' as const,name:spec.name};
}

/**
 * Policy is false in current code because module inventory, invoice delivery
 * and entitlement delivery are not certified. Never bypass this via env.
 */
export function enterpriseLiveCheckoutGate(env:Record<string,string|undefined>=process.env){
 return enterpriseModularLivePaymentsEnabled(env);
}
