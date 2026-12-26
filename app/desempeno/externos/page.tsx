import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { externalFeedbackEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import { GuestInviteForm } from "./invite-form";
import { RevokeInvitationButton } from "./revoke-button";
import { AdhocExternalForm, GuestFormEditor, RenewInvitationButton } from "./guest-tools";
import s from "../desempeno.module.css";

type Summary = { visible: boolean; minimum?: number; reason?: string; responseCount?: number; overall?: number;
  averages?: Record<string, number>; comments?: string[] };

export default async function ExternalFeedbackPage({ searchParams }: { searchParams: Promise<{ ciclo?: string; empresa?: string }> }) {
  if (!externalFeedbackEnabled()) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => peopleText(locale, v);
  const { ciclo, empresa } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Only owner/admin with the performance contract manage guest feedback; the RPCs re-check.
  const { data: memberships } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id).eq("active", true).in("role", ["owner", "admin"]);
  const access = await Promise.all((memberships ?? []).map(m =>
    supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "performance_reviews" })));
  const adminOrgs = (memberships ?? []).filter((_, i) => access[i]?.data === true);
  if (!adminOrgs.length) notFound();
  const { data: organizations } = await supabase.from("organizations").select("id,name").in("id", adminOrgs.map(m => m.organization_id));
  const orgLabel = (id: string) => organizations?.find(o => o.id === id)?.name ?? t("Empresa");
  const organizationId = adminOrgs.find(m => m.organization_id === empresa)?.organization_id ?? adminOrgs[0].organization_id;

  const { data: cycles } = await supabase.from("perf_review_cycles")
    .select("id,name,state,starts_on,ends_on,review_mode,external_enabled").eq("organization_id", organizationId)
    .or("review_mode.eq.adhoc,review_mode.eq.custom,and(review_mode.eq.360,external_enabled.eq.true)")
    .order("ends_on", { ascending: false }).limit(20);
  const cycle = cycles?.find(c => c.id === ciclo) ?? cycles?.find(c => c.state === "open") ?? cycles?.[0];

  const { data: members } = await supabase.from("organization_memberships")
    .select("user_id,display_name").eq("organization_id", organizationId).eq("active", true).order("display_name");
  const name = (id: string) => members?.find(m => m.user_id === id)?.display_name ?? t("Persona del equipo");

  const { data: invitations } = cycle ? await supabase.from("perf_external_invitations")
    .select("id,subject_id,guest_email,guest_type,status,expires_at,created_at,renewals,last_reminded_at,form_id")
    .eq("cycle_id", cycle.id).order("created_at", { ascending: false }) : { data: [] };
  const subjects = [...new Set((invitations ?? []).map(i => i.subject_id))];
  const summaries = new Map<string, Summary>();
  if (cycle) for (const subject of subjects) {
    const { data } = await supabase.rpc("perf_external_summary", { p_cycle: cycle.id, p_subject: subject });
    if (data) summaries.set(subject, data as Summary);
  }
  const { data: forms } = await supabase.from("perf_external_forms").select("id,name,questions").eq("organization_id", organizationId).eq("active", true).order("created_at");
  const questionLabel = new Map<string, string>([["communication", t("Comunicación")], ["collaboration", t("Colaboración")], ["delivery", t("Entrega")], ["professionalism", t("Profesionalismo")]]);
  for (const f of forms ?? []) for (const q of (f.questions as { key: string; label: string }[])) questionLabel.set(q.key, q.label);
  const { data: participants } = cycle && cycle.review_mode !== "custom"
    ? await supabase.from("perf_cycle_participants").select("subject_id").eq("cycle_id", cycle.id).eq("status", "active") : { data: null };
  const inviteMembers = (members ?? []).filter(m => !participants || participants.some(p => p.subject_id === m.user_id));
  const now = new Date();
  const counts = { pending: 0, submitted: 0, expired: 0, revoked: 0 };
  for (const i of invitations ?? []) {
    if (i.status === "pending" && new Date(i.expires_at) <= now) counts.expired++;
    else counts[i.status as keyof typeof counts]++;
  }
  const fmt = (d: string) => new Date(d).toLocaleDateString(locale === "en" ? "en-US" : locale === "pt" ? "pt-BR" : locale === "fr" ? "fr-FR" : "es-MX", { day: "numeric", month: "short" });
  const statusLabel = (status: string, expires: string) =>
    status === "pending" && new Date(expires) <= new Date() ? t("Vencida") :
    status === "pending" ? t("Pendiente") : status === "submitted" ? t("Respondida") : t("Revocada");
  const typeLabel: Record<string, string> = { client: t("Cliente"), vendor: t("Proveedor"), consultant: t("Consultor"), partner: t("Socio"), other: t("Otro") };

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
        <header className="gx-heading"><h1>{t("Retroalimentación externa")}</h1></header>
        <p className={s.lead}>{t("Invita a clientes, proveedores o consultores a evaluar a una persona del equipo. No ocupan licencia ni ven datos de la empresa.")}</p>
        <p><Link className={s.link} href="/desempeno">{t("← Volver a Evaluación de desempeño")}</Link></p>
      </header>

      {adminOrgs.length > 1 && (
        <nav className={s.rowActions} aria-label={t("Seleccionar empresa")}>
          {adminOrgs.map(m => <Link key={m.organization_id} className={s.link}
            href={"/desempeno/externos?empresa=" + encodeURIComponent(m.organization_id)}>{orgLabel(m.organization_id)}</Link>)}
        </nav>
      )}
      {(cycles?.length ?? 0) > 1 && (
        <nav className={s.rowActions} aria-label={t("Elegir ciclo de evaluación")}>
          {cycles!.map(c => <Link key={c.id} className={s.link}
            href={"/desempeno/externos?empresa=" + encodeURIComponent(organizationId) + "&ciclo=" + encodeURIComponent(c.id)}>{c.name}</Link>)}
        </nav>
      )}

      {!cycle ? (
        <section className={s.panel}><p className={s.empty}>{t("Primero abre un ciclo de evaluación en Evaluación de desempeño.")}</p></section>
      ) : (
        <>
          <section className={s.kpis} aria-label={t("Seguimiento")}>
            <div className={s.kpi}><strong>{counts.pending}</strong><span>{t("Pendientes")}</span></div>
            <div className={s.kpi}><strong>{counts.submitted}</strong><span>{t("Respondidas")}</span></div>
            <div className={s.kpi}><strong>{counts.expired}</strong><span>{t("Vencidas")}</span></div>
            <div className={s.kpi}><strong>{counts.revoked}</strong><span>{t("Revocadas")}</span></div>
          </section>
          <section className={s.panel}>
            <h2>{t("Invitar a una persona externa")}</h2>
            <p className={s.muted}>{cycle.name} · {cycle.state === "open" ? t("abierto") : t("cerrado")}</p>
            {cycle.state === "open" ? (
              <GuestInviteForm cycleId={cycle.id} forms={(forms ?? []).map(f => ({ id: f.id, label: f.name }))} members={inviteMembers.map(m => ({ id: m.user_id, label: m.display_name ?? t("Persona del equipo") }))} />
            ) : (
              <p className={s.muted}>{t("El ciclo está cerrado: ya no se pueden enviar invitaciones.")}</p>
            )}
          </section>

          <section className={s.panel}>
            <h2>{t("Invitaciones")}</h2>
            {!(invitations?.length) ? <p className={s.empty}>{t("Aún no hay invitaciones en este ciclo.")}</p> : (
              <ul className={s.list}>
                {invitations!.map(i => (
                  <li key={i.id}>
                    <div>
                      <p className={s.name}>{i.guest_email}</p>
                      <p className={s.muted}>{typeLabel[i.guest_type] ?? i.guest_type} · {t("evalúa a")} {name(i.subject_id)} · {t("vence")} {fmt(i.expires_at)}{i.renewals ? ` · ${i.renewals} ${t("renovaciones")}` : ""}{i.last_reminded_at ? ` · ${t("último recordatorio")} ${fmt(i.last_reminded_at)}` : ""}</p>
                    </div>
                    <div className={s.rowActions}>
                      <span className={s.badge}>{statusLabel(i.status, i.expires_at)}</span>
                      {i.status === "pending" && cycle.state === "open" && <RenewInvitationButton invitationId={i.id} />}
                      {i.status === "pending" && new Date(i.expires_at) > new Date() && <RevokeInvitationButton invitationId={i.id} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={s.panel}>
            <h2>{t("Resultados agregados")}</h2>
            <p className={s.muted}>{t("Las respuestas son confidenciales. Solo se muestran promedios cuando el ciclo está cerrado y hay al menos 3 respuestas por persona.")}</p>
            {!subjects.length ? <p className={s.empty}>{t("Sin resultados todavía.")}</p> : (
              <ul className={s.list}>
                {subjects.map(subject => {
                  const sum = summaries.get(subject);
                  return (
                    <li key={subject}>
                      <p className={s.name}>{name(subject)}</p>
                      {sum?.visible && sum.averages ? (<div>
                        <p className={s.num}>
                          {Object.entries(sum.averages).map(([k, v]) => `${questionLabel.get(k) ?? k} ${v}`).join(" · ")} · {sum.responseCount} {t("respuestas")}
                        </p>
                        {!!sum.comments?.length && <details><summary className={s.muted}>{t("Comentarios anónimos")} ({sum.comments.length})</summary>
                          <ul>{sum.comments.map((c, n) => <li key={n} className={s.muted}>{c}</li>)}</ul></details>}
                      </div>) : (
                        <p className={s.muted}>{sum?.reason === "cycle_open" ? t("Disponible al cerrar el ciclo.") : t("Se necesitan al menos 3 respuestas.")}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
      <section className={s.panel}>
        <h2>{t("Evaluación externa esporádica")}</h2>
        <p className={s.muted}>{t("Para pedir retroalimentación fuera de un ciclo (por ejemplo, al cerrar un proyecto). Solo owner o admin puede autorizarla.")}</p>
        <AdhocExternalForm organizationId={organizationId} members={(members ?? []).map(m => ({ id: m.user_id, label: m.display_name ?? t("Persona del equipo") }))} />
      </section>
      <section className={s.panel}>
        <h2>{t("Formularios externos")}</h2>
        <p className={s.muted}>{t("Crea formularios de 3 a 8 preguntas con escala del 1 al 5. Las personas externas solo ven las preguntas y el nombre de quien evalúan.")}</p>
        {!!forms?.length && <ul className={s.list}>{forms.map(f => <li key={f.id}><span className={s.name}>{f.name}</span><span className={s.muted}>{(f.questions as unknown[]).length} {t("preguntas")}</span></li>)}</ul>}
        <GuestFormEditor organizationId={organizationId} />
      </section>
    </main>
  );
}
