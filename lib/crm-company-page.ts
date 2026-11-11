import 'server-only';
import type {createAdminSupabase} from './admin';
import type {Contract,TalentSub} from './crm-workspace';
type Company={id:string;name:string;active:boolean;created_at:string};
const isCompany=(row:unknown):row is Company=>typeof row==='object'&&row!==null
 &&'id' in row&&typeof row.id==='string'&&'name' in row&&typeof row.name==='string'
 &&'active' in row&&typeof row.active==='boolean'&&'created_at' in row&&typeof row.created_at==='string';
export type CrmCompanyPage={rows:Company[];total:number;page:number};
/** Platform operations only, after authorization/support checks. No shared cache. */
export async function loadCrmCompanyPage(admin:ReturnType<typeof createAdminSupabase>,value:string|undefined):Promise<CrmCompanyPage>{
 const requested=Number(value??'1');
 const {data,error}=await admin.rpc('crm_company_page',{p_page:Number.isSafeInteger(requested)&&requested>0?requested:1});
 if(error||!data||!Array.isArray(data.rows)||data.rows.length>50
  ||!Number.isSafeInteger(data.total)||data.total<0||!Number.isSafeInteger(data.page)||data.page<1
  ||data.page>Math.max(1,Math.ceil(data.total/50))
  ||data.rows.length!==Math.min(50,Math.max(0,data.total-(data.page-1)*50))
  ||!data.rows.every(isCompany)
  ||new Set(data.rows.map((row:Company)=>row.id)).size!==data.rows.length)throw Error('CRM_COMPANIES_UNAVAILABLE');
 return data as CrmCompanyPage;
}
/** Load services only for the companies displayed, never silently report an error as no contract. */
export async function loadCrmCompanyServices(admin:ReturnType<typeof createAdminSupabase>,ids:string[],talentOn:boolean):Promise<{contracts:Contract[];subs:TalentSub[]|null}>{
 const unique=[...new Set(ids)];
 if(!unique.length)return {contracts:[],subs:talentOn?[]:null};
 const [contracts,subs]=await Promise.all([
  admin.from('organization_contracts').select('organization_id,plan_name,seat_limit,valid_until,active').in('organization_id',unique),
  talentOn?admin.from('talent_subscriptions').select('organization_id,plan,status,current_period_end').in('organization_id',unique):Promise.resolve({data:null,error:null})
 ]);
 if(contracts.error||subs.error||!Array.isArray(contracts.data)||(talentOn&&!Array.isArray(subs.data))
  ||![...contracts.data,...(subs.data??[])].every(row=>unique.includes(row.organization_id)))throw Error('CRM_COMPANY_SERVICES_UNAVAILABLE');
 return {contracts:contracts.data,subs:subs.data};
}
