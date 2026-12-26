import 'server-only';
import {createAdminSupabase,requireAdmin} from './admin';
import {getServerUser} from './supabase-server';
import {companyContext,companyCapacity} from './company-server';
import {operationsEnabled} from './operations-feature';
import {retentionAlerts,type OrgSignal,type LearnerSignal,type DealSignal} from './retention-alerts';
import {businessModuleReleased} from './business-operations/release';
import {runBusinessAlerts} from './business-operations/alerts-job.mjs';
import {customerAdoptionAlerts,type CustomerUsageSnapshot} from './crm-customer-adoption';
/** Platform staff (Garciloga owner/admin) for CRM, retention and beta administration. */
export async function operationsStaff(){
 if(!operationsEnabled())return null;
 const {data:{user}}=await getServerUser();if(!user)return null;
 try{const profile=await requireAdmin(user.id);return {user,profile};}catch{return null;}
}
/** Company owner/admin for imports, licenses and evaluation reports. */
export async function operationsCompany(org:string){
 if(!operationsEnabled())return null;
 const session=await companyContext(org);
 if(!session?.manager)return null;
 return session;
}
/** Company leaders need an explicit team invite grant; no implicit elevation. */
export async function operationsImportCompany(org:string){
 if(!operationsEnabled())return null;
 const session=await companyContext(org);if(!session)return null;
 if(session.manager)return session;
 if(!['manager','supervisor'].includes(session.membership.role))return null;
 const {data,error}=await createAdminSupabase().from('organization_team_grants').select('team_id').eq('organization_id',org).eq('user_id',session.user.id).eq('can_invite',true).limit(1);
 return !error&&data?.length?session:null;
}
export async function companyImportContext(org:string){
 const admin=createAdminSupabase();
 const readAll=async <T>(read:(start:number,end:number)=>PromiseLike<{data:T[]|null;error:unknown;count:number|null}>)=>{
  const rows:T[]=[];let total:number|null=null;
  for(let start=0;start<50000;start+=500){
   const result=await read(start,start+499);
   if(result.error||result.count===null||!Number.isSafeInteger(result.count))throw Error('COMPANY_DATA_UNAVAILABLE');
   if(total===null)total=result.count;
   if(total!==result.count||!result.data||result.data.length!==Math.min(500,total-start))throw Error('COMPANY_DATA_CHANGED');
   rows.push(...result.data);
   if(rows.length===total)return rows;
  }
  throw Error('COMPANY_DATA_TOO_LARGE');
 };
 const cutoff=new Date().toISOString();
 const [former,branches,departments,linked]=await Promise.all([
  readAll((start,end)=>admin.from('organization_memberships').select('user_id',{count:'exact'}).eq('organization_id',org).eq('active',false).order('user_id').range(start,end)),
  readAll((start,end)=>admin.from('tt_branches').select('id,code',{count:'exact'}).eq('organization_id',org).eq('active',true).order('id').range(start,end)),
  readAll((start,end)=>admin.from('tt_departments').select('id,name',{count:'exact'}).eq('organization_id',org).order('id').range(start,end)),
  readAll((start,end)=>admin.from('tt_employees').select('id,employee_number',{count:'exact'}).eq('organization_id',org).not('user_id','is',null).order('id').range(start,end))]);
 const [members,invites,teams,capacity,staged]=await Promise.all([
  readAll((start,end)=>admin.from('organization_memberships').select('user_id,role',{count:'exact'}).eq('organization_id',org).eq('active',true).order('user_id').range(start,end)),
  readAll((start,end)=>admin.from('organization_invitations').select('id,email',{count:'exact'}).eq('organization_id',org).is('accepted_at',null).is('revoked_at',null).gt('expires_at',cutoff).order('id').range(start,end)),
  readAll((start,end)=>admin.from('organization_teams').select('id,name',{count:'exact'}).eq('organization_id',org).order('id').range(start,end)),
  companyCapacity(org),
  readAll((start,end)=>admin.from('company_import_rows').select('id,email',{count:'exact'}).eq('organization_id',org).in('state',['pending','queued','sending','failed','attention']).order('id').range(start,end))]);
 // Memberships reference auth.users. Resolve profile emails in bounded batches.
 const ids=members.map(m=>m.user_id),formerIds=former.map(m=>m.user_id);
 const emails=new Map<string,string>();
 const allIds=[...ids,...formerIds];
 for(let start=0;start<allIds.length;start+=100){
  const batch=allIds.slice(start,start+100);
  const profiles=await admin.from('profiles').select('id,email').in('id',batch);
  if(profiles.error||!profiles.data||profiles.data.length!==batch.length)throw Error('COMPANY_DATA_UNAVAILABLE');
  for(const profile of profiles.data)emails.set(profile.id,String(profile.email??'').toLowerCase());
 }
 return {
  memberEmails:ids.map(id=>emails.get(id)??''),
  managerEmails:members.filter(m=>m.role!=='learner').map(m=>emails.get(m.user_id)??''),
  pendingEmails:[...invites.map(i=>i.email),...staged.map(i=>i.email)],
  teams:teams.map(t=>t.name),
  available:capacity.available,
  formerEmails:formerIds.map(id=>emails.get(id)??'').filter(Boolean),
  branchCodes:branches.map(b=>String(b.code??'')).filter(Boolean),
  departments:departments.map(d=>String(d.name??'')).filter(Boolean),
  linkedEmployeeNumbers:linked.map(e=>String(e.employee_number??'')).filter(Boolean),
 };
}
/**
 * Daily job: overdue-work notices of Business Operations, then retention alerts and the purge of expired data.
 * Business alerts go first and never throw, so neither part can stop the other.
 */
export async function runOperationsJob(now=Date.now()){
 const admin=createAdminSupabase();
 const businessAlerts=await runBusinessAlerts(()=>admin.rpc('business_ops_scan_alerts_system'),{enabled:businessModuleReleased('operations')});
 const [orgs,learners,deals]=await Promise.all([
  admin.rpc('retention_org_signals'),admin.rpc('retention_learner_signals'),
  admin.from('crm_accounts').select('id,stage,next_step_at,updated_at').not('stage','in','(won,lost)')]);
 if(orgs.error||learners.error||deals.error)throw Error('SIGNALS_UNAVAILABLE');
 const alerts=retentionAlerts({orgs:(orgs.data??[]) as OrgSignal[],learners:(learners.data??[]) as LearnerSignal[],deals:(deals.data??[]) as DealSignal[]},now);
 // Include genuine tenant-scoped Customer 360 activity. Keyset pagination avoids the REST row cap.
 let cursor:string|null=null;
 while(true){
  const batch=await admin.rpc('crm_customer_usage_batch',{p_after:cursor,p_limit:100});
  if(batch.error)throw Error('CUSTOMER_ACTIVITY_UNAVAILABLE');
  const rows=(batch.data??[]) as {account_id:string;snapshot:CustomerUsageSnapshot|null}[];
  for(const row of rows)alerts.push(...customerAdoptionAlerts(row.snapshot,now));
  if(rows.length<100)break;
  const next=rows[rows.length-1]?.account_id;
  if(!next||next===cursor)throw Error('CUSTOMER_ACTIVITY_PAGINATION_INVALID');
  cursor=next;
 }
 const recorded=await admin.rpc('record_retention_alerts',{p_alerts:alerts});if(recorded.error)throw Error('ALERTS_NOT_RECORDED');
 const purged=await admin.rpc('purge_operational_data');if(purged.error)throw Error('PURGE_FAILED');
 return {computed:alerts.length,inserted:recorded.data as number,purged:purged.data,businessAlerts};
}
