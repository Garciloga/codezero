/** Pure commercial proposal; never used as an authorization or checkout source. */
export function moduleDisposition(catalog, planKey, moduleKey) {
 const index=catalog.plans.findIndex(p=>p.key===planKey);
 const mod=catalog.modules.find(m=>m.key===moduleKey);
 if(index<0||!mod)throw new Error("UNKNOWN_PLAN_OR_MODULE");
 if(planKey==="free")return mod.freeAccess==="limited"?"limited": "not_included";
 if(mod.includedFrom!==null&&index>=catalog.plans.findIndex(p=>p.key===mod.includedFrom))return "included_target";
 return "separate_quote";
}

export function quotePricing360(catalog, request) {
 if(!request||typeof request!=="object")throw new Error("INVALID_REQUEST");
 const plan=catalog.plans.find(p=>p.key===request.plan);
 if(!plan)throw new Error("UNKNOWN_PLAN");
 const {seats,interval}=request;
 if(interval!=="month"&&interval!=="year")throw new Error("INVALID_INTERVAL");
 if(!Number.isSafeInteger(seats)||seats<plan.minSeats||seats>(plan.maxSeats??100000))throw new Error("INVALID_SEATS");
 const selections=request.modules??[];
 if(!Array.isArray(selections)||selections.some(k=>typeof k!=="string"))throw new Error("INVALID_MODULES");
 const unique=[...new Set(selections)];
 const included=[],pending=[];
 for(const key of unique){
  const status=moduleDisposition(catalog,plan.key,key);
  if(status==="not_included")throw new Error("FREE_MODULE_NOT_AVAILABLE");
  if(status==="limited"||status==="included_target")included.push(key);
  else pending.push(key);
 }
 const monthlyPerSeatCents=interval==="year"?plan.annualMonthlyCents:plan.monthlyCents;
 const monthlyEquivalentCents=monthlyPerSeatCents*seats;
 const baseIntervalCents=monthlyEquivalentCents*(interval==="year"?12:1);
 if(!Number.isSafeInteger(baseIntervalCents))throw new Error("AMOUNT_OVERFLOW");
 return {version:catalog.version,currency:catalog.currency,plan:plan.key,seats,interval,monthlyPerSeatCents,monthlyEquivalentCents,baseIntervalCents,annualSavingsCents:interval==="year"?(plan.monthlyCents-plan.annualMonthlyCents)*seats*12:0,
  includedModules:included,pendingModules:pending,requiresCustomQuote:plan.customQuote||pending.length>0,
  finalTotalCents:null,excludesTax:true,canPurchase:false,grantsEntitlements:false,status:"simulation_only"};
}
