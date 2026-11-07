import LocalizedContent from '../../../components/localization/server';
import {randomUUID} from 'node:crypto';
import Link from 'next/link';
import {supportModuleLabel} from '../../../../lib/support-modules.mjs';
import {notFound,redirect} from 'next/navigation';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../lib/admin';
import {localeContext} from '../../../../lib/localization/server';
import {supportOpsCopy,ticketPriorities} from '../../../../lib/localization/support-ops-copy';
import {supportTicketPlanHistory} from '../../../../lib/p0/support-ticket-history.mjs';

type Props={params:Promise<{id:string}>;searchParams:Promise<{result?:string}>};
const enabled=()=>process.env.CODEZERO_ENVIRONMENT==='sandbox'&&process.env.GARCILOGA_SUPPORT_OPERATOR_DESK==='1';
const fieldStyle={padding:10,borderRadius:10,border:'1px solid #d8dee8',width:'100%'} as const;

export default async function OperatorTicketDetail({params,searchParams}:Props) {
  if(!enabled()) notFound();
  const {id}=await params;
  const ticketId=Number(id);
  if(!Number.isSafeInteger(ticketId)||ticketId<=0) notFound();
  const supabase=await createServerSupabase();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect('/login');
  let operatorRole:string;
  try {operatorRole=(await requireAdmin(user.id)).role;} catch {notFound();}
  const {locale}=await localeContext();
  const t=supportOpsCopy(locale);
  const admin=createAdminSupabase();
  // Do not retrieve confidential text via service role until actor access is proven.
  const {data:ticketScope,error:scopeError}=await admin.from("support_tickets")
    .select("id,category").eq("id",ticketId).maybeSingle();
  if(scopeError||!ticketScope||(ticketScope.category==="privacidad"&&operatorRole!=="owner"))notFound();
  const [{data:ticket},{data:messages},{data:events},{data:notes},{data:staff}]=await Promise.all([
    admin.from('support_tickets').select('id,user_id,subject,description,category,affected_module,evidence_path,status,priority,assigned_to,created_at,updated_at,first_response_at,first_response_due_at,resolved_at,resolution_due_at,closed_at,reopened_count,resolution_summary').eq('id',ticketId).maybeSingle(),
    admin.from('support_ticket_messages').select('id,sender_role,body,created_at').eq('ticket_id',ticketId).order('id',{ascending:false}).limit(200),
    admin.from('support_ticket_events').select('id,event_type,previous_value,new_value,created_at').eq('ticket_id',ticketId).order('id',{ascending:false}).limit(200),
    admin.from('support_ticket_internal_notes').select('id,author_id,body,created_at').eq('ticket_id',ticketId).order('id',{ascending:false}).limit(100),
    admin.from('profiles').select('id,full_name,email').in('role',['owner','admin']).eq('status','active').limit(100)
  ]);
  if(!ticket) notFound();
  // Current plan is displayed distinctly from an immutable plan-at-creation snapshot.
  const {data:customerProfile,error:customerError}=await admin.from('profiles')
    .select('id,full_name,email,plan_name').eq('id',ticket.user_id).maybeSingle();
  const historyEnabled=process.env.CODEZERO_ENVIRONMENT==='sandbox'&&process.env.GARCILOGA_P0_TICKET_HISTORY==='1';
  const history=historyEnabled
    ?await admin.from('support_tickets').select('plan_at_creation').eq('id',ticketId).maybeSingle()
    :null;
 
  const plan=supportTicketPlanHistory({
    historyEnabled,historyError:Boolean(history?.error),
    planAtCreation:history?.data?.plan_at_creation,
    currentPlan:customerError?null:customerProfile?.plan_name
  });
  const outcome=(await searchParams).result;
  const stamp=(value:string|null)=>value?new Date(value).toLocaleString(locale==='es'?'es-MX':locale):'—';
  const label=(value:string)=>t[value as keyof typeof t]??value;
  const action='/api/admin/support/tickets/action';
  const hidden=()=><input type="hidden" name="ticket_id" value={ticket.id} />;
  const staffName=(id:string|null)=>staff?.find(p=>p.id===id)?.full_name||staff?.find(p=>p.id===id)?.email||id||t.unassigned;
  return <LocalizedContent><main className="wrap">
    <div className="nav"><div className="gx-heading"><p className="gx-eyebrow">SANDBOX · #{ticket.id}</p><h1><span translate="no">{ticket.subject}</span></h1>
      <p className="muted">{t.status}: {label(ticket.status)} · {t.priority}: {label(ticket.priority)}
        {' · '}{t.assigned}: <span translate="no">{staffName(ticket.assigned_to)}</span></p></div>
      <Link prefetch={false} className="btn secondary" href="/admin/support">{t.back}</Link>
    </div>
    {outcome==='success'&&<p className="card" role="status">{t.success}</p>}
    {outcome==='invalid'&&<p className="card notice-error" role="alert">{t.invalid}</p>}
    {outcome==='error'&&<p className="card notice-error" role="alert">{t.error}</p>}
    <p className="muted">{t.sandbox} {t.response_sla}</p>
    <section className="card" style={{marginTop:18}}>
      <h2>{t.subject}</h2><p style={{whiteSpace:'pre-wrap'}} translate="no">{ticket.description}</p>
      <p className="muted">{t.customer}: <span translate="no">{customerError?'No disponible':(customerProfile?.full_name||customerProfile?.email||ticket.user_id)}</span> · {t.category}: {ticket.category}</p>
      <p className="muted">ID de cuenta: <code>{ticket.user_id}</code> · Plan actual: <b>{plan.currentLabel}</b> · Fecha del reporte: {stamp(ticket.created_at)}</p>
      {historyEnabled&&<p className="muted"><b>Plan al crear el ticket:</b> {plan.historicalLabel} · <b>Plan vigente:</b> {plan.currentLabel}</p>}
      <p><b>Módulo afectado:</b> {supportModuleLabel(ticket.affected_module)}</p>
      {ticket.evidence_path && <a className="btn secondary" href={"/api/support/tickets/"+ticket.id+"/evidence"} target="_blank" rel="noopener noreferrer">Ver captura adjunta</a>}
      <div className="grid grid2">
        <p>{t.created}: {stamp(ticket.created_at)}</p>
        <p>{t.updated}: {stamp(ticket.updated_at)}</p>
        <p>{t.first_response}: {stamp(ticket.first_response_at)}</p>
        <p>{t.response_due}: {stamp(ticket.first_response_due_at)}</p>
        <p>{t.resolution}: {stamp(ticket.resolved_at)}</p>
        <p>{t.resolution_due}: {stamp(ticket.resolution_due_at)}</p>
        <p>{t.reopened}: {ticket.reopened_count??0}</p>
      </div>
      {ticket.resolution_summary&&<p><b>{t.resolution_summary}:</b> <span translate="no">{ticket.resolution_summary}</span></p>}
    </section>

    <section className="card" style={{marginTop:18}}>
      <h2>{t.assign}</h2>
      {ticket.status!=='closed'&&<form action={action} method="post" style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'end'}}>
        {hidden()}<input type="hidden" name="action" value="assign"/>
        <label>{t.assigned}<select name="assignee_id" defaultValue={ticket.assigned_to??''} style={fieldStyle}>
          <option value="">{t.unassigned}</option>
          {(staff??[]).map(p=><option key={p.id} value={p.id}>{p.full_name||p.email||p.id}</option>)}
        </select></label><button className="btn secondary" type="submit">{t.save}</button>
      </form>}
      {ticket.status!=='closed'&&<form action={action} method="post" style={{display:'flex',flexWrap:'wrap',gap:12,marginTop:16}}>
        {hidden()}<input type="hidden" name="action" value="priority"/>
        <label>{t.priority}<select name="priority" defaultValue={ticket.priority} style={fieldStyle}>
          {ticketPriorities.map(p=><option key={p} value={p}>{t[p]}</option>)}
        </select></label><button className="btn secondary" type="submit">{t.save}</button>
      </form>}
      {!['resolved','closed'].includes(ticket.status)&&<form action={action} method="post" style={{display:'flex',gap:12,flexWrap:'wrap',marginTop:16}}>
        {hidden()}<input type="hidden" name="action" value="transition"/>
        <label>{t.transition}<select name="status" defaultValue={ticket.status} style={fieldStyle}>
          {(['open','in_progress','waiting_user'] as const).map(s=><option key={s} value={s}>{t[s]}</option>)}
        </select></label><button className="btn secondary" type="submit">{t.save}</button>
      </form>}
    </section>

    <section className="card" style={{marginTop:18}}>
      <h2>{t.conversation}</h2>
      <div style={{display:'grid',gap:12}}>
        {(messages??[]).length===0?<p className="muted">{t.no_messages}</p>:
          [...(messages??[])].reverse().map(m=><div key={m.id} style={{borderTop:'1px solid #e5e9f0',paddingTop:12}}>
            <b>{m.sender_role==='admin'?t.agent:t.user}</b>
            <p style={{whiteSpace:'pre-wrap'}} translate="no">{m.body}</p>
            <small className="muted">{stamp(m.created_at)}</small>
          </div>)}
      </div>
      {!['closed','resolved'].includes(ticket.status)&&<form action={action} method="post" style={{display:'grid',gap:10,marginTop:20}}>
        {hidden()}<input type="hidden" name="request_id" value={randomUUID()}/><input type="hidden" name="action" value="reply"/>
        <h3>{t.reply}</h3><label htmlFor="support-reply">{t.body}</label>
        <textarea id="support-reply" name="body" required rows={5} maxLength={8000} style={fieldStyle}/>
        <label>{t.status}<select name="status" defaultValue="waiting_user" style={fieldStyle}>
          <option value="waiting_user">{t.waiting_user}</option><option value="in_progress">{t.in_progress}</option>
        </select></label><button className="btn" type="submit">{t.send}</button>
      </form>}
    </section>

    <section className="card" style={{marginTop:18}}>
      <h2>{t.internal_notes}</h2>
      {(notes??[]).length===0?<p className="muted">{t.no_notes}</p>: [...(notes??[])].reverse().map(n=>
        <div key={n.id} style={{borderTop:'1px solid #e5e9f0',paddingTop:12}}>
          <p style={{whiteSpace:'pre-wrap'}} translate="no">{n.body}</p>
          <small>{stamp(n.created_at)} · <span translate="no">{staffName(n.author_id)}</span></small>
        </div>)}
      <form action={action} method="post" style={{display:'grid',gap:10,marginTop:12}}>
        {hidden()}<input type="hidden" name="request_id" value={randomUUID()}/><input type="hidden" name="action" value="note"/>
        <label htmlFor="support-note">{t.note}</label>
        <textarea id="support-note" name="body" rows={3} maxLength={8000} required style={fieldStyle}/>
        <button className="btn secondary" type="submit">{t.save}</button>
      </form>
    </section>

    <section className="card" style={{marginTop:18}}>
      <h2>{t.resolution_action}</h2>
      {!['closed','resolved'].includes(ticket.status)&&<form action={action} method="post" style={{display:'grid',gap:10}}>
        {hidden()}<input type="hidden" name="action" value="resolve"/>
        <label htmlFor="support-resolution">{t.resolution_summary}</label>
        <textarea id="support-resolution" name="body" rows={3} minLength={8} maxLength={2000} required style={fieldStyle}/>
        <button className="btn" type="submit">{t.resolution_action}</button>
      </form>}
      {ticket.status==='resolved'&&<form action={action} method="post">
        {hidden()}<input type="hidden" name="action" value="close"/>
        <button className="btn secondary" type="submit">{t.close}</button>
      </form>}
      {['resolved','closed'].includes(ticket.status)&&<form action={action} method="post" style={{marginTop:12}}>
        {hidden()}<input type="hidden" name="action" value="reopen"/>
        <button className="btn secondary" type="submit">{t.reopen}</button>
      </form>}
    </section>
    <section className="card" style={{marginTop:18}}>
      <h2>{t.events}</h2>
      {(events??[]).map(e=><p key={e.id} className="muted" style={{borderTop:'1px solid #e5e9f0',paddingTop:10}}>
        {stamp(e.created_at)} · {e.event_type}
        {e.previous_value&&' · '+label(e.previous_value)}
        {e.new_value&&' → '+label(e.new_value)}
      </p>)}
    </section>
  </main></LocalizedContent>;
}
