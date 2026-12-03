import 'server-only';
import Stripe from 'stripe';
import {companyContext} from '../company-server';
import {createAdminSupabase} from '../admin';
import {isPlatformInternalOrganization} from '../platform-internal-server';
import {qaStatusBoundary,projectQaOrder,type QaOrderStatus} from './pricing-360-v21-order-status.mjs';
/** A read-only QA view. Recheck authorization before using administrative read credentials. */
export async function getPricingV21QaStatus(org:string):Promise<QaOrderStatus|null>{
 if(!qaStatusBoundary(process.env)||!process.env.SUPABASE_SECRET_KEY)return null;
 const ctx=await companyContext(org);
 if(!ctx?.manager||await isPlatformInternalOrganization(org))return null;
 try{
  const db=createAdminSupabase();
  const {data:order,error}=await db.from('commercial_pricing_v21_qa_orders').select('id,organization_id,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,base_amount_cents,stripe_customer_id,stripe_price_id,stripe_session_id,stripe_subscription_id,status,livemode,grants_entitlements').eq('organization_id',org).in('status',['reserved','session_bound','paid_pending_entitlements','payment_failed']).maybeSingle();
  if(error)return {kind:'unavailable'};
  if(!order)return {kind:'empty'};
  const [observation,receipt]=await Promise.all([
   db.from('commercial_pricing_v21_qa_tax_review').select('order_id,amount_paid_cents,tax_cents,source,taxability_reason,livemode,signature_verified,grants_entitlements').eq('order_id',order.id).maybeSingle(),
   db.from('commercial_pricing_v21_qa_receipts').select('order_id,organization_id,stripe_session_id,stripe_customer_id,stripe_price_id,stripe_subscription_id,seats,unit_amount_cents,amount_paid_cents,tax_cents,livemode,grants_entitlements').eq('order_id',order.id).order('period_end',{ascending:false}).limit(1).maybeSingle()
  ]);
  if(observation.error||receipt.error)return {kind:'unavailable'};
  let session:unknown=null,lines:unknown=null;
  const key=process.env.STRIPE_TEST_SECRET_KEY;
  if(!observation.data&&!receipt.data&&order.status==='session_bound'&&typeof key==='string'&&/^(?:sk|rk)_test_[A-Za-z0-9]+$/.test(key)&&/^cs_test_[A-Za-z0-9]+$/.test(order.stripe_session_id??'')){
   const stripe=new Stripe(key,{maxNetworkRetries:0,timeout:5000});
   [session,lines]=await Promise.all([stripe.checkout.sessions.retrieve(order.stripe_session_id),stripe.checkout.sessions.listLineItems(order.stripe_session_id,{limit:2})]);
  }
  return projectQaOrder({organizationId:org,order,observation:observation.data,receipt:receipt.data,session,lines,now:Math.floor(Date.now()/1000)});
 }catch{return {kind:'unavailable'}}
}
