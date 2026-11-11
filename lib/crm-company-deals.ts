import 'server-only';
import type {createAdminSupabase} from './admin';
type CompanyDeal={id:string;name:string;organization_id:string};
/** Only after operationsStaff + supportSession checks; no cross-request cache. */
export async function loadCrmCompanyDeals(admin:ReturnType<typeof createAdminSupabase>,organizationIds:string[]){
 const ids=[...new Set(organizationIds)];
 if(!ids.length)return new Map<string,CompanyDeal>();
 const {data,error}=await admin.rpc('crm_company_deals',{p_organization_ids:ids});
 const allowed=new Set(ids);
 if(error||!Array.isArray(data)||!data.every(row=>row&&typeof row.id==='string'&&typeof row.name==='string'&&allowed.has(row.organization_id))
  ||new Set(data.map(row=>row.organization_id)).size!==data.length)throw Error('CRM_COMPANY_DEALS_UNAVAILABLE');
 return new Map<string,CompanyDeal>(data.map(row=>[row.organization_id,row]));
}
