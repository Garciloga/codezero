import LocalizedContent from "../../components/localization/server";
import Link from "next/link";
import NaraTicketFields from "../../components/nara-ticket-fields";
import { randomUUID } from "node:crypto";
import { SUPPORT_MODULES } from "../../../lib/support-modules.mjs";
import { redirect } from "next/navigation";
import "../../design-system/tokens.css";
import "../../design-system/app-components.css";
import { createServerSupabase } from "../../../lib/supabase-server";

type PageProps = { searchParams: Promise<{ created?: string; q?: string }> };

export default async function TicketsPage({ searchParams }: PageProps) {
  const { created, q = "" } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{data:profile},{data:tickets}]=await Promise.all([
    supabase.from('profiles').select('full_name,plan_name').eq('id',user.id).maybeSingle(),
    supabase
    .from("support_tickets")
    .select("id,subject,category,priority,status,created_at,updated_at")
    .eq("user_id",user.id)
    .order("created_at",{ascending:false})
    .limit(50),
  ]);

  return (
    <LocalizedContent><main className="wrap gx-page gds-app">
      <header className="gx-heading gds-app-heading-row">
        <div>
          <p className="gx-eyebrow">TICKETS</p>
          <h1>Mis casos de soporte</h1>
          <p>Abre un ticket si el Centro de ayuda no resolvió tu problema.</p>
        </div>
        <Link prefetch={false} className="btn secondary" href="/help">Centro de ayuda</Link>
      </header>

      {created === "invalid" && <div className="card notice-error" role="alert"><b>Revisa el asunto y la descripción del caso.</b></div>}
      {created === "image" && <div className="card notice-error" role="alert"><b>La captura no es válida. Usa JPG, PNG o WebP de hasta 2 MB.</b></div>}
      {created === "storage" && <div className="card notice-error" role="alert"><b>No pudimos guardar la captura. Intenta de nuevo.</b></div>}
      {created === "error" && <div className="card notice-error" role="alert"><b>No pudimos crear el ticket. Intenta de nuevo.</b></div>}

      <section className="card" style={{marginTop:18}}>
        <h2>Abrir un ticket</h2>
        <p className="muted">{profile?.full_name||'Usuario'} · {user.email||'Correo no disponible'} · ID: <span style={{overflowWrap:'anywhere'}}>{user.id}</span></p>
        <p className="muted">Plan actual: {profile?.plan_name||'No disponible'}. La fecha y hora se registran en el servidor. El plan histórico se muestra cuando existe un registro al crear el ticket.</p>
        <form className="gds-stack-form" action="/api/support/tickets" method="post" encType="multipart/form-data" style={{display:"grid",gap:12,maxWidth:780}}>
          <input type="hidden" name="request_id" value={randomUUID()} />
          <input type="hidden" name="original_query" value={q} />

          <NaraTicketFields userId={user.id} modules={SUPPORT_MODULES} />
          <label htmlFor="ticket-evidence"><b>Captura de pantalla (opcional)</b></label>
          <input id="ticket-evidence" name="evidence" type="file" accept="image/png,image/jpeg,image/webp" style={{padding:11,borderRadius:10,border:"1px solid #d8dee8"}} />
          <p className="muted" style={{fontSize:13}}>JPG, PNG o WebP hasta 2 MiB. No incluyas contraseñas, datos sensibles ni información confidencial en el texto o la imagen.</p>
          <button className="btn" type="submit">Crear ticket</button>
        </form>
      </section>

      <section className="card" style={{marginTop:18}}>
        <h2>Historial</h2>
        {(tickets ?? []).length === 0 ? <p className="muted">Todavía no tienes tickets.</p> : (
          <div style={{display:"grid",gap:10}}>
            {(tickets ?? []).map((ticket) => (
              <Link prefetch={false} key={ticket.id} href={"/help/tickets/"+ticket.id} style={{borderTop:"1px solid #e5e9f0",paddingTop:12}}>
                <b>#{ticket.id} · <span translate="no">{ticket.subject}</span></b>
                <div className="muted">{ticket.category} · {ticket.priority} · {ticket.status}</div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main></LocalizedContent>
  );
}

