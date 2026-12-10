import 'server-only';
import Stripe from 'stripe';
import {recordCustomOfferPaidEvent,customOfferWebhookEnabled} from './custom-offer-payment-server';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {createAdminSupabase} from '../admin';
import {workspaceUser} from '../workspace-server';
import {platformInternalOrganizationForOwner} from '../platform-internal-server';
import {supportSession} from '../support-session';
import {workspaceEnabled,validInvitationEmail,isUuid} from '../workspace-sandbox';
import catalog from './pricing-360-v2.json';
import {validateCustomOffer} from './custom-offer-policy.mjs';

const catalogKeys=catalog.modules.map(m=>m.key);
const noPublicCheckout=()=>({canPay:false,createsCharge:false,grantsEntitlements:false} as const);
const hash=(token:string)=>createHash('sha256').update(token,'utf8').digest('hex');
const tokenFormat=/^[A-Za-z0-9_-]{43}$/;
const MAX_LIFETIME_MS=90*86400*1000;
const fields='id,owner_id,company_name,recipient_email,core_modules,extra_modules,monthly_seat_cents,seats,state,expires_at';
type OfferRow={id:string;owner_id:string;company_name:string;recipient_email:string|null;core_modules:string[];extra_modules:string[];monthly_seat_cents:number;seats:number;state:string;expires_at:string};
type DraftInput={companyName:string;recipientEmail:string;coreModules:string[];extraModules:string[];monthlySeatCents:number;seats:number;expiresAt:string};
function requireEnabled(){
 if(!workspaceEnabled()||process.env.GARCILOGA_CUSTOM_OFFER_DRAFTS!=='1')throw Error('CUSTOM_OFFERS_DISABLED');
}
async function requireOwner(){
 requireEnabled();
 if(await supportSession())throw Error('CUSTOM_OFFER_FORBIDDEN');
 const session=await workspaceUser();
 if(!session||!isUuid(session.user.id)||session.profile.role!=='owner'||
    !await platformInternalOrganizationForOwner(session.user.id))throw Error('CUSTOM_OFFER_FORBIDDEN');
 return session.user.id;
}
async function requireRecipient(){
 requireEnabled();
 if(await supportSession())throw Error('CUSTOM_OFFER_FORBIDDEN');
 const session=await workspaceUser();
 if(!session||!isUuid(session.user.id))throw Error('CUSTOM_OFFER_FORBIDDEN');
 return session.user.id;
}
function normalized(row:OfferRow){
 return {id:row.id,ownerId:row.owner_id,companyName:row.company_name,
  coreModules:row.core_modules,extraModules:row.extra_modules,monthlySeatCents:row.monthly_seat_cents,
  seats:row.seats,state:row.state,expiresAt:row.expires_at};
}
function summary(row:OfferRow){
 const offer=normalized(row);
 const totals=validateCustomOffer(offer,catalogKeys);
 return {id:offer.id,companyName:offer.companyName,coreModules:offer.coreModules,
  extraModules:offer.extraModules,seats:offer.seats,monthlySeatCents:offer.monthlySeatCents,
  state:offer.state,expiresAt:offer.expiresAt,monthly:totals.monthly,annual:totals.annual,...noPublicCheckout()};
}
/** Server-side only. Draft prices do not mutate the public pricing catalog. */
export async function createCustomOfferDraft(input:DraftInput){
 const ownerId=await requireOwner();
 const email=typeof input.recipientEmail==='string'?input.recipientEmail.trim().toLowerCase():'';
 const expires=Date.parse(input.expiresAt);
 if(!validInvitationEmail(email)||!Number.isFinite(expires)||expires<=Date.now()||expires>Date.now()+MAX_LIFETIME_MS)
  throw Error('CUSTOM_OFFER_DRAFT_INVALID');
 const candidate={id:randomUUID(),ownerId,companyName:typeof input.companyName==='string'?input.companyName.trim():'',
  coreModules:input.coreModules,extraModules:input.extraModules,monthlySeatCents:input.monthlySeatCents,
  seats:input.seats,state:'draft',expiresAt:new Date(expires).toISOString()};
 validateCustomOffer(candidate,catalogKeys);
 const {data,error}=await createAdminSupabase().from('custom_commercial_offers').insert({
  id:candidate.id,owner_id:ownerId,company_name:candidate.companyName,recipient_email:email,
  core_modules:candidate.coreModules,extra_modules:candidate.extraModules,monthly_seat_cents:candidate.monthlySeatCents,
  seats:candidate.seats,expires_at:candidate.expiresAt,state:'draft'
 }).select(fields).single();
 if(error||!data)throw Error('CUSTOM_OFFER_DRAFT_UNAVAILABLE');
 return summary(data as OfferRow);
}
/** Return the raw token once. The caller must never log it or put it in analytics.
 * No public route or payment button is enabled by this function.
 */
