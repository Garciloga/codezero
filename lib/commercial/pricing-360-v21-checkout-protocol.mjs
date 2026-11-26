/** Pure QA protocol; trusted server inputs only. No endpoint, provider call or access grant. */
export function checkoutParameters(order,env,binding,origin){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!env||env.CODEZERO_ENVIRONMENT!=="sandbox"||env.CODEZERO_WORKSPACE_SANDBOX!=="1"||env.CODEZERO_SANDBOX_PROJECT_REF!=="lfbviwinvgcydgcpfezp"||env.NEXT_PUBLIC_SUPABASE_URL!=="https://lfbviwinvgcydgcpfezp.supabase.co"||env.VERCEL_ENV==="production"||env.GARCILOGA_PRICING_V2_QA!=="1"||env.GARCILOGA_PRICING_V21_TEST_CHECKOUT!=="1"||!/^sk_test_[A-Za-z0-9]+$/.test(env.STRIPE_TEST_SECRET_KEY??""))throw Error("QA_CHECKOUT_DISABLED");
 if(typeof origin!=="string"||origin!==env.NEXT_PUBLIC_APP_URL||!/^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(origin))throw Error("UNSAFE_ORIGIN");
 if(!order||order.catalogVersion!=="2026-11-26-v2.1"||![order.id,order.organizationId,order.actorId,order.requestKey].every(x=>typeof x==="string"&&uuid.test(x))||order.status!=="reserved"||order.managerVerified!==true||order.internalOrganization!==false||order.legacyClear!==true||order.consentVerified!==true)throw Error("ORDER_NOT_ELIGIBLE");
 if(!binding||binding.providerVerified!==true||binding.livemode!==false||binding.catalogVersion!==order.catalogVersion||binding.plan!==order.plan||binding.interval!==order.interval||binding.currency!=="mxn"||binding.unitAmountCents!==order.unitAmountCents||binding.priceId!==order.priceId||!/^price_[A-Za-z0-9]+$/.test(binding.priceId??"")||!["essential","professional","360"].includes(order.plan)||!["month","year"].includes(order.interval)||!Number.isSafeInteger(order.seats)||order.seats<5||order.seats>999)throw Error("PRICE_NOT_VERIFIED");
 if(!Number.isSafeInteger(order.unitAmountCents)||order.unitAmountCents<=0||!Number.isSafeInteger(order.unitAmountCents*order.seats)||!/^cus_[A-Za-z0-9]+$/.test(order.customerId??""))throw Error("ORDER_AMOUNT_OR_CUSTOMER");
 const metadata={scope:"garciloga_pricing_v2_1_test",catalog_version:order.catalogVersion,order_id:order.id,organization_id:order.organizationId,plan_key:order.plan};
 return {params:{mode:"subscription",customer:order.customerId,client_reference_id:order.id,line_items:[{price:binding.priceId,quantity:order.seats}],metadata,subscription_data:{metadata},automatic_tax:{enabled:true},billing_address_collection:"required",success_url:origin+"/planes-empresa?pago=procesando",cancel_url:origin+"/planes-empresa?pago=cancelado"},idempotencyKey:"gc-v21-qa-"+order.requestKey,liveCharge:false};
}

export function confirmPaidTestInvoice(order,e,now){
 if(!order||!e||order.catalogVersion!=="2026-11-26-v2.1"||!["session_bound","paid_pending_entitlements"].includes(order.status))throw Error("ORDER_NOT_RECONCILABLE");
 if(e.signatureVerified!==true||e.providerReadback!==true||e.eventType!=="invoice.paid"||e.livemode!==false||e.invoiceLive!==false||e.subscriptionLive!==false||e.sessionLive!==false)throw Error("UNVERIFIED_PAYMENT");
 if(!/^evt_[A-Za-z0-9]+$/.test(e.eventId??"")||!/^in_[A-Za-z0-9]+$/.test(e.invoiceId??"")||!/^sub_[A-Za-z0-9]+$/.test(e.subscriptionId??"")||!/^cs_test_[A-Za-z0-9]+$/.test(e.sessionId??"")||e.sessionId!==order.sessionId||e.orderId!==order.id||e.organizationId!==order.organizationId||e.catalogVersion!==order.catalogVersion||e.plan!==order.plan||e.customerId!==order.customerId||(order.subscriptionId&&e.subscriptionId!==order.subscriptionId)||e.scope!=="garciloga_pricing_v2_1_test")throw Error("ORDER_BINDING_MISMATCH");
 if(e.invoiceStatus!=="paid"||e.subscriptionStatus!=="active"||e.currency!=="mxn"||e.lineCount!==1||e.priceId!==order.priceId||e.quantity!==order.seats||e.interval!==order.interval||e.unitAmountCents!==order.unitAmountCents||e.baseCents!==order.unitAmountCents*order.seats||!Number.isSafeInteger(e.taxCents)||e.taxCents<0||!Number.isSafeInteger(e.amountPaidCents)||e.amountPaidCents!==e.baseCents+e.taxCents||e.amountPaidCents<=0||e.outOfBand!==false||e.discountCents!==0||e.creditCents!==0||e.paymentSucceeded!==true)throw Error("INVOICE_NOT_MATCHED");
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(e.periodStart)||!Number.isSafeInteger(e.periodEnd)||e.periodStart>now||e.periodEnd<=now||e.periodEnd<=e.periodStart)throw Error("INVALID_PAID_PERIOD");
 if(order.paidThrough!=null&&e.periodEnd<=order.paidThrough)return {status:"stale_or_duplicate_period",grantsEntitlements:false,writeContract:false};
 return {status:"paid_pending_entitlements",organizationId:order.organizationId,orderId:order.id,eventId:e.eventId,invoiceId:e.invoiceId,subscriptionId:e.subscriptionId,paidThrough:e.periodEnd,grantsEntitlements:false,writeContract:false,liveCharge:false};
}

export function entitlementPreview(catalog,order,receipt,now){
 if(!catalog||catalog.version!==order?.catalogVersion||receipt?.status!=="paid_pending_entitlements"||!Number.isSafeInteger(receipt.paidThrough)||receipt.paidThrough<=now||order.internalOrganization!==false||order.organizationId!==receipt.organizationId||order.id!==receipt.orderId)throw Error("ENTITLEMENT_EVIDENCE_REQUIRED");
 const i=catalog.plans.findIndex(p=>p.key===order.plan);
 if(i<1||catalog.plans[i].customQuote)throw Error("UNSUPPORTED_PLAN");
 const proposedModules=catalog.modules.filter(m=>m.includedFrom!==null&&catalog.plans.findIndex(p=>p.key===m.includedFrom)>=0&&catalog.plans.findIndex(p=>p.key===m.includedFrom)<=i).map(m=>m.key);
 return {organizationId:order.organizationId,plan:order.plan,seatLimit:order.seats,proposedModules,expiresAt:receipt.paidThrough,status:"review_required",grantsEntitlements:false,writeContract:false};
}
