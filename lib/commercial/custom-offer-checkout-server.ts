import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from '../admin';
import {companyContext} from '../company-server';
import {workspaceUser} from '../workspace-server';
import {supportSession} from '../support-session';
import {workspaceProductionEnabled,isUuid} from '../workspace-sandbox';
import {requireEnterpriseNoLegacyDoubleCharge} from '../enterprise-modular-legacy-audit-server';
import {PUBLIC_TERMS_VERSION} from '../legal-document-version';
import catalog from './pricing-360-v2.json';
import {requireCustomOfferScope} from './custom-offer-scope-server';
import {CUSTOM_OFFER_PRODUCT,customOfferStripeMetadata,validateCustomOffer,type CustomOffer,type CustomOfferInterval,type CustomOfferAmount} from './custom-offer-policy.mjs';

type Admin=ReturnType<typeof createAdminSupabase>;
type Order={offer_id:string;organization_id:string;requester_id:string;billing_interval:CustomOfferInterval;
 terms_version:string;terms_accepted_at:string;state:string;checkout_expires_at:string|null;
 stripe_price_id:string|null;stripe_checkout_id:string|null;new_tenant:boolean};
const catalogKeys=catalog.modules.map(m=>m.key);
const ref=(value:string|{id:string}|null|undefined)=>typeof value==='string'?value:value?.id;

/** Hard release interlock: remove only in the PR that integrates signed
 * paid-invoice fulfillment, tenant activation and revocation. Environment
 * variables alone cannot expose a chargeable session in this development block.
 */
export function customOfferCheckoutReleased():boolean{return false;}
function requireRelease(){
 if(!customOfferCheckoutReleased()||!workspaceProductionEnabled()||
   process.env.GARCILOGA_CUSTOM_OFFER_DRAFTS!=='1'||
   process.env.GARCILOGA_CUSTOM_OFFER_CHECKOUT!=='1'||
   process.env.GARCILOGA_CUSTOM_OFFER_SCHEMA_VERIFIED!=='1'||
   process.env.GARCILOGA_CUSTOM_OFFER_DELIVERY_VERIFIED!=='1')
  throw Error('CUSTOM_OFFER_CHECKOUT_DISABLED');
}
function appOrigin(){
 const url=new URL(process.env.NEXT_PUBLIC_APP_URL??'');
 if(url.protocol!=='https:'||!['garciloga.com','www.garciloga.com'].includes(url.hostname)||url.port||url.username||url.password)
  throw Error('CUSTOM_OFFER_APP_URL_INVALID');
 return url.origin;
}
async function verifyProduct(stripe:Stripe){
 const product=await stripe.products.retrieve(CUSTOM_OFFER_PRODUCT);
 if(!product.active||!product.livemode||
    product.metadata.scope!=='enterprise_modular')throw Error('CUSTOM_OFFER_PRODUCT_UNAVAILABLE');
}
/** Never open a paid checkout when its lifecycle notifications cannot reach
 * the application. Inspect Stripe configuration without changing it. */
