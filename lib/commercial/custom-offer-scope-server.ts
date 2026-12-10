import 'server-only';
import {createAdminSupabase} from '../admin';
import type {CustomOffer} from './custom-offer-policy.mjs';
import {resolveCertifiedCustomScope,auditCustomScopeExistingRights} from './custom-offer-scope-policy.mjs';
type Admin=ReturnType<typeof createAdminSupabase>;

/** Read the actual entitlement catalog, not the marketing catalog, and refuse
 * to charge when the current tenant would have unexpected legacy rights.
 * This function does not modify or revoke any existing grants. A null tenant
 * is a quote-only preflight for a not-yet-created organization; the caller
 * must repeat the check with the actual tenant before charging.
 */
export async function requireCustomOfferScope(admin:Admin,offer:CustomOffer,organizationId:string|null){
 const [cert,mappings,rights]=await Promise.all([
  admin.from('custom_commercial_offer_certifications')
   .select('offer_id,module_keys,certified_by,certified_at,version,revoked_at')
   .eq('offer_id',offer.id).maybeSingle(),
  admin.from('custom_commercial_offer_module_mappings')
   .select('offer_id,module_key,certification_version,mapping_kind,catalog_key,entitlement_keys')
   .eq('offer_id',offer.id).limit(65),
  organizationId===null?Promise.resolve({data:[],error:null}):admin.from('organization_module_entitlements')
   .select('entitlement_key,active,valid_until,sources').eq('organization_id',organizationId).limit(501)
 ]);
 if(cert.error||!cert.data||mappings.error||!mappings.data||mappings.data.length>64||
   rights.error||!rights.data||rights.data.length>500)throw Error('CUSTOM_SCOPE_UNAVAILABLE');
 const releases=await admin.from('custom_offer_module_releases')
  .select('module_key,mapping_kind,catalog_key,entitlement_keys,verified_by,revoked_at')
  .in('module_key',[...offer.coreModules,...offer.extraModules]);
 if(releases.error||!releases.data||releases.data.length!==mappings.data.length||
   mappings.data.some(m=>{
    const r=releases.data!.find(x=>x.module_key===m.module_key);
    return !r||r.revoked_at||r.verified_by!==offer.ownerId||r.mapping_kind!==m.mapping_kind||
     r.catalog_key!==m.catalog_key||!Array.isArray(r.entitlement_keys)||!Array.isArray(m.entitlement_keys)||
     r.entitlement_keys.length!==m.entitlement_keys.length||
     m.entitlement_keys.some((k:string)=>!r.entitlement_keys.includes(k));
   }))throw Error('CUSTOM_SCOPE_RELEASE_CHANGED');
 const catalogKeys=mappings.data.flatMap(m=>typeof m.catalog_key==='string'?[m.catalog_key]:[]);
 const result=catalogKeys.length?await admin.from('commercial_modules')
  .select('key,active,product,kind,seat_based,entitlement_keys').in('key',catalogKeys):{data:[],error:null};
 if(result.error||!result.data)throw Error('CUSTOM_SCOPE_CATALOG_UNAVAILABLE');
 const c=cert.data;
 const scope=resolveCertifiedCustomScope({
  offer,certificate:{offerId:c.offer_id,certifiedBy:c.certified_by,moduleKeys:c.module_keys,version:c.version,
   certifiedAt:c.certified_at,revokedAt:c.revoked_at},
  mappings:mappings.data.map(m=>({offerId:m.offer_id,moduleKey:m.module_key,certificationVersion:m.certification_version,
   kind:m.mapping_kind,catalogKey:m.catalog_key,entitlementKeys:m.entitlement_keys})),
  catalog:result.data.map(m=>({key:m.key,active:m.active,product:m.product,kind:m.kind,
   seatBased:m.seat_based,entitlementKeys:m.entitlement_keys}))
 });
 // Capture a single instant for both checks to avoid inconsistent expiry decisions.
 const nowMs=Date.now();
 const audit=auditCustomScopeExistingRights(scope,rights.data.map(r=>({entitlementKey:r.entitlement_key,
  active:r.active,validUntil:r.valid_until})),nowMs);
 // Empty or malformed provenance must never be interpreted as authorization.
 // Existing legacy grants remain untouched and require explicit reconciliation.
 if(!audit.permitted||rights.data.some(r=>r.active&&(r.valid_until==='infinity'||Date.parse(r.valid_until)>nowMs)&&
  (!Array.isArray(r.sources)||r.sources.length===0||r.sources.some((source:unknown)=>
   typeof source!=='string'||!source.trim()||source!==source.trim()||
   source.indexOf(':')<=0||!source.slice(0,source.indexOf(':')).trim()||
   !source.slice(source.indexOf(':')+1).trim()))))
  throw Error('CUSTOM_SCOPE_LEGACY_RIGHTS_REVIEW_REQUIRED');
 return scope;
}
