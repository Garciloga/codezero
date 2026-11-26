import 'server-only';
import {createAdminSupabase} from '../admin';
import {isUuid} from '../commercial-route-auth';
/** Reads authoritative QA records only, never accepts flags from an event or browser. */
export async function loadPricingV21QaOrder(orderId:string,organizationId:string){
 if(process.env.CODEZERO_ENVIRONMENT!=='sandbox'||process.env.CODEZERO_WORKSPACE_SANDBOX!=='1'||process.env.CODEZERO_SANDBOX_PROJECT_REF!=='lfbviwinvgcydgcpfezp'||process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://lfbviwinvgcydgcpfezp.supabase.co'||process.env.VERCEL_ENV==='production'||process.env.GARCILOGA_PRICING_V2_QA!=='1'||process.env.GARCILOGA_PRICING_V21_WEBHOOK_QA!=='1'||!process.env.SUPABASE_SECRET_KEY||!isUuid(orderId)||!isUuid(organizationId))return null;
 const db=createAdminSupabase();
 const {data:o,error}=await db.from('commercial_pricing_v21_qa_orders').select('id,organization_id,actor_id,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id,stripe_session_id,stripe_subscription_id,status,livemode,grants_entitlements,created_at').eq('id',orderId).eq('organization_id',organizationId).maybeSingle();
 if(error)throw Error('QA_ORDER_READ_FAILED');
 if(!o||o.livemode!==false||o.grants_entitlements!==false||!['session_bound','paid_pending_entitlements'].includes(o.status))return null;
 const [consent,customer,binding,actor,internal,legacy,seats]=await Promise.all([
  db.from('commercial_pricing_v21_qa_order_consents').select('accepted_at,test_only').eq('order_id',o.id).eq('consent_version','qa-v21-test-only-2026-11-26').eq('test_only',true).maybeSingle(),
  db.from('commercial_pricing_v21_qa_customer_bindings').select('organization_id').eq('organization_id',organizationId).eq('stripe_customer_id',o.stripe_customer_id).eq('livemode',false).eq('grants_entitlements',false).maybeSingle(),
  db.from('commercial_pricing_v21_qa_provider_bindings').select('stripe_price_id').eq('catalog_version',o.catalog_version).eq('plan_key',o.plan_key).eq('billing_interval',o.billing_interval).eq('unit_amount_cents',o.unit_amount_cents).eq('stripe_price_id',o.stripe_price_id).eq('livemode',false).eq('checkout_enabled',false).eq('grants_entitlements',false).maybeSingle(),
  db.from('organization_memberships').select('role').eq('organization_id',organizationId).eq('user_id',o.actor_id).eq('active',true).in('role',['owner','admin']).maybeSingle(),
  db.from('platform_internal_organizations').select('organization_id').eq('organization_id',organizationId).eq('enabled',true).limit(1),
  db.from('organization_contracts').select('organization_id').eq('organization_id',organizationId).eq('active',true).gt('valid_until',new Date().toISOString()).limit(1),
  db.from('company_seat_orders').select('organization_id').or('organization_id.eq.'+organizationId+',free_organization_id.eq.'+organizationId).limit(1)
 ]);
 if([consent,customer,binding,actor,internal,legacy,seats].some(x=>x.error))throw Error('QA_EVIDENCE_READ_FAILED');
 if(!consent.data||consent.data.test_only!==true||!Number.isFinite(Date.parse(consent.data.accepted_at))||Date.parse(consent.data.accepted_at)<Date.parse(o.created_at)||Date.parse(consent.data.accepted_at)>Date.now()||!customer.data||!binding.data||!actor.data||internal.data?.length!==0||legacy.data?.length!==0||seats.data?.length!==0)return null;
 return {id:o.id,organizationId:o.organization_id,actorId:o.actor_id,catalogVersion:o.catalog_version,plan:o.plan_key,interval:o.billing_interval,seats:o.seats,unitAmountCents:o.unit_amount_cents,customerId:o.stripe_customer_id,priceId:o.stripe_price_id,sessionId:o.stripe_session_id,subscriptionId:o.stripe_subscription_id,status:o.status,livemode:false,grantsEntitlements:false,consentVerified:true,managerVerified:true,internalOrganization:false,legacyClear:true};
}
