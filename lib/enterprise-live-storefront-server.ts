import 'server-only';
import {createAdminSupabase} from './admin';
import {enterpriseLiveCheckoutGate} from './enterprise-live-checkout-policy.ts';
import {ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE,enterpriseLiveCatalogQuotes} from './enterprise-modular-live-stripe-preflight.ts';
import {assertEnterpriseLiveSkuCertified} from './enterprise-live-sku-certification-policy.ts';

/** Server-only display gate. Checkout independently revalidates the full certificate and live Price. */
export async function certifiedEnterpriseOffers(){
 if(!enterpriseLiveCheckoutGate())return [];
 const candidates=[
  {priceId:ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE.priceId,
   name:ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE.name,
   interval:'month' as const,unitAmountCents:ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE.unitSeatCents,
   lookupKey:ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE.lookupKey},
  ...enterpriseLiveCatalogQuotes().filter(x=>x.base==='enterprise').map(x=>({
   priceId:x.priceId,name:x.name,interval:'year' as const,
   unitAmountCents:x.annualSeatCents,lookupKey:x.lookupKey
  }))
 ];
 const {data,error}=await createAdminSupabase().from('enterprise_live_sku_certifications')
  .select('sku_key,stripe_price_id,entitlement_keys,certified,certification_version,certified_by,certified_at')
  .eq('certified',true).in('sku_key',candidates.map(x=>x.lookupKey));
 if(error||!data)return [];
 return candidates.filter(candidate=>{
  const row=data.find(item=>item.sku_key===candidate.lookupKey);
  try{
   assertEnterpriseLiveSkuCertified(row??null,{
    skuKey:candidate.lookupKey,priceId:candidate.priceId
   });
   return true;
  }catch{return false;}
 }).map(({priceId,name,interval,unitAmountCents})=>({priceId,name,interval,unitAmountCents}));
}


