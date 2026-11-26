/** Dedicated QA-only initial invoice webhook adapter; never writes or grants. The caller must construct Stripe using the guarded test key and provide a server-side loader. */
import {requireBoundOrder} from './pricing-360-v21-provider-payment.mjs';
function qaWebhookBoundary(e){
 return e?.CODEZERO_ENVIRONMENT==="sandbox"&&e.CODEZERO_WORKSPACE_SANDBOX==="1"&&e.CODEZERO_SANDBOX_PROJECT_REF==="lfbviwinvgcydgcpfezp"&&e.NEXT_PUBLIC_SUPABASE_URL==="https://lfbviwinvgcydgcpfezp.supabase.co"&&e.VERCEL_ENV!=="production"&&e.GARCILOGA_PRICING_V2_QA==="1"&&e.GARCILOGA_PRICING_V21_WEBHOOK_QA==="1"&&/^(?:sk|rk)_test_[A-Za-z0-9]+$/.test(e.STRIPE_TEST_SECRET_KEY??"")&&/^whsec_[A-Za-z0-9]+$/.test(e.STRIPE_V21_QA_WEBHOOK_SECRET??"");
}
async function prepareVerifiedQaWebhook({rawBody,signature,env,stripe,loadOrder,validateOrder}){
 const none=(status,reason)=>({status,reason,grantsEntitlements:false,writeContract:false});
 if(!qaWebhookBoundary(env))return none(503,"QA_WEBHOOK_DISABLED");
 // Limit UTF-16 code units conservatively; UTF-8 body stays below 1 MiB.
 if(typeof rawBody!=="string"||!rawBody.length||rawBody.length>262144||typeof signature!=="string"||!signature.trim())return none(400,"INVALID_REQUEST");
 if(typeof stripe?.webhooks?.constructEventAsync!=="function"||typeof loadOrder!=="function"||typeof validateOrder!=="function")return none(503,"QA_ADAPTER_UNAVAILABLE");
 let event;
 try{event=await stripe.webhooks.constructEventAsync(rawBody,signature,env.STRIPE_V21_QA_WEBHOOK_SECRET,300)}catch{return none(400,"INVALID_SIGNATURE")}
 if(event?.livemode!==false||!/^evt_[A-Za-z0-9]+$/.test(event.id??""))return none(400,"INVALID_EVENT_MODE");
 if(event.type!=="invoice.paid")return none(200,"UNHANDLED_EVENT_NO_WRITE");
 const obj=event.data?.object,meta=obj?.parent?.subscription_details?.metadata;
 if(meta?.scope!=="garciloga_pricing_v2_1_test"||meta.no_entitlements==="true")return none(200,"UNRELATED_OR_ISOLATED");
 const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 if(obj?.livemode!==false||!/^in_[A-Za-z0-9]+$/.test(obj.id??"")||!uuid(meta.order_id)||!uuid(meta.organization_id)||meta.catalog_version!=="2026-11-26-v2.1")return none(422,"INVALID_ORDER_METADATA");
 try{
  const order=await loadOrder(meta.order_id,meta.organization_id);
  if(!order||order.id!==meta.order_id||order.organizationId!==meta.organization_id||order.livemode!==false||!/^cs_test_[A-Za-z0-9]+$/.test(order.sessionId??""))return none(409,"ORDER_NOT_BOUND");
  const invoice=await stripe.invoices.retrieve(obj.id);
  if(invoice?.livemode!==false||invoice.id!==obj.id)return none(422,"INVOICE_MISMATCH");
  const subId=invoice.parent?.subscription_details?.subscription;
  if(typeof subId!=="string"||!/^sub_[A-Za-z0-9]+$/.test(subId))return none(422,"SUBSCRIPTION_MISMATCH");
  const subscription=await stripe.subscriptions.retrieve(subId);
  const session=await stripe.checkout.sessions.retrieve(order.sessionId);
  const sessionLines=await stripe.checkout.sessions.listLineItems(order.sessionId,{limit:2});
  const payments=await stripe.invoicePayments.list({invoice:obj.id,limit:2});
  if(payments?.has_more!==false||payments.data?.length!==1||payments.data[0]?.payment?.type!=="payment_intent")return none(422,"PAYMENT_NOT_UNIQUE");
  const pi=payments.data[0].payment.payment_intent;
  if(typeof pi!=="string"||!/^pi_[A-Za-z0-9]+$/.test(pi))return none(422,"PAYMENT_INTENT_MISSING");
  const intent=await stripe.paymentIntents.retrieve(pi);
  if(intent?.livemode!==false||intent.id!==pi||typeof intent.latest_charge!=="string"||!/^ch_[A-Za-z0-9]+$/.test(intent.latest_charge))return none(422,"CHARGE_MISSING");
  const charge=await stripe.charges.retrieve(intent.latest_charge);
  const candidate=validateOrder({event,invoice,subscription,session,sessionLines,payments,intent,charge},order);
  if(candidate?.status!=="paid_pending_entitlements"||candidate.eventId!==event.id||candidate.invoiceId!==obj.id||candidate.orderId!==order.id||candidate.organizationId!==order.organizationId||candidate.grantsEntitlements!==false||candidate.writeContract!==false)return none(422,"VALIDATION_MISMATCH");
  return {...none(200,"VERIFIED_PREVIEW_ONLY"),receipt:{...candidate,signatureVerified:true},signatureVerified:true,providerReadback:true,readyForReconciliation:false};
 }catch{return none(503,"QA_READBACK_OR_VALIDATION_FAILED")}
}
export async function previewQaWebhook({rawBody,signature,env,stripe,loadOrder}){return prepareVerifiedQaWebhook({rawBody,signature,env,stripe,loadOrder,validateOrder:requireBoundOrder})}
export {qaWebhookBoundary};
