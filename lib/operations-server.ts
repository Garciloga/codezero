import 'server-only';
import {createAdminSupabase,requireAdmin} from './admin';
import {getServerUser} from './supabase-server';
import {companyContext,companyCapacity} from './company-server';
import {operationsEnabled} from './operations-feature';
import {retentionAlerts,type OrgSignal,type LearnerSignal,type DealSignal} from './retention-alerts';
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
 const [members,invites,teams,capacity,staged]=await Promise.all([
  admin.from('organization_memberships').select('user_id,role').eq('organization_id',org).eq('active',true),
  admin.from('organization_invitations').select('email').eq('organization_id',org).is('accepted_at',null).is('revoked_at',null).gt('expires_at',new Date().toISOString()),
  admin.from('organization_teams').select('name').eq('organization_id',org),
  companyCapacity(org),admin.from('company_import_rows').select('email').eq('organization_id',org).in('state',['pending','queued','sending','failed','attention'])]);
 if(members.error||invites.error||teams.error||staged.error)throw Error('COMPANY_DATA_UNAVAILABLE');
 // Memberships reference auth.users, so emails are resolved in a second bounded query.
 const ids=(members.data??[]).map(m=>m.user_id);
 const profiles=ids.length?await admin.from('profiles').select('id,email').in('id',ids):{data:[],error:null};
 if(profiles.error)throw Error('COMPANY_DATA_UNAVAILABLE');
 const emails=new Map((profiles.data??[]).map(p=>[p.id,String(p.email??'').toLowerCase()]));
 return {
  memberEmails:ids.map(id=>emails.get(id)??''),
  managerEmails:(members.data??[]).filter(m=>m.role!=='learner').map(m=>emails.get(m.user_id)??''),
  pendingEmails:[...(invites.data??[]).map(i=>i.email),...(staged.data??[]).map(i=>i.email)],
  teams:(teams.data??[]).map(t=>t.name),
  available:capacity.available,
 };
}
/** Daily job: compute and store retention alerts, then purge expired operational data. */
export async function runOperationsJob(now=Date.now()){
 const admin=createAdminSupabase();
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
 return {computed:alerts.length,inserted:recorded.data as number,purged:purged.data};
}
