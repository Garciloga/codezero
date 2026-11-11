import 'server-only';
import type {createAdminSupabase} from './admin';
export type CrmActivity={id:string;account_id:string;kind:string;body:string|null;created_at:string};
/** Caller authorizes platform operations, rejects support and resolves the selected account first. */
export async function loadCrmAccountActivities(admin:ReturnType<typeof createAdminSupabase>,accountId:string):Promise<CrmActivity[]|null>{
 try{
  const {data,error}=await admin.from('crm_activities').select('id,account_id,kind,body,created_at')
   .eq('account_id',accountId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(40);
  if(error||!Array.isArray(data)||data.length>40||!data.every((row:CrmActivity)=>row&&row.account_id===accountId))return null;
  return data as CrmActivity[];
 }catch{return null;}
}