async function verifyWebhookCoverage(stripe:Stripe){
 const required=[
  'checkout.session.completed','checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed','checkout.session.expired',
  'invoice.paid','invoice.payment_failed','customer.subscription.created',
  'customer.subscription.updated','customer.subscription.deleted',
  'charge.refunded','charge.dispute.created','charge.dispute.updated','charge.dispute.closed'
 ];
 const endpoints=await stripe.webhookEndpoints.list({limit:100});
 const ready=endpoints.data.some(endpoint=>
  endpoint.livemode&&endpoint.status==='enabled'&&
  ['https://garciloga.com/api/stripe/webhook','https://www.garciloga.com/api/stripe/webhook'].includes(endpoint.url)&&
  required.every(event=>(endpoint.enabled_events as string[]).includes(event)));
 if(!ready)throw Error('CUSTOM_OFFER_WEBHOOK_COVERAGE_REQUIRED');
}
function verifyPrice(price:Stripe.Price,offer:CustomOffer,amount:CustomOfferAmount){
 if(!price.active||!price.livemode||ref(price.product)!==CUSTOM_OFFER_PRODUCT||
  price.currency!==amount.currency||price.unit_amount!==amount.unitCents||
  price.tax_behavior!=='exclusive'||price.recurring?.interval!==amount.interval||
  price.recurring.interval_count!==1||price.recurring.usage_type!=='licensed'||
  price.metadata.offer_id!==offer.id)
  throw Error('CUSTOM_OFFER_PRICE_MISMATCH');
}
async function verifySession(stripe:Stripe,session:Stripe.Checkout.Session,order:Order,price:Stripe.Price,amount:CustomOfferAmount,metadata:Record<string,string>){
 if(!session.url||session.status!=='open'||!session.livemode||session.mode!=='subscription'||
   session.client_reference_id!==order.offer_id||session.automatic_tax?.enabled!==true||
   Object.entries(metadata).some(([k,v])=>session.metadata?.[k]!==v))
   throw Error('CUSTOM_OFFER_SESSION_UNAVAILABLE');
 const lines=await stripe.checkout.sessions.listLineItems(session.id,{limit:2});
 if(lines.has_more||lines.data.length!==1||lines.data[0].price?.id!==price.id||
   lines.data[0].quantity!==amount.quantity||lines.data[0].amount_subtotal!==amount.subtotalCents)
   throw Error('CUSTOM_OFFER_SESSION_MISMATCH');
 const target=new URL(session.url);
 if(target.protocol!=='https:'||target.hostname!=='checkout.stripe.com'||target.port)
   throw Error('CUSTOM_OFFER_SESSION_URL_INVALID');
 return session.url;
}
async function loadOffer(admin:Admin,id:string){
 const result=await admin.from('custom_commercial_offers')
  .select('id,owner_id,company_name,recipient_email,core_modules,extra_modules,monthly_seat_cents,seats,state,expires_at')
  .eq('id',id).maybeSingle();
 if(result.error||!result.data)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const r=result.data;
 const offer:CustomOffer={id:r.id,ownerId:r.owner_id,companyName:r.company_name,coreModules:r.core_modules,
  extraModules:r.extra_modules,monthlySeatCents:r.monthly_seat_cents,seats:r.seats,state:r.state,expiresAt:r.expires_at};
 validateCustomOffer(offer,catalogKeys);
 return {offer,email:r.recipient_email as string};
}
/** Internal implementation only; intentionally not exposed by any API route.
 * A fixed single order prevents choosing monthly and annual simultaneously.
 * All price/quantity fields are retrieved from the immutable DB offer.
 */
