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
 const rows:IntakeRow[]=[];
 const states:{intake_id:string;archived_at:string|null}[]=[];
 let truncated=false;
 for(let from=0;from<MAX;from+=PAGE){
  const res=await admin.from('crm_lead_intakes').select(COLUMNS).order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,from+PAGE-1);
  if(res.error)throw Error('LEADS_UNAVAILABLE');
  const batch=(res.data??[]) as IntakeRow[];rows.push(...batch);
  if(batch.length<PAGE)break;
  if(from+PAGE===MAX)truncated=true;
 }
 for(let from=0;from<MAX;from+=PAGE){
  const res=await admin.from('crm_lead_intake_reads').select('intake_id,archived_at').eq('user_id',userId).order('intake_id').range(from,from+PAGE-1);
  if(res.error)throw Error('LEAD_STATES_UNAVAILABLE');
  const batch=(res.data??[]) as typeof states;states.push(...batch);
  if(batch.length<PAGE)break;
  if(from+PAGE===MAX)truncated=true;
 }
 const readMap=new Map(states.map(s=>[s.intake_id,s.archived_at]));
 const all:InboxItem[]=rows.map(r=>({ ...r,read:readMap.has(r.id),archived:!!readMap.get(r.id),archived_at:readMap.get(r.id)??null }));
 const active=all.filter(r=>!r.archived);
 const visible=all.filter(r=>filter==='everything'||(filter==='archived'?r.archived:!r.archived&&(filter==='all'||(filter==='pending'?!r.read:r.read))));
 return {items:visible.slice(0,maxVisible),filteredTotal:visible.length,pending:active.filter(r=>!r.read).length,total:active.length,archived:all.length-active.length,truncated};
}
