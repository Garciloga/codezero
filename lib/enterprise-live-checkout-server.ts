import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {isPlatformInternalOrganization} from './platform-internal-server';
import {requireEnterpriseNoLegacyDoubleCharge} from './enterprise-modular-legacy-audit-server';
import {enterpriseLiveCheckoutGate,enterpriseLiveCheckoutSelection} from './enterprise-live-checkout-policy.ts';
import {ENTERPRISE_MODULAR_LIVE_PRODUCT_ID} from './enterprise-modular-live-stripe-preflight.ts';
import {assertEnterpriseLiveSkuCertified} from './enterprise-live-sku-certification-policy.ts';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Admin=ReturnType<typeof createAdminSupabase>;

function checkoutUrl(){
 const raw=process.env.NEXT_PUBLIC_APP_URL;
 if(!raw)throw Error('ENTERPRISE_LIVE_APP_URL_REQUIRED');
 const url=new URL(raw);
 if(url.protocol!=='https:'||!['garciloga.com','www.garciloga.com'].includes(url.hostname))
  throw Error('ENTERPRISE_LIVE_APP_URL_UNTRUSTED');
 return url.origin;
}
async function requireLivePrice(stripe:Stripe,selection:ReturnType<typeof enterpriseLiveCheckoutSelection>){
 const [product,price]=await Promise.all([
  stripe.products.retrieve(ENTERPRISE_MODULAR_LIVE_PRODUCT_ID),
  stripe.prices.retrieve(selection.priceId)
 ]);
 if('deleted' in product||!product.active||!product.livemode||
   product.id!==ENTERPRISE_MODULAR_LIVE_PRODUCT_ID||
   product.metadata?.scope!=='enterprise_modular'||
   'deleted' in price||!price.active||!price.livemode||
   (typeof price.product==='string'?price.product:price.product.id)!==product.id||
   price.lookup_key!==selection.lookupKey||price.currency!=='mxn'||
   price.unit_amount!==selection.unitAmountCents||
   price.recurring?.interval!==selection.interval||(price.recurring.interval_count??1)!==1||
   price.tax_behavior!=='exclusive')
  throw Error('ENTERPRISE_LIVE_PRICE_NOT_RELEASED');
}

/**
 * Reconcile production DB certification BEFORE creating a Stripe session.
 * If a merchant cannot deliver a SKU, no customer may be charged for it.
 * Signed invoice handling independently checks these rights at fulfillment.
 */
async function requireCertifiedEnterpriseSku(admin:Admin,selection:ReturnType<typeof enterpriseLiveCheckoutSelection>){
 const {data:certificate,error}=await admin.from('enterprise_live_sku_certifications')
  .select('sku_key,stripe_price_id,entitlement_keys,certified,certification_version,certified_by,certified_at')
  .eq('sku_key',selection.lookupKey).maybeSingle();
 if(error)throw Error('ENTERPRISE_SKU_CERTIFICATION_UNAVAILABLE');
 const result=assertEnterpriseLiveSkuCertified(certificate,{
  skuKey:selection.lookupKey,priceId:selection.priceId
 });
 // Only the verified Garciloga platform owner can approve these SKU rights.
 const {data:owner,error:ownerError}=await admin.from('platform_internal_organizations')
  .select('platform_owner_id')
  .eq('platform_owner_id',result.certifiedBy)
  .eq('internal_key','garciloga_platform')
  .eq('enabled',true).maybeSingle();
 if(ownerError||!owner||owner.platform_owner_id!==result.certifiedBy)
  throw Error('ENTERPRISE_SKU_OWNER_NOT_VERIFIED');
}

