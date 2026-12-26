/**
 * Pure, pre-charge authorization gate for Enterprise Modular LIVE SKUs.
 * Stripe Product/Price "active" means catalog visibility, NOT permission to bill.
 * The signed invoice consumer performs independent certification checks again.
 */
export type EnterpriseLiveSkuCertificate = {
  sku_key:string;
  stripe_price_id:string;
  entitlement_keys:string[]|null;
  certified:boolean;
  certification_version:string|null;
  certified_by:string|null;
  certified_at:string|null;
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validEntitlement=/^[a-z][a-z0-9_]{1,62}$/;

/** A certificate is usable only when exact price, SKU, owner and nonempty rights match. */
export function assertEnterpriseLiveSkuCertified(
  record:EnterpriseLiveSkuCertificate|null,
  expected:{skuKey:string;priceId:string}
):{certifiedBy:string;entitlementKeys:readonly string[]}{
  if(!record||record.sku_key!==expected.skuKey||
    record.stripe_price_id!==expected.priceId||
    record.certified!==true||
    !record.certification_version?.trim()||
    !record.certified_by||!uuid.test(record.certified_by)||
    !record.certified_at||!Number.isFinite(Date.parse(record.certified_at)))
    throw Error('ENTERPRISE_SKU_RIGHTS_UNCERTIFIED');
  const keys=record.entitlement_keys;
  if(!Array.isArray(keys)||keys.length<1||keys.length>24||
     keys.some(key=>typeof key!=='string'||!validEntitlement.test(key))||
     new Set(keys).size!==keys.length)
    throw Error('ENTERPRISE_SKU_RIGHTS_INVALID');
  return {certifiedBy:record.certified_by,entitlementKeys:keys};
}
