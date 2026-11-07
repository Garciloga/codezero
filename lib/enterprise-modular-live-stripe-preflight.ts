import {quoteEnterpriseProposal,type EnterpriseQuoteRequest,ENTERPRISE_PROPOSAL_VERSION}
 from './enterprise-modular-pricing-proposal.ts';
import {enterprisePriceLookup} from './enterprise-stripe-test-proposal.ts';
import {ENTERPRISE_FEATURE_MAPPING,proposalModuleDetails}
 from './enterprise-feature-mapping-proposal.ts';
import {workspaceProductionEnabled} from './workspace-sandbox.ts';

/**
 * Stripe Live catalog exists, but is NOT sellable. This module reconciles
 * real Stripe objects to the draft quotation model without creating a
 * payment, enabling a plan, or granting any entitlement.
 */
export const ENTERPRISE_MODULAR_LIVE_PRODUCT_ID='prod_VZwf4aZhU93GD3';
export const ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS=[
 {name:'Essential',base:'essential',bundle:null,annualSeatCents:24000,priceId:'price_1UYmmP2M1CexOW4yejFCaVSr'},
 {name:'Growth',base:'growth',bundle:null,annualSeatCents:36000,priceId:'price_1UYmmS2M1CexOW4y3QHlrbrc'},
 {name:'Enterprise Base',base:'enterprise',bundle:null,annualSeatCents:48000,priceId:'price_1UYmmW2M1CexOW4yzKhrUvIM'},
 {name:'Workforce Bundle',base:'enterprise',bundle:'workforce',annualSeatCents:57600,priceId:'price_1UYmmZ2M1CexOW4yFMBBkd7U'},
 {name:'People & Growth',base:'enterprise',bundle:'people_growth',annualSeatCents:69600,priceId:'price_1UYmmc2M1CexOW4y83w1d7be'},
 {name:'Business 360',base:'enterprise',bundle:'business_360',annualSeatCents:81600,priceId:'price_1UYmmf2M1CexOW4yIFCM6GkO'},
 {name:'Garciloga Complete',base:'enterprise',bundle:'complete',annualSeatCents:96000,priceId:'price_1UYmmi2M1CexOW4ycEQepI2A'}
] as const;

/**
 * The approved MXN $40 monthly Enterprise Base Stripe Price is a separate
 * SKU. Do not represent it as a yearly prepayment.
 */
export const ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE={
 name:'Enterprise Base mensual',
 base:'enterprise',
 billingInterval:'month',
 unitSeatCents:4000,
 priceId:'price_1UYzDR2M1CexOW4yUpUhuXGx',
 lookupKey:'gc_enterprise_modular_v1_enterprise_custom_none_month'
} as const;

export type LiveCatalogPrice={
 id:string;active:boolean;livemode:boolean;product:string;lookup_key:string|null;
 currency:string;unit_amount:number|null;tax_behavior:string|null;
 recurring:{interval:string;interval_count?:number|null;usage_type?:string|null}|null;
};

export function enterpriseLiveCatalogQuotes(){
 return ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS.map(item=>{
  const request:EnterpriseQuoteRequest={seats:5,base:item.base,bundle:item.bundle,modules:[]};
  const quote=quoteEnterpriseProposal(request);
  if(quote.annualPrepayCents!==item.annualSeatCents*5 ||
     quote.proposalVersion!==ENTERPRISE_PROPOSAL_VERSION)
   throw Error('ENTERPRISE_LIVE_CATALOG_AMOUNT_CHANGED');
  return {...item,lookupKey:enterprisePriceLookup(request),
   annualMinimumCents:quote.annualPrepayCents};
 });
}

/** Unlike TEST, these prices are intentionally inactive until full delivery. */
export function auditStagedEnterpriseLivePrice(
 sku:(typeof ENTERPRISE_MODULAR_LIVE_STRIPE_SPECS)[number],
 price:LiveCatalogPrice|null
):string[]{
 const errors:string[]=[];
 if(!price)return ['LIVE_PRICE_MISSING'];
 const request:EnterpriseQuoteRequest={seats:5,base:sku.base,bundle:sku.bundle,modules:[]};
 if(price.id!==sku.priceId)errors.push('LIVE_PRICE_ID_MISMATCH');
 if(!price.livemode)errors.push('LIVE_PRICE_TEST_MODE');
 if(price.product!==ENTERPRISE_MODULAR_LIVE_PRODUCT_ID)errors.push('LIVE_PRICE_PRODUCT_MISMATCH');
 if(price.lookup_key!==enterprisePriceLookup(request))errors.push('LIVE_PRICE_LOOKUP_MISMATCH');
 if(price.currency!=='mxn'||price.unit_amount!==sku.annualSeatCents)errors.push('LIVE_PRICE_AMOUNT_MISMATCH');
 if(price.recurring?.interval!=='year'||(price.recurring.interval_count??1)!==1||
    (price.recurring.usage_type??'licensed')!=='licensed')
    errors.push('LIVE_PRICE_INTERVAL_MISMATCH');
 if(price.tax_behavior!=='exclusive')errors.push('LIVE_PRICE_TAX_BEHAVIOR_MISMATCH');
 if(price.active)errors.push('LIVE_PRICE_PREMATURELY_ACTIVE');
 return errors;
}

/**
 * The deployed ledger and license RPCs exist, but six proposed modules still
 * require rights inventory. Report their actual certification gaps separately:
 * an unsellable bundle does not block a future certified base SKU.
 */
export function enterpriseLiveReleaseBlockers(){
 const unverifiedModules=ENTERPRISE_FEATURE_MAPPING.filter(m=>
  !proposalModuleDetails(m.moduleKey).readyToSell
 ).map(m=>m.moduleKey);
 const missingInventory=ENTERPRISE_FEATURE_MAPPING.filter(m=>m.status==='needs_inventory').map(m=>m.moduleKey);
 return {unverifiedModules,missingInventory,
  missingPaidInvoicePersistence:false,missingEntitlementReconciliation:false,
  missingProductionQuoteStorage:false};
}
/** Paid renewals require a separate switch from accepting new customers. */
export function enterpriseModularLiveWebhooksEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return workspaceProductionEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_MODULAR_LIVE_WEBHOOK_VERIFIED==='1' &&
  env.GARCILOGA_ENTERPRISE_MODULAR_LIVE_SCHEMA_VERIFIED==='1' &&
  env.GARCILOGA_ENTERPRISE_MODULAR_LIVE_ENTITLEMENTS_VERIFIED==='1' &&
  typeof env.STRIPE_SECRET_KEY==='string'&&env.STRIPE_SECRET_KEY.startsWith('sk_live_');
}
/**
 * Checkout requires a second explicit switch. The Checkout server separately
 * checks live price, seat quantity, company and owner-certified SKU rights.
 */
export function enterpriseModularLivePaymentsEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseModularLiveWebhooksEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_MODULAR_LIVE_CHECKOUT==='1' &&
  env.GARCILOGA_ENTERPRISE_MODULAR_CERTIFIED_SKU_RELEASE==='1';
}
