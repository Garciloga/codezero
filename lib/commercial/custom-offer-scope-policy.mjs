/**
 * Commercial module keys are labels, not authorization keys.
 * Resolve only owner-certified mappings against a trusted, current DB catalog.
 * No default mapping, no public plan inheritance, no inferred extras.
 */
const validKey = k => typeof k === 'string' && /^[a-z][a-z0-9_]{1,62}$/.test(k);
const uniqueKeys = a => Array.isArray(a) && a.length > 0 && a.every(validKey) && new Set(a).size === a.length;
const equalSet = (a,b) => uniqueKeys(a) && uniqueKeys(b) && a.length === b.length && a.every(k=>b.includes(k));
const fail = code => {throw Error(code);};

/** Mapping is supplied by a server-only certification repository. Each
 * selected module must be accounted for, including structural Core modules.
 * A structural module is not a paid entitlement and must have been separately
 * certified as such; a paid module must resolve to exact canonical rights.
 */
export function resolveCertifiedCustomScope({offer,certificate,mappings,catalog,nowMs=Date.now()}){
 const selected=[...(offer?.coreModules??[]),...(offer?.extraModules??[])];
 if(!uniqueKeys(selected)||!offer?.id||!offer?.ownerId||
   certificate?.offerId!==offer.id||certificate.certifiedBy!==offer.ownerId||
   certificate.revokedAt!=null||typeof certificate.version!=='string'||!certificate.version.trim()||
   !Number.isFinite(Date.parse(certificate.certifiedAt))||Date.parse(certificate.certifiedAt)>nowMs||
   !equalSet(certificate.moduleKeys,selected)||!Array.isArray(mappings)||!Array.isArray(catalog)||
   mappings.length!==selected.length||!equalSet(mappings.map(m=>m.moduleKey),selected))
  fail('CUSTOM_SCOPE_UNCERTIFIED');
 const structural=[],items=[],rights=new Set(),usedCatalog=new Set();
 for(const m of mappings){
  if(m.offerId!==offer.id||m.certificationVersion!==certificate.version)
   fail('CUSTOM_SCOPE_MAPPING_MISMATCH');
  if(m.kind==='structural'){
   if(m.moduleKey!=='organization'||m.catalogKey!==null||!Array.isArray(m.entitlementKeys)||m.entitlementKeys.length!==0)
    fail('CUSTOM_SCOPE_STRUCTURAL_INVALID');
   structural.push(m.moduleKey);continue;
  }
  if(m.kind!=='entitlement'||!validKey(m.catalogKey)||usedCatalog.has(m.catalogKey))
   fail('CUSTOM_SCOPE_MAPPING_INVALID');
  const matches=catalog.filter(c=>c.key===m.catalogKey);
  if(matches.length!==1)fail('CUSTOM_SCOPE_CATALOG_MISSING');
  const c=matches[0];
  const inventoryKey=m.moduleKey==="inventory_office"?"inventory_assets":m.moduleKey==="inventory_business"?"inventory_operations":null;
  if((inventoryKey||["inventory_assets","inventory_operations"].includes(c.key))&&
    (inventoryKey!==c.key||!c.seatBased||!equalSet(c.entitlementKeys,[c.key])))fail("CUSTOM_SCOPE_MAPPING_INVALID");
  if(c.active!==true||c.product!=='company'||c.kind!=='module'||
    typeof c.seatBased!=='boolean'||!equalSet(c.entitlementKeys,m.entitlementKeys))
   fail('CUSTOM_SCOPE_CATALOG_CHANGED');
  if(c.entitlementKeys.some(k=>rights.has(k)))fail('CUSTOM_SCOPE_OVERLAPPING_RIGHTS');
  usedCatalog.add(c.key);
  c.entitlementKeys.forEach(k=>rights.add(k));
  items.push({moduleKey:m.moduleKey,catalogKey:c.key,seatBased:c.seatBased,entitlementKeys:[...c.entitlementKeys]});
 }
 return {offerId:offer.id,version:certificate.version,structuralModules:structural,items,entitlementKeys:[...rights].sort()};
}

/** Preflight for existing tenant rights. Legacy/manual grants must not be
 * silently removed, nor can their presence be mistaken for contracted scope.
 * Review unexpected rights before permitting new custom checkout. */
export function auditCustomScopeExistingRights(scope,existingRights,nowMs=Date.now()){
 if(!Array.isArray(existingRights)||!Array.isArray(scope?.entitlementKeys))fail('CUSTOM_SCOPE_AUDIT_INVALID');
 const unexpected=[];
 for(const row of existingRights){
  if(!validKey(row.entitlementKey)||typeof row.active!=='boolean')fail('CUSTOM_SCOPE_AUDIT_INVALID');
  if(!row.active)continue;
  const until=row.validUntil==='infinity'?Infinity:Date.parse(row.validUntil);
  if(Number.isNaN(until))fail('CUSTOM_SCOPE_AUDIT_INVALID');
  if(until>nowMs&&!scope.entitlementKeys.includes(row.entitlementKey))unexpected.push(row.entitlementKey);
 }
 return {permitted:unexpected.length===0,unexpectedEntitlementKeys:[...new Set(unexpected)].sort()};
}
