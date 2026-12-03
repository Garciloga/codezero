/** Lifecycle estimates only. No Stripe call, contract write or access grant. */
export function lifecycleProposal(catalog, current, request, now){
 if(catalog?.version!=="2026-11-26-v2.1"||catalog.checkoutEnabled!==false||catalog.grantsEntitlements!==false)throw Error("CATALOG_INVALID");
 if(!current||!request||current.catalogVersion!==catalog.version||current.organizationId!==request.organizationId||current.livemode!==false||current.internalOrganization!==false||current.legacyClear!==true||current.providerVerified!==true||request.managerVerified!==true||request.consentVerified!==true)throw Error("LIFECYCLE_NOT_ELIGIBLE");
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(current.periodStart)||!Number.isSafeInteger(current.paidThrough)||current.periodStart>now||current.paidThrough<=now||current.status!=="paid_pending_entitlements"||current.cancelAtPeriodEnd!==false)throw Error("CURRENT_PAID_PERIOD_REQUIRED");
 const find=key=>catalog.plans.find(p=>p.key===key);
 const before=find(current.plan);
 if(!before||before.customQuote||before.key==="free"||!["month","year"].includes(current.interval)||!Number.isSafeInteger(current.seats)||current.seats<5||current.seats>999||!Number.isSafeInteger(current.assignedSeats)||current.assignedSeats<0||current.assignedSeats>current.seats)throw Error("CURRENT_PLAN_INVALID");
 const total=(plan,seats,interval)=> (interval==="year"?plan.annualMonthlyCents*12:plan.monthlyCents)*seats;
 const result={organizationId:current.organizationId,canExecute:false,grantsEntitlements:false,writeContract:false,liveCharge:false,finalAmountCents:null,requiresProviderPreview:false,retainsCurrentUntil:current.paidThrough};
 if(request.action==="cancel")return {...result,kind:"cancel_at_period_end",effectiveAt:current.paidThrough,requiresProviderConfirmation:true};
 if(request.action==="renew")return {...result,kind:"renew_same_terms",effectiveAt:current.paidThrough,expectedBaseCents:total(before,current.seats,current.interval),requiresPaidInvoice:true};
 if(request.action!=="change")throw Error("UNKNOWN_ACTION");
 const after=find(request.plan);
 if(!after||after.customQuote||after.key==="free"||!["month","year"].includes(request.interval)||!Number.isSafeInteger(request.seats)||request.seats<5||request.seats>999)throw Error("CUSTOM_OR_UNSUPPORTED_CHANGE");
 if(request.seats<current.assignedSeats)throw Error("RELEASE_SEATS_FIRST");
 if(request.interval!==current.interval)return {...result,kind:"interval_change_review",requiresProviderPreview:true,requiresPaidInvoice:true};
 const a=catalog.plans.findIndex(p=>p.key===before.key),b=catalog.plans.findIndex(p=>p.key===after.key);
 const up=b>a||request.seats>current.seats,down=b<a||request.seats<current.seats;
 if(up&&down)return {...result,kind:"mixed_change_review",requiresProviderPreview:true};
 if(!up&&!down)return {...result,kind:"no_change"};
 const oldTotal=total(before,current.seats,current.interval),newTotal=total(after,request.seats,request.interval);
 if(down)return {...result,kind:"downgrade_at_renewal",effectiveAt:current.paidThrough,expectedNextBaseCents:newTotal,requiresProviderConfirmation:true};
 const remaining=current.paidThrough-now,duration=current.paidThrough-current.periodStart;
 const estimatedProrationCents=Number((BigInt(newTotal-oldTotal)*BigInt(remaining)+BigInt(Math.floor(duration/2)))/BigInt(duration));
 return {...result,kind:"upgrade_pending_payment",estimatedProrationCents,expectedNextBaseCents:newTotal,requiresProviderPreview:true,requiresPaidInvoice:true};
}