export async function createCustomOfferCheckout(input:{offerId:string;organizationId:string|null;interval:CustomOfferInterval;termsAccepted:boolean;termsVersion:string}){
 requireRelease();
 if(input.termsAccepted!==true||input.termsVersion!==PUBLIC_TERMS_VERSION)
  throw Error('CUSTOM_OFFER_TERMS_REQUIRED');
 if(!isUuid(input.offerId)||(input.organizationId!==null&&!isUuid(input.organizationId))||!['month','year'].includes(input.interval))
  throw Error('CUSTOM_OFFER_INVALID_SELECTION');
 if(await supportSession())throw Error('CUSTOM_OFFER_TENANT_FORBIDDEN');
 const sessionUser=await workspaceUser();
 if(!sessionUser||!isUuid(sessionUser.user.id))throw Error('CUSTOM_OFFER_TENANT_FORBIDDEN');
 const actor=sessionUser.user;
 const admin=createAdminSupabase();
 const {offer,email}=await loadOffer(admin,input.offerId);
 if(!email||actor.email?.trim().toLowerCase()!==email)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 if(input.organizationId!==null){
  const ctx=await companyContext(input.organizationId);
  if(!ctx||ctx.user.id!==actor.id||ctx.membership.role!=='owner')throw Error('CUSTOM_OFFER_TENANT_FORBIDDEN');
  await requireEnterpriseNoLegacyDoubleCharge(input.organizationId);
  const [contract,capacity,delivery]=await Promise.all([
   admin.from('organization_contracts').select('organization_id').eq('organization_id',input.organizationId).maybeSingle(),
   admin.rpc('company_seat_usage',{p_org:input.organizationId}),
   admin.from('custom_commercial_offer_deliveries').select('offer_id').eq('organization_id',input.organizationId).maybeSingle()
  ]);
  if(contract.error||capacity.error||delivery.error||contract.data||delivery.data||
     !Number.isSafeInteger(capacity.data)||capacity.data>offer.seats)
   throw Error('CUSTOM_OFFER_CONTRACT_REVIEW_REQUIRED');
 }
 // Reject invalid or revoked module mappings before creating a reservation.
 await requireCustomOfferScope(admin,offer,input.organizationId);
 // Validate provider readiness before reserving an order or creating an
 // inactive organization. A configuration failure must not lock the quote.
 const key=process.env.STRIPE_SECRET_KEY;
 if(!key?.startsWith('sk_live_')||!process.env.STRIPE_WEBHOOK_SECRET)throw Error('CUSTOM_OFFER_STRIPE_UNAVAILABLE');
 const stripe=new Stripe(key);
 await verifyProduct(stripe);
 await verifyWebhookCoverage(stripe);
 const origin=appOrigin();
 const args={p_offer:offer.id,p_actor:actor.id,p_interval:input.interval,p_terms:PUBLIC_TERMS_VERSION};
 const reserved=input.organizationId===null
  ?await admin.rpc('custom_offer_reserve_new',args)
  :await admin.rpc('custom_offer_reserve',{...args,p_org:input.organizationId});
 if(reserved.error||!reserved.data)throw Error('CUSTOM_OFFER_RESERVATION_UNAVAILABLE');
 const order=(Array.isArray(reserved.data)?reserved.data[0]:reserved.data) as Order;
 if(!order||order.offer_id!==offer.id||!isUuid(order.organization_id)||
    order.new_tenant!==(input.organizationId===null)||
    (input.organizationId!==null&&order.organization_id!==input.organizationId)||
    order.requester_id!==actor.id||order.billing_interval!==input.interval||
    order.terms_version!==PUBLIC_TERMS_VERSION||!['reserved','checkout_created'].includes(order.state))
    throw Error('CUSTOM_OFFER_RESERVATION_MISMATCH');
 await requireCustomOfferScope(admin,offer,order.organization_id);
 const {data:certificate,error}=await admin.from('custom_commercial_offer_certifications')
  .select('module_keys,certified_by,revoked_at').eq('offer_id',offer.id).maybeSingle();
 if(error||!certificate||certificate.revoked_at||certificate.certified_by!==offer.ownerId)
  throw Error('CUSTOM_OFFER_DELIVERY_UNCERTIFIED');
 const metadata=customOfferStripeMetadata(offer,{offerId:offer.id,ownerId:offer.ownerId,
  organizationId:order.organization_id,requesterId:order.requester_id,termsAccepted:true,
  deliveryVerified:true,noOtherActiveOrder:true,internalOrganization:false,certifiedModules:certificate.module_keys},
  input.interval,catalogKeys);
 const quote=validateCustomOffer(offer,catalogKeys);
 const amount=input.interval==='month'?quote.monthly:quote.annual;
 const price=order.stripe_price_id?await stripe.prices.retrieve(order.stripe_price_id):
  await stripe.prices.create({product:CUSTOM_OFFER_PRODUCT,currency:amount.currency,unit_amount:amount.unitCents,
   recurring:{interval:amount.interval,usage_type:'licensed'},tax_behavior:'exclusive',
   metadata:{offer_id:offer.id,garciloga_billing:metadata.garciloga_billing}},
   {idempotencyKey:'gc-custom-offer-price-'+offer.id+'-'+input.interval});
 verifyPrice(price,offer,amount);
 if(order.stripe_checkout_id){
  const prior=await stripe.checkout.sessions.retrieve(order.stripe_checkout_id);
  return {url:await verifySession(stripe,prior,order,price,amount,metadata),offerId:offer.id};
 }
 const expiry=Math.floor(Date.parse(order.checkout_expires_at??'')/1000);
 if(!Number.isFinite(expiry)||expiry<Math.floor(Date.now()/1000)+1800)
  throw Error('CUSTOM_OFFER_ORDER_EXPIRED');
 const session=await stripe.checkout.sessions.create({mode:'subscription',
  line_items:[{price:price.id,quantity:amount.quantity}],client_reference_id:offer.id,
  customer_email:email,metadata,subscription_data:{metadata},
  automatic_tax:{enabled:true},billing_address_collection:'required',tax_id_collection:{enabled:true},
  allow_promotion_codes:false,expires_at:expiry,
  success_url:origin+'/checkout/propuesta?custom_offer=processing&offer_id='+offer.id,
  cancel_url:origin+'/checkout/propuesta?custom_offer=cancel&offer_id='+offer.id
 },{idempotencyKey:'gc-custom-offer-checkout-'+offer.id+'-'+input.interval});
 // Never expose the URL before persistence; a retry uses the same idempotency keys.
 const url=await verifySession(stripe,session,order,price,amount,metadata);
 const attached=await admin.rpc('custom_offer_attach_checkout',{p_offer:offer.id,p_actor:order.requester_id,
  p_org:order.organization_id,p_price:price.id,p_checkout:session.id});
 if(attached.error||attached.data!==offer.id)throw Error('CUSTOM_OFFER_CHECKOUT_NOT_STORED');
 return {url,offerId:offer.id};
}