export async function createEnterpriseLiveCheckout(args:{
 organizationId:string,userId:string,userEmail:string|null,requestKey:string;
 sku:string;seats:number;termsAccepted:boolean;stripe:Stripe;admin:Admin;
}){
 if(!enterpriseLiveCheckoutGate())throw Error('ENTERPRISE_LIVE_NOT_READY');
 if(args.termsAccepted!==true)throw Error('TERMS_ACCEPTANCE_REQUIRED');
 if(!uuid.test(args.organizationId)||!uuid.test(args.userId)||!uuid.test(args.requestKey))
  throw Error('INVALID_ENTERPRISE_IDENTIFIERS');
 if(await isPlatformInternalOrganization(args.organizationId))throw Error('INTERNAL_ORG_NO_CHARGE');
 await requireEnterpriseNoLegacyDoubleCharge(args.organizationId);
 const selection=enterpriseLiveCheckoutSelection({sku:args.sku,seats:args.seats});
 await requireLivePrice(args.stripe,selection);
 await requireCertifiedEnterpriseSku(args.admin,selection);
 const appUrl=checkoutUrl();
 const orderRow={
  organization_id:args.organizationId,requester_id:args.userId,request_key:args.requestKey,
  sku_key:selection.lookupKey,price_id:selection.priceId,quantity:selection.quantity,
  annual_unit_amount_cents:selection.unitAmountCents,billing_interval:selection.interval,
  expected_subtotal_cents:selection.subtotalCents,currency:'mxn',status:'reserved'
 };
 const inserted=await args.admin.from('enterprise_live_order_intents')
  .insert(orderRow).select('id,organization_id,requester_id,request_key,sku_key,quantity,price_id,billing_interval,status,expires_at').single();
 let row=inserted.data;
 if(inserted.error){
  // The retry may be a lost HTTP response. All fields must match exactly;
  // a different or simultaneous order fails closed.
  const prior=await args.admin.from('enterprise_live_order_intents')
   .select('id,organization_id,requester_id,request_key,sku_key,quantity,price_id,billing_interval,status,expires_at')
   .eq('organization_id',args.organizationId).eq('request_key',args.requestKey).maybeSingle();
  if(prior.error||!prior.data)throw Error('ENTERPRISE_ORDER_CONFLICT');
  row=prior.data;
 }
 if(!row||row.organization_id!==args.organizationId||row.requester_id!==args.userId||
   row.request_key!==args.requestKey||row.sku_key!==selection.lookupKey||
   row.quantity!==selection.quantity||row.price_id!==selection.priceId||
   row.billing_interval!==selection.interval||
   !['reserved','checkout_created'].includes(row.status))
  throw Error('ENTERPRISE_ORDER_REPLAY_MISMATCH');
 const expiry=Math.floor(Date.parse(row.expires_at)/1000);
 if(!Number.isFinite(expiry)||expiry<Math.floor(Date.now()/1000)+1800)
  throw Error('ENTERPRISE_ORDER_EXPIRED');
 const metadata={
  garciloga_billing:'enterprise-live-v1',organization_id:args.organizationId,
  order_id:row.id,sku_key:selection.lookupKey,
  price_id:selection.priceId,seat_count:String(selection.quantity),
  period_subtotal_cents:String(selection.subtotalCents),billing_interval:selection.interval,
  discounts_approved:'false'
 };
 // No promotion codes, manual price overrides, coupons or free trial.
 // Only the customer can authorize a charge by completing Stripe Checkout.
 const session=await args.stripe.checkout.sessions.create({
  mode:'subscription',
  line_items:[{price:selection.priceId,quantity:selection.quantity}],
  customer_email:args.userEmail||undefined,
  client_reference_id:row.id,
  metadata,
  subscription_data:{metadata},
  automatic_tax:{enabled:true},
  tax_id_collection:{enabled:true},
  billing_address_collection:'required',
  success_url:appUrl+'/teams/'+args.organizationId+'/mi-plan?enterprise_checkout=processing',
  cancel_url:appUrl+'/teams/'+args.organizationId+'/mi-plan?enterprise_checkout=cancel',
  expires_at:expiry
 },{idempotencyKey:'gc-enterprise-live-session-'+row.id});
 if(!session.url||session.livemode!==true||session.mode!=='subscription')
  throw Error('ENTERPRISE_LIVE_SESSION_INVALID');
 const saved=await args.admin.from('enterprise_live_order_intents')
  .update({status:'checkout_created',stripe_checkout_id:session.id,updated_at:new Date().toISOString()})
  .eq('id',row.id).eq('organization_id',args.organizationId)
  .in('status',['reserved','checkout_created'])
  .select('id').maybeSingle();
 if(saved.error||!saved.data)throw Error('ENTERPRISE_SESSION_NOT_STORED');
 return {url:session.url,orderId:row.id};
}
