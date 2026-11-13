import { randomUUID } from "node:crypto";
import LocalizedDate from '../../../components/localization/date';
import LocalizedContent from "../../../components/localization/server";
import Link from "next/link";
import { supportModuleLabel } from "../../../../lib/support-modules.mjs";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "../../../../lib/supabase-server";
import {localeContext} from "../../../../lib/localization/server";
import {supportOpsCopy,supportEventLabel} from "../../../../lib/localization/support-ops-copy";
import {supportTicketPlanHistory} from '../../../../lib/p0/support-ticket-history.mjs';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; reply?: string; state?: string }>;
};

export default async function TicketPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { created, reply, state } = await searchParams;
  // Draft-only: no public controls until QA and the isolated SQL are ready.
  const customerStateDraftEnabled = process.env.CODEZERO_ENVIRONMENT === "sandbox" &&
    process.env.GARCILOGA_SUPPORT_CUSTOMER_STATE === "1";
  const operatorHistoryDraftEnabled = process.env.CODEZERO_ENVIRONMENT === "sandbox" &&
    process.env.GARCILOGA_SUPPORT_OPERATOR_DESK === "1";
  const ticketId = Number(id);
  if (!Number.isSafeInteger(ticketId) || ticketId <= 0) notFound();

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: ticket } = await supabase
    .from("support_tickets")
    .select("id,subject,description,category,affected_module,evidence_path,priority,status,created_at,updated_at")
    .eq("id",ticketId)
    .eq("user_id",user.id)
    .maybeSingle();

  if (!ticket) notFound();
  const historyEnabled=process.env.CODEZERO_ENVIRONMENT==='sandbox'&&process.env.GARCILOGA_P0_TICKET_HISTORY==='1';
  // All secondary reads remain behind the authenticated ticket ownership check.
  const [profile,planSnapshot,{data:messages},{locale},{data:history}]=await Promise.all([
    supabase.from('profiles').select('full_name,plan_name').eq('id',user.id).maybeSingle(),
    historyEnabled?supabase.from('support_tickets').select('plan_at_creation').eq('id',ticketId).eq('user_id',user.id).maybeSingle():Promise.resolve(null),
    supabase
    .from("support_ticket_messages")
    .select("id,sender_role,body,created_at")
    .eq("ticket_id",ticketId)
    .order("created_at",{ascending:true}),
    localeContext(),
    operatorHistoryDraftEnabled
    ? supabase.from('support_ticket_events')
        .select('id,event_type,previous_value,new_value,created_at')
        .eq('ticket_id',ticketId).order('id',{ascending:false}).limit(200)
    : Promise.resolve({data:[]}),
  ]);
  const plans=supportTicketPlanHistory({historyEnabled,historyError:!!planSnapshot?.error,currentPlan:profile.data?.plan_name,planAtCreation:planSnapshot?.data?.plan_at_creation});
  const operations=supportOpsCopy(locale);

  return (
    <LocalizedContent><main className="wrap">
      <div className="nav">
        <div className="gx-heading">
          <p className="gx-eyebrow">TICKET #{ticket.id}</p><h1><span translate="no">{ticket.subject}</span></h1>
          <p className="muted">{ticket.category} · prioridad {ticket.priority} · estado {ticket.status}</p>
          <p><b>Módulo afectado:</b> {supportModuleLabel(ticket.affected_module)}</p>
          <p className="muted" style={{overflowWrap:'anywhere'}}>{profile.data?.full_name||'Usuario'} · {user.email||'Correo no disponible'} · ID: {user.id}</p>
          <p className="muted">Creado: <LocalizedDate value={ticket.created_at} includeTime /> · Plan actual: {plans.currentLabel}{plans.historicalLabel&&<> · Plan al crear: {plans.historicalLabel}</>}</p>
          {ticket.evidence_path && <a className="btn secondary" href={"/api/support/tickets/"+ticket.id+"/evidence"} target="_blank" rel="noopener noreferrer">Ver captura adjunta</a>}
        </div>
        <Link prefetch={false} className="btn secondary" href="/help/tickets">Mis tickets</Link>
      </div>

      {created === "1" && <div className="card"><b>Ticket creado correctamente.</b></div>}
      {reply === "1" && <div className="card"><b>Respuesta enviada.</b></div>}
      {reply === "error" && <div role="alert" className="card">No fue posible guardar.</div>}
      {reply === "closed" && <div className="card"><b>Este ticket está cerrado.</b></div>}
      {customerStateDraftEnabled && state === "closed" && ticket.status === "closed" && <div className="card" role="status"><b>Caso cerrado correctamente.</b></div>}
      {customerStateDraftEnabled && state === "reopened" && ticket.status === "open" && <div className="card" role="status"><b>Caso reabierto. Puedes continuar la conversación.</b></div>}
      {customerStateDraftEnabled && state === "stale" && <div className="card notice-error" role="alert">El estado cambió. Actualiza la página antes de intentarlo nuevamente.</div>}
      {customerStateDraftEnabled && state === "error" && <div className="card notice-error" role="alert">No pudimos actualizar el caso. Inténtalo más tarde.</div>}

      {customerStateDraftEnabled && (
      <section className="card" style={{marginTop:18}}>
        <h2>Estado de tu caso</h2>
        <p className="muted">Puedes cerrar tu caso cuando esté resuelto y reabrirlo si necesitas ayuda adicional.</p>
        {ticket.status !== "closed" && (
          <form action={"/api/support/tickets/" + ticket.id + "/state"} method="post">
            <input type="hidden" name="action" value="close" />
            <button className="btn secondary" type="submit">Cerrar caso</button>
          </form>
        )}
        {(ticket.status === "closed" || ticket.status === "resolved") && (
          <form action={"/api/support/tickets/" + ticket.id + "/state"} method="post">
            <input type="hidden" name="action" value="reopen" />
            <button className="btn secondary" type="submit">Reabrir caso</button>
          </form>
        )}
      </section>
      )}
      <section className="card" style={{marginTop:18}}>
        <h2>Conversación</h2>
        <div style={{display:"grid",gap:12}}>
          {(messages ?? []).map((message) => (
            <div key={message.id} className="support-message" style={{padding:14,borderRadius:12}}>
              <b>{message.sender_role === "admin" ? "Garciloga Support" : "Tú"}</b>
              <p style={{whiteSpace:"pre-wrap",lineHeight:1.6}}><span translate="no">{message.body}</span></p>
              <div className="muted" style={{fontSize:12}}><LocalizedDate value={message.created_at} includeTime /></div>
            </div>
          ))}
        </div>
      </section>

      {operatorHistoryDraftEnabled&&<section className="card" style={{marginTop:18}}>
        <h2>{operations.events}</h2>
        {(history??[]).map(event=><p key={event.id} className="muted" style={{borderTop:"1px solid #e5e9f0",paddingTop:12}}>
          {supportEventLabel(locale,event.event_type)} · <LocalizedDate value={event.created_at} includeTime />
          {event.previous_value&&" · "+event.previous_value}
          {event.new_value&&" → "+event.new_value}
        </p>)}
      </section>}

      {ticket.status !== "closed" && (
        <section className="card" aria-labelledby="support-reply-title" style={{marginTop:18,scrollMarginTop:96}}>
          <h2 id="support-reply-title">Responder</h2>
          {ticket.status === "waiting_user" && <p role="status" className="muted">Este caso espera tu respuesta. Puedes revisar los mensajes y continuar aquí.</p>}
          <form action={"/api/support/tickets/"+ticket.id+"/reply"} method="post" style={{display:"grid",gap:10}}>
            <input type="hidden" name="request_id" value={randomUUID()} />
            <label htmlFor="reply-body"><b>Mensaje</b></label>
            <textarea id="reply-body" name="body" rows={6} maxLength={8000} required style={{padding:11,borderRadius:10,border:"1px solid #d8dee8"}} />
            <button className="btn" type="submit">Enviar respuesta</button>
          </form>
        </section>
      )}
    </main></LocalizedContent>
  );
}