export async function issueCustomOffer(offerId:string){
 const ownerId=await requireOwner();
 if(!isUuid(offerId))throw Error('CUSTOM_OFFER_INVALID');
 const admin=createAdminSupabase();
 const {data,error}=await admin.from('custom_commercial_offers').select(fields)
  .eq('id',offerId).eq('owner_id',ownerId).maybeSingle();
 if(error||!data)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const row=data as OfferRow;
 const before=summary(row);
 if(row.state!=='draft'||Date.parse(row.expires_at)<=Date.now()||!row.recipient_email)
  throw Error('CUSTOM_OFFER_NOT_ISSUABLE');
 const token=randomBytes(32).toString('base64url');
 const issued=await admin.rpc('custom_offer_issue',{p_offer:offerId,p_owner:ownerId,p_token_hash:hash(token)});
 if(issued.error||issued.data!==offerId)throw Error('CUSTOM_OFFER_ISSUE_UNAVAILABLE');
 return {...before,state:'issued' as const,token};
}
/** Recipient must authenticate and have the same verified email as the offer.
 * No organization is created or attached by accepting a proposal.
 */
export async function claimCustomOffer(token:string){
 const actor=await requireRecipient();
 if(typeof token!=='string'||!tokenFormat.test(token))throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const admin=createAdminSupabase();
 const claimed=await admin.rpc('custom_offer_claim',{p_token_hash:hash(token),p_actor:actor});
 if(claimed.error||!isUuid(claimed.data))throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const {data,error}=await admin.from('custom_commercial_offers').select(fields)
  .eq('id',claimed.data).eq('state','issued').gt('expires_at',new Date().toISOString()).maybeSingle();
 if(error||!data)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 return summary(data as OfferRow);
}

/** Customer can resume after returning from Stripe without the original token.
 * Ownership is established by the authenticated claim, never by URL parameters. */
export async function customOfferCustomerStatus(offerId:string){
 const actor=await requireRecipient();
 if(!isUuid(offerId))throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const admin=createAdminSupabase();
 const [claim,offer,order,delivery]=await Promise.all([
  admin.from('custom_commercial_offer_claims').select('offer_id').eq('offer_id',offerId).eq('claimant_id',actor).maybeSingle(),
  admin.from('custom_commercial_offers').select(fields).eq('id',offerId).maybeSingle(),
  admin.from('custom_commercial_offer_orders').select('state,organization_id,requester_id,billing_interval,paid_until,stripe_subscription_id,recovery_verified_at,checkout_payment_observation').eq('offer_id',offerId).maybeSingle(),
  admin.from('custom_commercial_offer_deliveries').select('state,organization_id,seats,paid_until').eq('offer_id',offerId).maybeSingle()
 ]);
 if(claim.error||offer.error||order.error||delivery.error||!claim.data||!offer.data||
  (order.data&&order.data.requester_id!==actor))throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const auth=await admin.auth.admin.getUserById(actor);
 if(auth.error||!auth.data.user?.email_confirmed_at||
  auth.data.user.email?.trim().toLowerCase()!==offer.data.recipient_email)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 let active=false;
 const now=Date.now();
 // The customer-facing status must not report activation on a canceled or
 // expired order, or a delivery whose capacity differs from the signed quote.
 if(order.data&&['paid','past_due'].includes(order.data.state)&&
    order.data.stripe_subscription_id&&Date.parse(order.data.paid_until)>now&&
    delivery.data?.state==='active'&&delivery.data.organization_id===order.data.organization_id&&
    delivery.data.seats===offer.data.seats&&Date.parse(delivery.data.paid_until)>now){
  const orgId=order.data.organization_id;
  const [org,contract,member]=await Promise.all([
   admin.from('organizations').select('active').eq('id',orgId).maybeSingle(),
   admin.from('organization_contracts').select('reference,plan_name,seat_limit,active,valid_until').eq('organization_id',orgId).maybeSingle(),
   admin.from('organization_memberships').select('active,role').eq('organization_id',orgId).eq('user_id',actor).maybeSingle()
  ]);
  if(org.error||contract.error||member.error)throw Error('CUSTOM_OFFER_UNAVAILABLE');
  active=Boolean(org.data?.active&&member.data?.active&&member.data.role==='owner'&&contract.data?.active&&
   contract.data.plan_name==='custom_modular'&&contract.data.reference===order.data.stripe_subscription_id&&
   contract.data.seat_limit===delivery.data.seats&&Date.parse(contract.data.valid_until)>now);
 }
 const incident=await admin.from('custom_offer_financial_incidents').select('stripe_event_id').eq('offer_id',offerId).is('resolved_at',null).limit(1);
 if(incident.error)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const status=incident.data?.length?'financial_review':active?'active':order.data?.recovery_verified_at?'expired_unpaid':
  order.data?.state==='paid'?'processing':order.data?.checkout_payment_observation??order.data?.state??'not_started';
 return {offer:summary(offer.data as OfferRow),status,organizationId:active&&!incident.data?.length?delivery.data!.organization_id:null};
}

