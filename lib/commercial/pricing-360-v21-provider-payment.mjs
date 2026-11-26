/** Strict Stripe invoice provider readback. No signature verification, network or entitlement writes. */
function validateInvoicePayment(s,live,billingReason){
 const initial=billingReason==="subscription_create";
 const {event,invoice,subscription,session,sessionLines,payments,intent,charge}=s??{};
 const fail=()=>{throw Error("QA_PROVIDER_PAYMENT_MISMATCH")};
 const single=x=>x?.has_more===false&&Array.isArray(x.data)&&x.data.length===1?x.data[0]:null;
 const empty=x=>Array.isArray(x)&&x.length===0;
 const validId=(x,p)=>typeof x==="string"&&x.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(x);
 if(![event,invoice,subscription,intent,charge].every(x=>x?.livemode===live)||event.type!=="invoice.paid"||event.data?.object?.id!==invoice.id||!validId(event.id,"evt_")||!validId(invoice.id,"in_")||!validId(subscription.id,"sub_")||!validId(invoice.customer,"cus_"))fail();
 if(invoice.status!=="paid"||invoice.amount_remaining!==0||invoice.collection_method!=="charge_automatically"||invoice.billing_reason!==billingReason||subscription.status!=="active"||subscription.latest_invoice!==invoice.id||invoice.parent?.subscription_details?.subscription!==subscription.id||subscription.customer!==invoice.customer)fail();
 const item=single(subscription.items),line=single(invoice.lines),pay=single(payments);
 const sl=initial?single(sessionLines):null;
 if(initial&&(session?.livemode!==live||!validId(session.id,live?"cs_live_":"cs_test_")||session.status!=="complete"||session.payment_status!=="paid"||session.mode!=="subscription"||session.invoice!==invoice.id||session.subscription!==subscription.id||session.customer!==invoice.customer||!sl))fail();
 if(!item||!line||!pay||pay.livemode!==live||pay.status!=="paid"||pay.invoice!==invoice.id||pay.payment?.type!=="payment_intent"||pay.payment.payment_intent!==intent.id||!validId(intent.id,"pi_")||!validId(charge.id,"ch_")||intent.latest_charge!==charge.id||charge.payment_intent!==intent.id||intent.customer!==invoice.customer||charge.customer!==invoice.customer||intent.status!=="succeeded"||charge.status!=="succeeded"||charge.paid!==true||charge.captured!==true||charge.refunded!==false||charge.disputed!==false||charge.amount_refunded!==0)fail();
 const price=item.price,unit=price?.unit_amount,qty=item.quantity,base=unit*qty,paid=invoice.amount_paid;
 if(!validId(price?.id,"price_")||price.livemode!==live||price.active!==true||price.type!=="recurring"||price.billing_scheme!=="per_unit"||price.recurring?.usage_type!=="licensed"||price.recurring?.interval_count!==1||!["month","year"].includes(price.recurring?.interval)||price.tax_behavior!=="exclusive"||price.transform_quantity!=null||price.custom_unit_amount!=null||!Number.isSafeInteger(unit)||unit<=0||!Number.isSafeInteger(qty)||qty<5||qty>999||!Number.isSafeInteger(base)||!Number.isSafeInteger(paid)||paid<=0)fail();
 if([invoice.currency,pay.currency,intent.currency,charge.currency,line.currency,price.currency].some(x=>x!=="mxn")||line.quantity!==qty||line.pricing?.price_details?.price!==price.id||line.pricing?.unit_amount_decimal!==String(unit)||line.amount!==base||invoice.subtotal!==base||line.parent?.subscription_item_details?.subscription!==subscription.id||line.parent?.subscription_item_details?.proration!==false||line.period?.start!==item.current_period_start||line.period?.end!==item.current_period_end||!Number.isSafeInteger(line.period?.start)||!Number.isSafeInteger(line.period?.end)||line.period.end<=line.period.start)fail();
 if(!initial&&(!validId(item.id,"si_")||line.parent.subscription_item_details.subscription_item!==item.id))fail();
 if(![invoice.discounts,invoice.total_discount_amounts,invoice.total_pretax_credit_amounts,line.discounts,line.discount_amounts].every(empty)||[invoice.starting_balance,invoice.ending_balance,invoice.amount_overpaid,invoice.pre_payment_credit_notes_amount,invoice.post_payment_credit_notes_amount,invoice.amount_shipping].some(x=>x!==0)||!Array.isArray(invoice.total_taxes)||invoice.total_taxes.some(t=>!Number.isSafeInteger(t.amount)||t.amount<0||t.tax_behavior!=="exclusive"))fail();
 const tax=invoice.total_taxes.reduce((a,t)=>a+t.amount,0);
 if(!Number.isSafeInteger(tax)||paid!==base+tax||[invoice.total,invoice.amount_due,pay.amount_paid,pay.amount_requested,intent.amount,intent.amount_received,charge.amount,charge.amount_captured].some(x=>x!==paid))fail();
 if(initial&&(session.currency!=="mxn"||sl.currency!=="mxn"||sl.quantity!==qty||sl.price?.id!==price.id||sl.amount_subtotal!==base||session.amount_subtotal!==base||session.amount_total!==paid||!empty(session.discounts)||session.total_details?.amount_discount!==0||session.total_details?.amount_shipping!==0||session.total_details?.amount_tax!==tax))fail();
 return {eventId:event.id,invoiceId:invoice.id,subscriptionId:subscription.id,sessionId:initial?session.id:null,customerId:invoice.customer,priceId:price.id,quantity:qty,interval:price.recurring.interval,unitAmountCents:unit,baseCents:base,taxCents:tax,amountPaidCents:paid,periodStart:line.period.start,periodEnd:line.period.end,taxNotCollecting:invoice.total_taxes.some(t=>t.taxability_reason==="not_collecting"),grantsEntitlements:false};
}

