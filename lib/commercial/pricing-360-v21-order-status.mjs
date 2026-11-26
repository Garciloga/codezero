/** Pure QA status projection; does not authorize any grant or provider write. */
export function qaStatusBoundary(e){
 return e?.CODEZERO_ENVIRONMENT==='sandbox'&&e.CODEZERO_WORKSPACE_SANDBOX==='1'&&e.CODEZERO_SANDBOX_PROJECT_REF==='lfbviwinvgcydgcpfezp'&&e.NEXT_PUBLIC_SUPABASE_URL==='https://lfbviwinvgcydgcpfezp.supabase.co'&&e.VERCEL_ENV!=='production'&&e.GARCILOGA_PRICING_V2_QA==='1';
}
const units={essential:{month:5900,year:56640},professional:{month:9900,year:95040},'360':{month:14900,year:143040}};
export function projectQaOrder({organizationId,order,observation,receipt,session,lines,now}){
 if(!order)return {kind:'empty'};
 const o=order,unit=units[o.plan_key]?.[o.billing_interval];
 if(o.organization_id!==organizationId||o.catalog_version!=='2026-11-26-v2.1'||o.livemode!==false||o.grants_entitlements!==false||!Number.isSafeInteger(o.seats)||o.seats<5||o.seats>999||!unit||o.unit_amount_cents!==unit||o.base_amount_cents!==unit*o.seats||!['reserved','session_bound','paid_pending_entitlements','payment_failed','canceled','expired'].includes(o.status))return {kind:'unavailable'};
 const base={plan:o.plan_key,interval:o.billing_interval,seats:o.seats,baseCents:o.base_amount_cents,unitCents:unit,grantsEntitlements:false};
 if(observation){
  if(observation.order_id!==o.id||observation.livemode!==false||observation.signature_verified!==false||observation.grants_entitlements!==false||observation.source!=='manual_provider_api_readback'||observation.taxability_reason!=='not_collecting'||observation.amount_paid_cents!==o.base_amount_cents||observation.tax_cents!==0||receipt)return {kind:'unavailable'};
  return {...base,kind:'paid_tax_review',paidCents:observation.amount_paid_cents,taxCents:0};
 }
 if(receipt){
  if(receipt.order_id!==o.id||receipt.organization_id!==organizationId||receipt.livemode!==false||receipt.grants_entitlements!==false||o.status!=='paid_pending_entitlements'||receipt.stripe_session_id!==o.stripe_session_id||receipt.stripe_customer_id!==o.stripe_customer_id||receipt.stripe_price_id!==o.stripe_price_id||receipt.stripe_subscription_id!==o.stripe_subscription_id||receipt.seats!==o.seats||receipt.unit_amount_cents!==unit||!Number.isSafeInteger(receipt.tax_cents)||receipt.tax_cents<0||receipt.amount_paid_cents!==o.base_amount_cents+receipt.tax_cents)return {kind:'unavailable'};
  return {...base,kind:'paid_pending_activation',paidCents:receipt.amount_paid_cents,taxCents:receipt.tax_cents};
 }
 if(o.status==='paid_pending_entitlements')return {kind:'unavailable'};
 if(o.status!=='session_bound')return {...base,kind:o.status};
 if(!session)return {...base,kind:'session_unverified'};
 const s=session,m=s.metadata,l=lines?.data?.[0];
 if(s.id!==o.stripe_session_id||s.livemode!==false||s.mode!=='subscription'||s.customer!==o.stripe_customer_id||s.client_reference_id!==o.id||s.currency!=='mxn'||s.amount_subtotal!==o.base_amount_cents||m?.scope!=='garciloga_pricing_v2_1_test'||m.order_id!==o.id||m.organization_id!==organizationId||m.catalog_version!==o.catalog_version||m.plan_key!==o.plan_key||m.no_entitlements==='true'||lines?.has_more!==false||lines.data.length!==1||l.quantity!==o.seats||l.price?.id!==o.stripe_price_id||l.price?.livemode!==false||l.price?.unit_amount!==unit||l.price?.recurring?.interval!==o.billing_interval||l.currency!=='mxn'||l.amount_subtotal!==o.base_amount_cents)return {kind:'unavailable'};
 if(s.status==='complete'&&s.payment_status==='paid')return {...base,kind:'paid_awaiting_review'};
 if(s.status==='expired'||(Number.isSafeInteger(s.expires_at)&&s.expires_at<=now))return {...base,kind:'expired'};
 if(s.status!=='open'||s.payment_status!=='unpaid'||!Number.isSafeInteger(s.expires_at)||!Number.isSafeInteger(now)||s.expires_at<=now||s.subscription!=null||s.invoice!=null||s.automatic_tax?.enabled!==true||s.adaptive_pricing?.enabled!==false||s.allow_promotion_codes!==false||typeof s.url!=='string'||!/^https:\/\/checkout\.stripe\.com\/(?:c\/pay|g\/pay)\/cs_test_[A-Za-z0-9]+(?:[?#].*)?$/.test(s.url)||s.url.split(/[?#]/)[0].split('/').pop()!==s.id)return {...base,kind:'session_unverified'};
 return {...base,kind:'awaiting_payment',url:s.url};
}
