import 'server-only';
import {workspaceUser} from './workspace-server';
import {createAdminSupabase} from './admin';
import {RELEASE_NOTES} from './release-notes';
import {WEEKLY_CASES,WEEKLY_CASE_SEEDS,publishedWeeklyCases} from './weekly-cases';
import type {Notice,NoticeType} from './notification-types';
import {localeContext} from './localization/server';
import {systemNoticeTitle} from './horizonte/notice-titles';
/** Sources mix UTC, -06:00 offsets and milliseconds; compare instants, not strings. Unparseable dates sort last. */
export function noticeInstant(at:string){const t=Date.parse(at);return Number.isFinite(t)?t:0;}
/** Event content is read with the user's RLS client. Never copy message or submission bodies. */
export async function loadNotices(){
 const s=await workspaceUser();if(!s)return null;const cutoff=new Date(Date.now()-90*86400000).toISOString(),events:Omit<Notice,'read'>[]=[];
 const sources=["learning_assignments","learning_evidence_history","learning_project_review_runs","support_ticket_messages","organization_messages","mentoring_requests","notice_read_states","notice_preferences","organization_invitations","user_inbox_notifications","platform_announcements","business_ops_notifications"];
 const settled=await Promise.allSettled([
 s.supabase.from('learning_assignments').select('organization_id,activity_key,created_at,due_at,title').eq('user_id',s.user.id).gte('created_at',cutoff).order('created_at',{ascending:false}).limit(80),
 s.supabase.from('learning_evidence_history').select('id,organization_id,observed_at').eq('user_id',s.user.id).in('review_source',['manager','admin']).gte('observed_at',cutoff).order('observed_at',{ascending:false}).limit(80),
 s.supabase.from('learning_project_review_runs').select('submission_id,organization_id,created_at,state,current_stage,snapshot').neq('state','approved').gte('created_at',cutoff).order('created_at',{ascending:false}).limit(80),
 s.supabase.from('support_ticket_messages').select('id,ticket_id,sender_user_id,sender_role,created_at').neq('sender_user_id',s.user.id).gte('created_at',cutoff).order('created_at',{ascending:false}).limit(80),
 s.supabase.from('organization_messages').select('id,organization_id,team_id,author_id,created_at').neq('author_id',s.user.id).is('deleted_at',null).gte('created_at',cutoff).order('created_at',{ascending:false}).limit(80),
 createAdminSupabase().from('mentoring_requests').select('id,status,created_at').eq('learner_id',s.user.id).neq('status','pending').gte('created_at',cutoff).order('created_at',{ascending:false}).limit(30),
 s.supabase.from('notice_read_states').select('event_key').eq('user_id',s.user.id).gte('read_at',cutoff),
 s.supabase.from('notice_preferences').select('disabled_types').eq('user_id',s.user.id).maybeSingle(),
 // Account email comes from verified Auth, not request input or mutable profile text.
 s.user.email_confirmed_at&&s.user.email?createAdminSupabase().from('organization_invitations').select('id,expires_at').ilike('email',s.user.email.replace(/[\\%_]/g,'\\$&')).is('accepted_at',null).is('revoked_at',null).gt('expires_at',new Date().toISOString()).limit(30):Promise.resolve({data:[],error:null}),
 // In-app channel (F8): rows written by the server, read here through the user's own RLS policy.
 s.supabase.from('user_inbox_notifications').select('id,category,title,href,created_at').eq('user_id',s.user.id).gte('created_at',cutoff).order('created_at',{ascending:false}).limit(80),
 // Centro Global de Comunicados: mismo filtro de audiencia, vigencia y RLS que los banners.
 Promise.resolve().then(()=>s.supabase.rpc('announcements_for_me')),
 // Workforce inbox events are tenant-scoped by business_ops_notifications RLS.
 s.supabase.from('business_ops_notifications').select('id,organization_id,kind,title,created_at')
  .eq('recipient_id',s.user.id).or('kind.like.time_tracking.%,kind.like.leave.%')
  .gte('created_at',cutoff).order('created_at',{ascending:false}).limit(80),
 ]);
 const unavailable:string[]=[];
 function result<T extends {data:unknown;error:unknown}>(value:PromiseSettledResult<T>,index:number):T{
  if(value.status==='fulfilled'&&!value.value.error)return value.value;
  unavailable.push(sources[index]);
  console.error('NOTIFICATIONS_SOURCE_UNAVAILABLE',sources[index]);
  return {data:null,error:true} as T;
 }
 const results=[result(settled[0],0),result(settled[1],1),result(settled[2],2),result(settled[3],3),result(settled[4],4),result(settled[5],5),result(settled[6],6),result(settled[7],7),result(settled[8],8),result(settled[9],9),result(settled[10],10),result(settled[11],11)] as const;
 // Read states and preferences must remain reliable: do not disclose disabled categories
 // or claim that a previously read notice is unread when these reads fail.
 if(results[6].error||results[7].error)throw Error('NOTIFICATIONS_UNAVAILABLE');
 // Only system-written titles are translated; announcements keep the words of whoever wrote them.
 const {locale}=await localeContext();
 const add=(id:string,type:NoticeType,title:string,href:string,at:string)=>events.push({id,type,title:id.startsWith('announcement:')?title:systemNoticeTitle(title,locale),href,at});
 for(const a of results[0].data??[]){const due=a.due_at&&Date.parse(a.due_at)-Date.now()<7*86400000;add('assignment:'+a.organization_id+':'+a.activity_key+(due?':due':''),'assignment',due?'Asignación próxima a vencer':'Nueva asignación','/role-training?organization_id='+a.organization_id,a.created_at);}
 for(const r of results[1].data??[])add('review:'+r.id,'review','Tu entrega recibió revisión','/role-training'+(r.organization_id?'?organization_id='+r.organization_id:''),r.observed_at);
 for(const r of results[2].data??[])if(r.snapshot?.[r.current_stage]?.reviewers?.some((p:{id:string})=>p.id===s.user.id))add('review-pending:'+r.submission_id+':'+r.current_stage,'review','Entrega pendiente de tu revisión','/role-training/review'+(r.organization_id?'?organization_id='+r.organization_id:''),r.created_at);
 for(const m of results[3].data??[])if(['owner','admin'].includes(m.sender_role))add('ticket:'+m.id,'ticket','Respuesta a tu ticket','/help/tickets/'+m.ticket_id,m.created_at);
 for(const m of results[4].data??[])add('message:'+m.id,'message','Nuevo mensaje de compañía','/teams/'+m.organization_id+'/messages'+(m.team_id?'?team='+m.team_id:''),m.created_at);
 for(const m of results[5].data??[])add('mentoring:'+m.id+':'+m.status,'mentoring','Tu solicitud de mentoría cambió de estado','/mentoring',m.created_at);
 for(const i of results[8].data??[])add('invitation:'+i.id,'invitation','Invitación a una compañía','/teams/join?id='+i.id,new Date(Date.parse(i.expires_at)-7*86400000).toISOString());
 for(const w of publishedWeeklyCases())add('weekly:'+w.key,'weekly','Caso semanal disponible','/weekly-cases',WEEKLY_CASE_SEEDS[WEEKLY_CASES.indexOf(w)][0]+'T00:00:00-06:00');
 for(const n of results[9].data??[])add('inbox:'+n.id,n.category as NoticeType,n.title,n.href,n.created_at);
 for(const n of results[11].data??[]){
   const href=n.kind.startsWith('time_tracking.overtime.')
    ?(n.kind.endsWith('.approved')||n.kind.endsWith('.rejected')
      ?'/asistencia?empresa='+n.organization_id
      :'/asistencia/equipo?empresa='+n.organization_id)
    :(n.kind==='leave.todo'||n.kind==='leave.reassigned'
      ?'/time-off/aprobaciones?empresa='+n.organization_id
      :'/time-off?empresa='+n.organization_id);
   add('workforce:'+n.id,'operations',n.title,href,n.created_at);
 }
 for(const a of (results[10].data??[]) as {id:string;title:string;priority:string;published_at:string|null;starts_at:string}[])add('announcement:'+a.id,a.priority==='info'?'news':'operations',a.title,'/notifications',a.published_at&&a.published_at>a.starts_at?a.published_at:a.starts_at);
 for(const n of RELEASE_NOTES)if(n.date>=cutoff.slice(0,10))add('news:'+n.id,'news',n.title,'/news',n.date+'T00:00:00Z');
 const disabled=results[7].data?.disabled_types??[],read=new Set((results[6].data??[]).map(r=>r.event_key));
 const notices=events.filter(e=>!disabled.includes(e.type)).sort((a,b)=>noticeInstant(b.at)-noticeInstant(a.at)).slice(0,150).map(e=>({...e,read:read.has(e.id)}));return {session:s,notices,disabled,unavailable};
}
