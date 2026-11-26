/** Advisory editorial check; never a publishing authorization. */
export function validateMarketingDraft(catalog,policy,draft){
 if(!catalog||policy?.version!==catalog.version||policy.pricePromotionEnabled!==false||policy.checkoutEnabled!==false||catalog.checkoutEnabled!==false||policy.publicationStatus!=="draft_release_blocked")throw Error("COMMERCIAL_POLICY_INVALID");
 if(!Array.isArray(policy.prices)||policy.prices.length!==catalog.plans.length||catalog.plans.some(p=>{const r=policy.prices.find(q=>q.key===p.key);return !r||r.monthlyCents!==p.monthlyCents||r.annualMonthlyCents!==p.annualMonthlyCents||r.annualTotalCents!==p.annualMonthlyCents*12||r.minSeats!==p.minSeats||r.maxSeats!==p.maxSeats||r.customQuote!==p.customQuote}))throw Error("COMMERCIAL_PRICE_DRIFT");
 if(!draft||typeof draft.text!=="string"||!["es","en","pt","fr"].includes(draft.locale)||!["enterprise_acquisition","individual_training","talent","existing_contract"].includes(draft.scope))throw Error("DRAFT_INVALID");
 const reasons=[];
 if(draft.scope==="enterprise_acquisition"){
 const s=draft.text.normalize("NFKC").toLowerCase();
 if(/(?:[$€£¥]|(?:\bmxn\b|\busd\b|\beur\b|\bbrl\b|\bcad\b|\bgbp\b)\s*\d|\d[\d.,]*\s*(?:mxn|usd|eur|brl|cad|gbp|pesos|dollars|euros|reais|libra(?:s)?)\b|\b\d+\s*%)/iu.test(s))reasons.push("PRICES_NOT_AUTHORIZED_FOR_PROMOTION");
 if(/enterprise\s+base|\bcore\b|\bworkforce\b|\bcomplete\s+360\b|\b(?:20|30|40|48|58|68|80)\s*(?:por|per|\/)\s*(?:seat|empleado|employee|licencia|user|usuario)/iu.test(s))reasons.push("LEGACY_ENTERPRISE_OFFER");
 if(/\/teams\/seats|\/planes-empresa|checkout|pagar ahora|buy now|contratar ahora|comprar ahora|pague agora|acheter maintenant/iu.test(s))reasons.push("UNVERIFIED_PURCHASE_CTA");
 if(draft.claimsCertified===true||draft.claimsAvailableModules===true)reasons.push("UNVERIFIED_AVAILABILITY");
 }
 return {status:reasons.length?"needs_revision":"editorial_review_required",reasons,canPublish:false,canSend:false,requiresHumanReview:true};
}
