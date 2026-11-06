import 'server-only';
import {createAdminSupabase} from './admin';
import {leadEmail,leadIntakeSummary,type IntakeRow} from './crm-leads';
import {webLeadFunnel} from './organic-conversions';
type Admin=ReturnType<typeof createAdminSupabase>;
const COLUMNS='id,account_id,channel,origin,company,contact_name,contact_email,contact_phone,product,detail,created_at,repeat_count,account_created';

/** Optional email channel: only when an owner alert address and sender are configured.
 * Queued in the existing outbox (dedupe per intake, suppressions honoured) and sent
 * by the existing operations dispatcher. Push is automatic via the inbox trigger. */
export async function notifyNewLead(admin:Admin,intakeId:string){
 const to=process.env.CRM_LEAD_ALERT_TO??process.env.GARCILOGA_OPS_ALERT_TO,from=process.env.CRM_LEAD_ALERT_FROM??process.env.GARCILOGA_OPS_ALERT_FROM,app=process.env.NEXT_PUBLIC_APP_URL;
 if(!to||!from||!app||process.env.CRM_LEAD_EMAIL_ALERTS==='0')return 'email_not_configured';
 const {data,error}=await admin.from('crm_lead_intakes').select(COLUMNS).eq('id',intakeId).maybeSingle();
 if(error||!data)return 'unavailable';
 const msg=leadEmail(data as IntakeRow,app);
 const r=await admin.rpc('notify_email',{p_dedupe:'crm-lead:'+intakeId,p_template:'crm.new_lead',p_category:'operations',p_user:null,p_email:to,p_sender:from,p_subject:msg.subject,p_body:msg.text});
 return r.error?'unavailable':'queued';
}
export async function loadLeadInbox(admin:Admin,userId:string,filter:'all'|'pending'|'read'|'demo'){
 const since=new Date(Date.now()-30*86400000).toISOString();
 const [rows,reads,mails]=await Promise.all([
  admin.from('crm_lead_intakes').select(COLUMNS).order('created_at',{ascending:false}).limit(200),
  admin.from('crm_lead_intake_reads').select('intake_id').eq('user_id',userId).limit(5000),
  admin.from('notification_outbox').select('state').eq('template','crm.lead_followup').gte('created_at',since).order('created_at',{ascending:false}).limit(500),
 ]);
 if(rows.error||reads.error||mails.error)throw Error('LEADS_UNAVAILABLE');
 const ids=[...new Set((rows.data??[]).filter(r=>r.channel==='web').map(r=>r.account_id).filter((x):x is string=>typeof x==='string'))];
 const stages=ids.length?await admin.from('crm_accounts').select('id,stage').in('id',ids).limit(200):{data:[],error:null};
 if(stages.error)throw Error('LEADS_PIPELINE_UNAVAILABLE');
 const read=new Set((reads.data??[]).map(r=>r.intake_id as string));
 const all=((rows.data??[]) as IntakeRow[]).map(r=>({...r,read:read.has(r.id)}));
 const mailsByState=new Map<string,number>();
 for(const m of mails.data??[])mailsByState.set(m.state,(mailsByState.get(m.state)??0)+1);
 const followups={queued:(mailsByState.get('queued')??0)+(mailsByState.get('sending')??0),
  sent:mailsByState.get('sent')??0,delivered:mailsByState.get('delivered')??0,
  failed:(mailsByState.get('failed')??0)+(mailsByState.get('dead')??0)+(mailsByState.get('bounced')??0),
  suppressed:mailsByState.get('suppressed')??0,
  sampleLimited:(mails.data?.length??0)===500};
 return {items:all.filter(r=>filter==='demo'?(r.channel==='web'&&r.detail?.request_type==='demo'):filter==='all'||(filter==='read')===r.read),pending:all.filter(r=>!r.read).length,total:all.length,summary:leadIntakeSummary(all),followups,funnel:webLeadFunnel(all,stages.data??[],all.length===200)};
}