/** Owner-only readback of module release records against the actual catalog.
 * This is advisory readiness, never a substitute for transactional scope checks. */
export async function listCustomOfferModuleReadiness(){
 const ownerId=await requireOwner(),admin=createAdminSupabase();
 const [release,commercial]=await Promise.all([
  admin.from('custom_offer_module_releases').select('module_key,mapping_kind,catalog_key,entitlement_keys,verified_by,revoked_at').in('module_key',catalogKeys),
  admin.from('commercial_modules').select('key,active,product,kind,entitlement_keys').eq('product','company').eq('kind','module')
 ]);
 if(release.error||commercial.error||!release.data||!commercial.data)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const same=(a:unknown,b:unknown)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&new Set(a).size===a.length&&new Set(b).size===b.length&&a.every(k=>typeof k==='string'&&b.includes(k));
 return catalogKeys.map(key=>{
  const r=release.data.find(x=>x.module_key===key);
  if(!r||r.revoked_at||r.verified_by!==ownerId)return {key,status:'pending' as const};
  if(r.mapping_kind==='structural')return {key,status:key==='organization'&&r.catalog_key===null&&same(r.entitlement_keys,[])?'authorized' as const:'mismatch' as const};
  const m=commercial.data.find(x=>x.key===r.catalog_key);
  return {key,status:r.mapping_kind==='entitlement'&&m?.active&&Array.isArray(r.entitlement_keys)&&r.entitlement_keys.length>0&&same(r.entitlement_keys,m.entitlement_keys)?'authorized' as const:'mismatch' as const};
 });
}

