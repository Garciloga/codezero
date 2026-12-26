import {ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS,ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE,enterpriseLiveCatalogQuotes,
 enterpriseModularLivePaymentsEnabled} from './enterprise-modular-live-stripe-preflight.ts';

/** Fixed approved-SKU allowlist. Never accept an arbitrary Price ID, bundle or amount. */
export function enterpriseLiveCheckoutSelection(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_ENTERPRISE_SELECTION');
 const s=value as Record<string,unknown>;
 if(typeof s.sku!=='string'||!Number.isSafeInteger(s.seats)||
    (s.seats as number)<5||(s.seats as number)>1000)
  throw Error('INVALID_ENTERPRISE_SELECTION');
 const spec=ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS.find(x=>x.priceId===s.sku);
 const monthly=s.sku===ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE.priceId
  ?ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE:null;
 if(!spec&&!monthly)throw Error('UNKNOWN_ENTERPRISE_PRICE');
 const annual=spec?enterpriseLiveCatalogQuotes().find(q=>q.priceId===spec.priceId):null;
 if(spec&&(!annual||annual.annualSeatCents!==spec.annualSeatCents))
  throw Error('ENTERPRISE_CATALOG_MISMATCH');
 const unitAmountCents=spec?spec.annualSeatCents:monthly!.unitSeatCents;
 const subtotalCents=unitAmountCents*(s.seats as number);
 if(!Number.isSafeInteger(subtotalCents))throw Error('ENTERPRISE_AMOUNT_OVERFLOW');
 const interval=spec?'year' as const:'month' as const;
 const lookupKey=spec?annual!.lookupKey:monthly!.lookupKey;
 return {priceId:spec?.priceId??monthly!.priceId,lookupKey,
  quantity:s.seats as number,unitAmountCents,subtotalCents,interval,
  // Backward-compatible annual aliases used by the existing annual test suite.
  annualUnitCents:unitAmountCents,annualSubtotalCents:subtotalCents,
  currency:'mxn' as const,name:spec?.name??monthly!.name};
}

/**
 * Policy is false in current code because module inventory, invoice delivery
 * and entitlement delivery are not certified. Never bypass this via env.
 */
export function enterpriseLiveCheckoutGate(env:Record<string,string|undefined>=process.env){
 return enterpriseModularLivePaymentsEnabled(env);
}
