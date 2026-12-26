/** Shared server-side source of truth for Harkat CS suggestions.
 * Use the same verified inputs for owner actions and Nara's internal cron.
 * No external API, customer contact, payroll or billing mutations.
 */
import {createAdminSupabase} from './admin';
import {evaluateCustomerAdoption,type CustomerUsageSnapshot} from './crm-customer-adoption';
import {evaluateCustomerSupport,type CustomerSupportSnapshot} from './crm-customer-support';
import {evaluateCustomerPulse,type CustomerPulseSnapshot} from './crm-customer-pulse';
import {customerCommercialSummary,type CustomerContract} from './crm-customer-commercial';
import {customerSuccessPriorities} from './crm-customer-success-priorities';
import {assertCustomerSuccessAccountScope} from './crm-customer-success-scope';

type Admin=ReturnType<typeof createAdminSupabase>;

export async function verifiedCustomerSuccessSuggestions(admin:Admin,accountId:string,organizationId:string){
 // Resolve and verify the CRM customer and active organization before retrieving
 // contract, membership and onboarding evidence. Never trust a supplied tenant id.
 const [crmAccount,scopeOrganization]=await Promise.all([
  admin.from('crm_accounts').select('id,stage,organization_id').eq('id',accountId).maybeSingle(),
  admin.from('organizations').select('id,active').eq('id',organizationId).maybeSingle(),
 ]);
 if(crmAccount.error||scopeOrganization.error)
  throw new Error('CUSTOMER_SUCCESS_SCOPE_UNAVAILABLE');
 assertCustomerSuccessAccountScope(crmAccount.data,scopeOrganization.data,accountId,organizationId);
 const [usage,support,pulse,contract,seats,enabled,tasks]=await Promise.all([
  admin.rpc('crm_customer_usage_snapshot',{p_account:accountId}),
  admin.rpc('crm_customer_support_summary',{p_account:accountId}),
  admin.rpc('crm_customer_pulse_summary',{p_account:accountId}),
  admin.from('organization_contracts').select('plan_name,seat_limit,active,valid_until').eq('organization_id',organizationId).maybeSingle(),
  admin.from('organization_memberships').select('user_id',{count:'exact',head:true}).eq('organization_id',organizationId),
  admin.from('organization_memberships').select('user_id',{count:'exact',head:true}).eq('organization_id',organizationId).eq('active',true),
  admin.from('crm_customer_tasks').select('milestone_key,status').eq('account_id',accountId).limit(101),
 ]);
 if(usage.error||support.error||pulse.error||contract.error||seats.error||enabled.error||tasks.error||
    seats.count===null||enabled.count===null)
  throw new Error('CUSTOMER_SUCCESS_SOURCES_UNAVAILABLE');
 if(usage.data&&(
    (usage.data as CustomerUsageSnapshot).account_id!==accountId||
    (usage.data as CustomerUsageSnapshot).organization_id!==organizationId
   ))throw new Error('CUSTOMER_SUCCESS_USAGE_SCOPE_MISMATCH');
 const milestones=(tasks.data??[]).filter(t=>t.milestone_key);
 const commercial=customerCommercialSummary({
  contract:contract.data as CustomerContract|null,
  assignedSeats:seats.count,enabledMembers:enabled.count,
  entitlements:[],subscriptions:[],receipts:[],
 });
 return customerSuccessPriorities({
  adoption:evaluateCustomerAdoption((usage.data??null) as CustomerUsageSnapshot|null),
  support:evaluateCustomerSupport((support.data??null) as CustomerSupportSnapshot|null),
  commercial,
  pulse:evaluateCustomerPulse((pulse.data??null) as CustomerPulseSnapshot|null),
  onboarding:{
   established:milestones.length,completed:milestones.filter(t=>t.status==='done').length,
   partial:(tasks.data?.length??0)>100,
  },
 });
}