/** Owner-only list; never return stored token hashes or raw tokens. */
export async function listCustomOffers(){
 const ownerId=await requireOwner(),admin=createAdminSupabase();
 const {data,error}=await admin.from('custom_commercial_offers').select('id,owner_id,company_name,recipient_email,core_modules,extra_modules,monthly_seat_cents,seats,state,expires_at,supersedes_offer_id')
  .eq('owner_id',ownerId).order('created_at',{ascending:false}).limit(100);
 if(error||!data)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const ids=data.map(r=>r.id);
 if(!ids.length)return [];
 const moduleKeys=[...new Set(data.flatMap(row=>[...row.core_modules,...row.extra_modules]))];
 const [cert,orders,incidents,mappings,releases,postSale]=await Promise.all([
  admin.from('custom_commercial_offer_certifications').select('offer_id,version,revoked_at,certified_by,module_keys').in('offer_id',ids),
  admin.from('custom_commercial_offer_orders').select('offer_id,state,recovery_verified_at').in('offer_id',ids),
  admin.from('custom_offer_financial_incidents').select('offer_id').in('offer_id',ids).is('resolved_at',null),
  admin.from('custom_commercial_offer_module_mappings').select('offer_id,module_key,certification_version,mapping_kind,catalog_key,entitlement_keys').in('offer_id',ids),
  admin.from('custom_offer_module_releases').select('module_key,mapping_kind,catalog_key,entitlement_keys,verified_by,revoked_at').in('module_key',moduleKeys),
  admin.from('custom_offer_post_sale').select('offer_id,crm_state,crm_reason,welcome_state,attempts').in('offer_id',ids)
 ]);
 if(cert.error||orders.error||incidents.error||mappings.error||releases.error||postSale.error)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const sameKeys=(a:unknown,b:unknown)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&new Set(a).size===a.length&&new Set(b).size===b.length&&a.every(k=>typeof k==='string'&&b.includes(k));
 const currentCertification=(row:OfferRow)=>{
  const c=cert.data?.find(x=>x.offer_id===row.id);
  const selected=[...row.core_modules,...row.extra_modules];
  if(!c||c.revoked_at||c.certified_by!==ownerId||!sameKeys(c.module_keys,selected))return false;
  const mapped=mappings.data?.filter(x=>x.offer_id===row.id)??[];
  if(!sameKeys(mapped.map(m=>m.module_key),selected))return false;
  return mapped.every(m=>{
   const r=releases.data?.find(x=>x.module_key===m.module_key);
   return m.certification_version===c.version&&!!r&&!r.revoked_at&&r.verified_by===ownerId&&
    r.mapping_kind===m.mapping_kind&&r.catalog_key===m.catalog_key&&sameKeys(r.entitlement_keys,m.entitlement_keys);
  });
 };
 return data.map(row=>({...summary(row as OfferRow),recipientEmail:row.recipient_email,
  supersedesOfferId:row.supersedes_offer_id,
  certified:currentCertification(row as OfferRow),
  orderState:orders.data?.find(o=>o.offer_id===row.id)?.state??null,
  postSale:postSale.data?.find(p=>p.offer_id===row.id)??null,
  financialReview:Boolean(incidents.data?.some(i=>i.offer_id===row.id)),
  recoveryVerified:Boolean(orders.data?.some(o=>o.offer_id===row.id&&o.state==='canceled'&&o.recovery_verified_at))}));
}
export async function certifyCustomOffer(offerId:string){
 const ownerId=await requireOwner();
 if(!isUuid(offerId))throw Error('CUSTOM_OFFER_INVALID');
 const admin=createAdminSupabase();
 const r=await admin.rpc('custom_offer_certify',{p_offer:offerId,p_actor:ownerId,p_version:'custom-scope-v1:'+randomUUID()});
 // Preserve safe actionable domain errors; never expose raw database errors.
 if(r.error){
  const known=new Set(['CUSTOM_CERT_MODULE_NOT_RELEASED','CUSTOM_CERT_OVERLAPPING_RIGHTS','CUSTOM_CERT_DRAFT_REQUIRED','CUSTOM_CERT_ORDER_EXISTS','CUSTOM_CERT_DUPLICATE_MODULE']);
  throw Error(known.has(r.error.message)?r.error.message:'CUSTOM_OFFER_CERTIFICATION_UNAVAILABLE');
 }
 if(r.data!==offerId)throw Error('CUSTOM_OFFER_CERTIFICATION_UNAVAILABLE');
 return {id:offerId,certified:true};
}
export async function reissueCustomOffer(offerId:string,expiresAt:string){
 const ownerId=await requireOwner();
 if(!isUuid(offerId)||!Number.isFinite(Date.parse(expiresAt)))throw Error('CUSTOM_OFFER_INVALID');
 const admin=createAdminSupabase();
 const r=await admin.rpc('custom_offer_reissue',{p_offer:offerId,p_actor:ownerId,p_expires:expiresAt});
 if(r.error||!isUuid(r.data))throw Error('CUSTOM_OFFER_REISSUE_REVIEW_REQUIRED');
 const {data,error}=await admin.from('custom_commercial_offers').select(fields).eq('id',r.data)
  .eq('owner_id',ownerId).eq('state','draft').maybeSingle();
 if(error||!data)throw Error('CUSTOM_OFFER_UNAVAILABLE');
 return summary(data as OfferRow);
}

/** Read current provider evidence only. Never issue a refund or alter a
 * subscription on behalf of an administrative review. */
