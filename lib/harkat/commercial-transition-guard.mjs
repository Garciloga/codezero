/** Narrow retirement guard for known legacy acquisition material; no authorization. */
export function legacyEnterprisePromotion(input){
 if(!input||!["marketing","product_update"].includes(input.category))return [];
 const s=(String(input.subject??"")+"\n"+String(input.body??"")).normalize("NFKC").toLowerCase();
 const reasons=[];
 if(/\bworkforce\s+rh\s+mensual\b|\basientos\s+(?:starter|pro)\s*:|\benterprise\s+base\b|\/teams\/seats(?:[/?#\s)]|$)|\b(?:48|40|249|699)\s*(?:mxn\s*)?(?:por|per)\s*(?:asiento|seat|empleado|employee)\b/u.test(s))reasons.push("LEGACY_ENTERPRISE_TARIFF");
 if(Array.isArray(input.attachments)&&input.attachments.some(a=>typeof a?.filename==="string"&&a.filename.normalize("NFKC").toLowerCase()==="garciloga_dossier_comercial_2026.pdf"))reasons.push("LEGACY_DOSSIER_REVIEW_REQUIRED");
 return reasons;
}
