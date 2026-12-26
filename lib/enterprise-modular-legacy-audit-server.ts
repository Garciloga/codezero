import 'server-only';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {
 assessLegacyBillingCollision,type LegacyBillingFacts,type LegacyBillingDecision
} from './enterprise-modular-legacy-collision.ts';

/**
 * Read-only legacy billing snapshot. No contract migration or entitlement
 * update. Never treat an errored/partial query as an empty organization.
 */
export async function auditEnterpriseLegacyBilling(
 organizationId:string, nowEpochMs=Date.now()
):Promise<LegacyBillingDecision>{
 if(!isUuid(organizationId))throw Error('INVALID_ORGANIZATION_ID');
 const admin=createAdminSupabase();
 const [contract,subscriptions,orders,entitlements]=await Promise.all([
  admin.from('organization_contracts')
   .select('active,valid_until,seat_limit,plan_name')
   .eq('organization_id',organizationId).maybeSingle(),
  admin.from('organization_module_subscriptions')
   .select('status,source,current_period_end,livemode')
   .eq('organization_id',organizationId).limit(101),
  admin.from('company_seat_orders')
   .select('status,stripe_subscription_id')
   // Some legacy free-to-paid orders are linked through free_organization_id.
   .or('organization_id.eq.'+organizationId+',free_organization_id.eq.'+organizationId)
   .limit(101),
  admin.from('organization_module_entitlements')
   .select('entitlement_key,active,valid_until,sources')
   .eq('organization_id',organizationId).limit(101)
 ]);
 if(contract.error||subscriptions.error||orders.error||entitlements.error||
    (subscriptions.data?.length??0)>100||(orders.data?.length??0)>100||
    (entitlements.data?.length??0)>100)
   throw Error('LEGACY_BILLING_AUDIT_UNAVAILABLE');
 const facts:LegacyBillingFacts={
  contract:contract.data?{
   active:contract.data.active,validUntil:contract.data.valid_until,
   seatLimit:contract.data.seat_limit,planName:contract.data.plan_name
  }:null,
  subscriptions:(subscriptions.data??[]).map(x=>({
   status:x.status,source:x.source,currentPeriodEnd:x.current_period_end,
   livemode:x.livemode
  })),
  seatOrders:(orders.data??[]).map(x=>({
   status:x.status,stripeSubscriptionId:x.stripe_subscription_id
  })),
  entitlements:(entitlements.data??[]).map(x=>({
   entitlementKey:x.entitlement_key,active:x.active,
   validUntil:x.valid_until,sources:x.sources
  }))
 };
 return assessLegacyBillingCollision(facts,nowEpochMs);
}

/** Existing paid plans require owner-supervised migration, never a second checkout. */
export async function requireEnterpriseNoLegacyDoubleCharge(organizationId:string):Promise<void>{
 const decision=await auditEnterpriseLegacyBilling(organizationId);
 if(!decision.permitted)throw Error('LEGACY_CONTRACT_MIGRATION_REQUIRED');
}
