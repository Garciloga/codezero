import 'server-only';
import type {createAdminSupabase} from './admin';
import type {CrmDeal} from './crm';

type Account=CrmDeal&{source:string;organization_id:string|null;next_step:string|null;lost_reason:string|null;crm_contacts:{full_name:string|null;email:string|null;phone:string|null}[]};
export type CrmAccountPage={rows:Account[];selected:Account|null;total:number;active_count:number;archived_count:number;page:number;archived_ids:string[]};
/** Call only after operationsStaff + supportSession checks. No shared cache or fallback to partial data. */
export async function loadCrmAccountPage(admin:ReturnType<typeof createAdminSupabase>,sp:{q?:string;stage?:string;source?:string;segment?:string;archivo?:string;pagina?:string;account?:string}):Promise<CrmAccountPage>{
 const page=Number(sp.pagina??'1');
 const {data,error}=await admin.rpc('crm_account_page',{
  p_query:(sp.q??'').trim().slice(0,120),p_stage:sp.stage??'',p_source:sp.source??'',
  p_segment:sp.segment??'',p_archived:sp.archivo==='archivadas',
  p_page:Number.isSafeInteger(page)&&page>0?page:1,
  p_selected:/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sp.account??'')?sp.account:null
 });
 if(error||!data||!Array.isArray(data.rows))throw Error('CRM_ACCOUNTS_UNAVAILABLE');
 return data as CrmAccountPage;
}
