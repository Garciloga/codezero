/** Server-only persistence bridge: caller supplies a trusted private SQL connection.
 * Never accept a receipt or SQL executor from a browser. Executor must resolve only after COMMIT.
 */
export const persistInitialSql="select codezero_private.pricing_v21_qa_persist_initial($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::text,$7::text,$8::text,$9::integer,$10::integer,$11::bigint,$12::bigint,to_timestamp($13::double precision),to_timestamp($14::double precision)) as receipt";
export async function persistVerifiedQaReceipt(result,executeCommitted){
 const r=result?.receipt;
 if(result?.reason!=="VERIFIED_PREVIEW_ONLY"||result.signatureVerified!==true||result.providerReadback!==true||r?.signatureVerified!==true||r.status!=="paid_pending_entitlements"||r.grantsEntitlements!==false||r.writeContract!==false||r.taxNotCollecting!==false||typeof executeCommitted!=="function")throw Error("QA_VERIFIED_RECEIPT_REQUIRED");
 const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 if(!uuid(r.orderId)||!uuid(r.organizationId)||![["evt_",r.eventId],["in_",r.invoiceId],["cus_",r.customerId],["price_",r.priceId],["cs_test_",r.sessionId],["sub_",r.subscriptionId]].every(([p,x])=>typeof x==="string"&&x.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(x))||![r.quantity,r.unitAmountCents,r.taxCents,r.amountPaidCents,r.periodStart,r.periodEnd].every(Number.isSafeInteger)||r.quantity<5||r.quantity>999||r.unitAmountCents<=0||r.taxCents<0||r.amountPaidCents!==r.quantity*r.unitAmountCents+r.taxCents||r.periodStart>=r.periodEnd)throw Error("QA_INVALID_RECEIPT");
 const keys=["orderId","organizationId","eventId","invoiceId","customerId","priceId","sessionId","subscriptionId","quantity","unitAmountCents","taxCents","amountPaidCents","periodStart","periodEnd"];
 const rows=await executeCommitted(persistInitialSql,keys.map(k=>r[k]));
 const saved=rows?.[0]?.receipt;
 if(!Array.isArray(rows)||rows.length!==1||!saved||!["paid_pending_entitlements","duplicate"].includes(saved.outcome)||saved.grantsEntitlements!==false||keys.some(k=>k!=="eventId"&&saved[k]!==r[k])||!/^evt_[A-Za-z0-9]+$/.test(saved.eventId??"")||(saved.outcome==="paid_pending_entitlements"&&saved.eventId!==r.eventId))throw Error("QA_COMMITTED_RECEIPT_MISMATCH");
 return {outcome:saved.outcome,grantsEntitlements:false};
}