export function validateProviderPayment(s){return validateInvoicePayment(s,false,"subscription_create")}
export function validateLiveInitialPayment(s){return validateInvoicePayment(s,true,"subscription_create")}
export function validateLiveRenewalPayment(s){return validateInvoicePayment(s,true,"subscription_cycle")}
export function requireBoundOrder(s,order){
 const receipt=validateProviderPayment(s);
 const m=s.subscription.metadata,sm=s.session.metadata,im=s.invoice.parent?.subscription_details?.metadata;
 const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 if(!order||!uuid(order.id)||!uuid(order.organizationId)||order.catalogVersion!=="2026-11-26-v2.1"||!["session_bound","paid_pending_entitlements"].includes(order.status)||order.internalOrganization!==false||order.legacyClear!==true||order.managerVerified!==true||order.consentVerified!==true||order.livemode!==false||order.grantsEntitlements!==false||!["essential","professional","360"].includes(order.plan))throw Error("QA_ORDER_NOT_BOUND");
 if(![m,sm,im].every(v=>v?.scope==="garciloga_pricing_v2_1_test"&&v.catalog_version===order.catalogVersion&&v.order_id===order.id&&v.organization_id===order.organizationId&&v.plan_key===order.plan&&v.no_entitlements!=="true")||s.session.client_reference_id!==order.id||receipt.sessionId!==order.sessionId||receipt.customerId!==order.customerId||receipt.priceId!==order.priceId||receipt.quantity!==order.seats||receipt.interval!==order.interval||receipt.unitAmountCents!==order.unitAmountCents||(order.subscriptionId&&receipt.subscriptionId!==order.subscriptionId))throw Error("QA_ORDER_NOT_BOUND");
 if(receipt.taxNotCollecting||s.invoice.automatic_tax?.status!=="complete"||s.invoice.automatic_tax?.enabled!==true)throw Error("QA_TAX_NOT_VERIFIED");
 return {...receipt,orderId:order.id,organizationId:order.organizationId,status:"paid_pending_entitlements",signatureVerified:false,writeContract:false};
}
