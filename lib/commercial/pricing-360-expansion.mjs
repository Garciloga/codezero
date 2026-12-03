/** Internal draft simulation only. Never use to charge or grant access. */
export function estimateExpansion(base,policy,req){
 if(policy.status!=="internal_proposal_only"||policy.baseCatalogVersion!==base.version)throw Error("POLICY_VERSION");
 if(!req||typeof req!=="object")throw Error("INVALID_REQUEST");
 const {country,plan,interval,seats}=req;
 if(typeof country!=="string"||!/^[A-Z]{2}$/.test(country)||!["month","year"].includes(interval))throw Error("INVALID_MARKET_OR_INTERVAL");
 if(!Number.isSafeInteger(seats)||seats<1||seats>100000)throw Error("INVALID_SEATS");
 const standalone=plan==="standalone";
 const p=base.plans.find(x=>x.key===plan);
 if(!standalone&&(!p||seats<p.minSeats||seats>(p.maxSeats??100000)))throw Error("INVALID_PLAN_OR_SEATS");
 const region=policy.regions.find(x=>x.countries.includes(country));
 const currency=region?.currency??null;
 const annualSeat=standalone?0:region?.baseSource==="approved_mxn_catalog"?p.annualMonthlyCents:region?.annualMonthlyCents?.[plan]??null;
 const months=interval==="year"?12:1;
 const monthlySeat=annualSeat===null?null:interval==="year"?annualSeat:!standalone&&region?.baseSource==="approved_mxn_catalog"?p.monthlyCents:Math.round(annualSeat*125/100);
 const baseCents=monthlySeat===null?null:monthlySeat*seats*months;
 let volumeDiscountCents=0;
 if(baseCents!==null&&!standalone&&interval===policy.volume.interval&&policy.volume.eligiblePlans.includes(plan)&&seats<policy.volume.customQuoteFrom){
  for(const band of policy.volume.bands){
   const qty=Math.max(0,Math.min(seats,band.to)-band.from+1);
   volumeDiscountCents+=Math.floor(qty*monthlySeat*months*band.percent/100);
  }
 }
 const items=req.modules??[];
 if(!Array.isArray(items)||items.length>base.modules.length)throw Error("INVALID_MODULES");
 if(standalone&&!items.length)throw Error("STANDALONE_REQUIRES_MODULE");
 if(plan==="free"&&items.length)throw Error("FREE_NO_PAID_ADDONS");
 const seen=new Set(),lines=[];
 let recurringCents=0,oneTimeCents=0;
 for(const item of items){
  if(!item||typeof item.key!=="string"||seen.has(item.key)||!Number.isSafeInteger(item.quantity)||item.quantity<1||item.quantity>100000)throw Error("INVALID_OR_DUPLICATE_MODULE");
  seen.add(item.key);
  const mod=base.modules.find(x=>x.key===item.key);
  if(!mod)throw Error("UNKNOWN_MODULE");
  const offer=policy.addons.find(x=>x.key===item.key);
  if(["seat","seat_and_usage","specialist_license"].includes(mod.unit)&&item.quantity>seats)throw Error("MODULE_QUANTITY_EXCEEDS_SEATS");
  if(["organization","organization_and_usage"].includes(mod.unit)&&item.quantity!==1)throw Error("ONE_ORGANIZATION_PER_QUOTE");
  const included=!standalone&&mod.includedFrom!==null&&base.plans.findIndex(x=>x.key===plan)>=base.plans.findIndex(x=>x.key===mod.includedFrom);
  if(included){
   lines.push({key:item.key,quantity:item.quantity,status:"included_target",amountCents:0,externalUsageQuote:offer?.externalUsageQuote??false});
   continue;
  }
  if(!offer||currency!==policy.addonCurrency||standalone&&!offer.standaloneAllowed){
   lines.push({key:item.key,quantity:item.quantity,status:"custom_quote",amountCents:null});continue;
  }
  if(item.quantity<offer.minQuantity)throw Error("MODULE_MINIMUM_QUANTITY");
  const unit=offer.kind==="one_time"?offer.annualMonthlyOrOneTimeCents:interval==="year"?offer.annualMonthlyOrOneTimeCents:Math.round(offer.annualMonthlyOrOneTimeCents*125/100);
  const amount=unit*item.quantity*(offer.kind==="one_time"?1:months);
  if(!Number.isSafeInteger(amount))throw Error("AMOUNT_OVERFLOW");
  if(offer.kind==="one_time")oneTimeCents+=amount;else recurringCents+=amount;
  lines.push({key:item.key,quantity:item.quantity,status:"draft_reference",kind:offer.kind,amountCents:amount,externalUsageQuote:offer.externalUsageQuote});
 }
 const knownSubtotalCents=baseCents===null?null:baseCents-volumeDiscountCents+recurringCents+oneTimeCents;
 if(knownSubtotalCents!==null&&!Number.isSafeInteger(knownSubtotalCents))throw Error("AMOUNT_OVERFLOW");
 return {version:policy.version,country,currency,plan,interval,seats,baseCents,volumeDiscountCents,recurringCents,oneTimeCents,lines,knownSubtotalCents,finalTotalCents:null,requiresCustomQuote:!region||p?.customQuote===true||seats>=policy.volume.customQuoteFrom||lines.some(l=>l.status==="custom_quote"||l.externalUsageQuote),requiresCostReview:true,requiresOwnerApproval:true,canPurchase:false,grantsEntitlements:false,excludesTax:true,status:"internal_proposal_only"};
}
