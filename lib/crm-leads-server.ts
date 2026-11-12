import 'server-only';
import {createAdminSupabase} from './admin';
import {leadEmail,type IntakeRow} from './crm-leads';
type Admin=ReturnType<typeof createAdminSupabase>;
const COLUMNS='id,account_id,channel,origin,company,contact_name,contact_email,contact_phone,product,created_at,repeat_count,account_created';
export type InboxFilter='all'|'pending'|'read'|'archived'|'everything';
export type InboxItem=IntakeRow&{read:boolean;archived:boolean;archived_at:string|null};
const PAGE=500,MAX=10000;

/** Queues an optional owner alert without altering the intake read/archived state. */
export async function notifyNewLead(admin:Admin,intakeId:string){
 const to=process.env.CRM_LEAD_ALERT_TO??process.env.GARCILOGA_OPS_ALERT_TO,from=process.env.CRM_LEAD_ALERT_FROM??process.env.GARCILOGA_OPS_ALERT_FROM,app=process.env.NEXT_PUBLIC_APP_URL;
 if(!to||!from||!app||process.env.CRM_LEAD_EMAIL_ALERTS==='0')return 'email_not_configured';
 const {data,error}=await admin.from('crm_lead_intakes').select(COLUMNS).eq('id',intakeId).maybeSingle();
 if(error||!data)return 'unavailable';
 const msg=leadEmail(data as IntakeRow,app);
 const r=await admin.rpc('notify_email',{p_dedupe:'crm-lead:'+intakeId,p_template:'crm.new_lead',p_category:'operations',p_user:null,p_email:to,p_sender:from,p_subject:msg.subject,p_body:msg.text});
 return r.error?'unavailable':'queued';
}
/** User-specific reversible archive. The intake and its CRM account remain untouched.
 * Up to 10k records are supported; exports fail closed if this bound is exceeded. */
export async function loadLeadInbox(admin:Admin,userId:string,filter:InboxFilter,maxVisible=200){
 let stopped=false;
 const stopOnError=(error:unknown):never=>{stopped=true;throw error;};
 // Pages within each history retain their order; the two read-only histories
 // are independent and use no shared or cross-user cache.
 const loadIntakes=async()=>{
  const rows:IntakeRow[]=[];
  let truncated=false;
  for(let from=0;!stopped&&from<MAX;from+=PAGE){
   const res=await admin.from('crm_lead_intakes').select(COLUMNS).order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,from+PAGE-1);
   if(res.error)throw Error('LEADS_UNAVAILABLE');
   const batch=(res.data??[]) as IntakeRow[];rows.push(...batch);
   if(batch.length<PAGE)break;
   if(from+PAGE===MAX)truncated=true;
  }
  return {rows,truncated};
 };
 const loadStates=async()=>{
  const rows:{intake_id:string;archived_at:string|null}[]=[];
  let truncated=false;
  for(let from=0;!stopped&&from<MAX;from+=PAGE){
   const res=await admin.from('crm_lead_intake_reads').select('intake_id,archived_at').eq('user_id',userId).order('intake_id').range(from,from+PAGE-1);
   if(res.error)throw Error('LEAD_STATES_UNAVAILABLE');
   const batch=(res.data??[]) as typeof rows;rows.push(...batch);
   if(batch.length<PAGE)break;
   if(from+PAGE===MAX)truncated=true;
  }
  return {rows,truncated};
 };
 // A failure still rejects the whole result. Let in-flight reads settle, but
 // stop the peer chain from starting more pages after observing the failure.
 const [intakes,readStates]=await Promise.all([loadIntakes().catch(stopOnError),loadStates().catch(stopOnError)]);
 const rows=intakes.rows,states=readStates.rows,truncated=intakes.truncated||readStates.truncated;
 const readMap=new Map(states.map(s=>[s.intake_id,s.archived_at]));
 const visible:IntakeRow[]=[];
 let pending=0,total=0;
 for(const r of rows){
  const read=readMap.has(r.id),archived=!!readMap.get(r.id);
  if(!archived){total++;if(!read)pending++;}
  if(filter==='everything'||(filter==='archived'?archived:!archived&&(filter==='all'||(filter==='pending'?!read:read))))visible.push(r);
 }
 // Keep complete counters/export semantics, but decorate only the visible slice.
 const items:InboxItem[]=visible.slice(0,maxVisible).map(r=>({...r,read:readMap.has(r.id),archived:!!readMap.get(r.id),archived_at:readMap.get(r.id)??null}));
 return {items,filteredTotal:visible.length,pending,total,archived:rows.length-total,truncated};
}