export async function resolveCustomOfferFinancialReview(offerId:string,note:string){
 const actor=await requireOwner();
 if(!isUuid(offerId)||typeof note!=='string'||note.trim().length<8||note.trim().length>500)
  throw Error('CUSTOM_OFFER_INVALID');
 const admin=createAdminSupabase();
 const [offer,order,incidents]=await Promise.all([
  admin.from('custom_commercial_offers').select('id').eq('id',offerId).eq('owner_id',actor).maybeSingle(),
  admin.from('custom_commercial_offer_orders').select('state,stripe_subscription_id,stripe_customer_id').eq('offer_id',offerId).maybeSingle(),
  admin.from('custom_offer_financial_incidents').select('stripe_event_id,stripe_invoice_id,stripe_charge_id').eq('offer_id',offerId).is('resolved_at',null).limit(101)
 ]);
 if(offer.error||order.error||incidents.error||!offer.data||!order.data||!incidents.data||incidents.data.length>100)
  throw Error('CUSTOM_OFFER_UNAVAILABLE');
 if(!incidents.data.length)return {resolved:0};
 const o=order.data,key=process.env.STRIPE_SECRET_KEY;
 if(!key?.startsWith('sk_live_')||!o.stripe_subscription_id||!o.stripe_customer_id)
  throw Error('CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED');
 const stripe=new Stripe(key);
 const sub=await stripe.subscriptions.retrieve(o.stripe_subscription_id);
 const ref=(v:string|{id:string}|null|undefined)=>typeof v==='string'?v:v?.id;
 if(!sub.livemode||sub.metadata.garciloga_billing!=='custom-commercial-offer-v1'||sub.metadata.offer_id!==offerId||
   ref(sub.customer)!==o.stripe_customer_id)throw Error('CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED');
 const chargeIds=[...new Set(incidents.data.map(i=>i.stripe_charge_id as string))];
 const decisions:{chargeId:string;events:string[];resolution:string}[]=[];
 for(const chargeId of chargeIds){
  const entries=incidents.data.filter(i=>i.stripe_charge_id===chargeId);
  const {data:proof,error}=await admin.from('custom_offer_payment_proofs').select('stripe_invoice_id,stripe_payment_intent_id,amount_cents').eq('stripe_charge_id',chargeId).maybeSingle();
  if(error||!proof||entries.some(i=>i.stripe_invoice_id!==proof.stripe_invoice_id))throw Error('CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED');
  const [charge,disputes]=await Promise.all([stripe.charges.retrieve(chargeId),stripe.disputes.list({charge:chargeId,limit:100})]);
  if(!charge.livemode||charge.currency!=='mxn'||ref(charge.customer)!==o.stripe_customer_id||
   ref(charge.payment_intent)!==proof.stripe_payment_intent_id||charge.amount_captured!==proof.amount_cents||
   disputes.has_more||disputes.data.some(d=>!['won','lost','warning_closed'].includes(d.status)))
   throw Error('CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED');
  const restored=charge.paid&&charge.captured&&charge.status==='succeeded'&&!charge.refunded&&charge.amount_refunded===0&&
   disputes.data.every(d=>d.status==='won'||d.status==='warning_closed')&&(!charge.disputed||disputes.data.length>0);
  const canceled=o.state==='canceled'&&sub.status==='canceled';
  if(!canceled&&!restored)throw Error('CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED');
  decisions.push({chargeId,events:entries.map(i=>i.stripe_event_id),resolution:canceled?'contract_canceled':'payment_restored'});
 }
 let resolved=0;
 for(const d of decisions){
  const r=await admin.rpc('custom_offer_resolve_incidents',{p_offer:offerId,p_actor:actor,p_charge:d.chargeId,
   p_resolution:d.resolution,p_note:note.trim(),p_events:d.events});
  if(r.error||r.data!==d.events.length)throw Error('CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED');
  resolved+=Number(r.data);
 }
 return {resolved};
}

/** Retry the original verified invoice after an administrative reconciliation.
 * This never creates a payment. Stripe authenticates the retrieved event; the
 * common paid-invoice path revalidates all evidence and idempotent delivery. */
export async function retryCustomOfferDelivery(offerId:string){
 const actor=await requireOwner();
 if(!isUuid(offerId)||!customOfferWebhookEnabled())throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const admin=createAdminSupabase();
 const [offer,incidents,receipts]=await Promise.all([
  admin.from('custom_commercial_offers').select('id').eq('id',offerId).eq('owner_id',actor).maybeSingle(),
  admin.from('custom_offer_financial_incidents').select('stripe_event_id').eq('offer_id',offerId).is('resolved_at',null).limit(1),
  admin.from('custom_commercial_offer_receipts').select('stripe_invoice_id,stripe_event_id,paid_until').eq('offer_id',offerId)
   .in('fulfillment_status',['pending','review']).gt('paid_until',new Date().toISOString()).order('paid_until',{ascending:false}).limit(1)
 ]);
 if(offer.error||incidents.error||receipts.error||!offer.data||incidents.data?.length||!receipts.data?.length)
  throw Error('CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED');
 const receipt=receipts.data[0];
 const stripe=new Stripe(process.env.STRIPE_SECRET_KEY!);
 const event=await stripe.events.retrieve(receipt.stripe_event_id);
 if(event.type!=='invoice.paid'||!event.livemode||event.id!==receipt.stripe_event_id||
  (event.data.object as Stripe.Invoice).id!==receipt.stripe_invoice_id)
  throw Error('CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED');
 if(!await recordCustomOfferPaidEvent(stripe,admin,event))throw Error('CUSTOM_OFFER_UNAVAILABLE');
 const check=await admin.from('custom_commercial_offer_receipts').select('fulfillment_status')
  .eq('stripe_invoice_id',receipt.stripe_invoice_id).eq('offer_id',offerId).maybeSingle();
 if(check.error||check.data?.fulfillment_status!=='fulfilled')throw Error('CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED');
 return {fulfilled:true};
}
