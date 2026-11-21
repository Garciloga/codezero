import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { externalFeedbackEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import { GuestInviteForm } from "./invite-form";
import { RevokeInvitationButton } from "./revoke-button";
import { Claim360Cycle } from "./claim-360";
import s from "../desempeno.module.css";

type Summary = { visible: boolean; minimum?: number; reason?: string; responseCount?: number;
  averages?: Record<"communication" | "collaboration" | "delivery" | "professionalism", number> };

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
    .select("id,name,state,starts_on,ends_on,review_mode").eq("organization_id", organizationId)
    .order("ends_on", { ascending: false }).limit(20);
  const cycle = cycles?.find(c => c.id === ciclo) ?? cycles?.find(c => c.state === "open") ?? cycles?.[0];

  const { data: members } = await supabase.from("organization_memberships")
    .select("user_id,display_name").eq("organization_id", organizationId).eq("active", true).order("display_name");
  const name = (id: string) => members?.find(m => m.user_id === id)?.display_name ?? t("Persona del equipo");
  // External reviewers only inside a 360 group cycle and only for people in its group (DB-enforced).
  const { data: roster } = cycle?.review_mode === "360"
    ? await supabase.from("perf_360_cycle_roster").select("subject_id").eq("cycle_id", cycle.id)
    : { data: [] as { subject_id: string }[] };
  const rosterIds = new Set((roster ?? []).map(r => r.subject_id));

  const { data: invitations } = cycle ? await supabase.from("perf_external_invitations")
    .select("id,subject_id,guest_email,guest_type,status,expires_at,created_at")
    .eq("cycle_id", cycle.id).order("created_at", { ascending: false }) : { data: [] };
  const subjects = [...new Set((invitations ?? []).map(i => i.subject_id))];
  const summaries = new Map<string, Summary>();
  if (cycle) for (const subject of subjects) {
    const { data } = await supabase.rpc("perf_external_summary", { p_cycle: cycle.id, p_subject: subject });
    if (data) summaries.set(subject, data as Summary);
  }
  const { data: claim } = cycle ? await supabase.from("perf_360_included_cycle_claims").select("id").eq("cycle_id", cycle.id).maybeSingle() : { data: null };
  const claimed = Boolean(claim);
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
          {cycle.review_mode === "360" && (
            <section className={s.panel}>
              <h2>{t("Ciclo 360° de grupo")}</h2>
              <p className={s.muted}>{t("Un ciclo 360° se contrata por grupo completo, mínimo 12 personas. Si tu plan incluye ciclos, aquí se registra sin cobro adicional.")}</p>
              <Claim360Cycle cycleId={cycle.id} claimed={claimed} />
            </section>
          )}
          <section className={s.panel}>
            <h2>{t("Invitar a una persona externa")}</h2>
            <p className={s.muted}>{cycle.name} · {cycle.state === "open" ? t("abierto") : t("cerrado")}</p>
            {cycle.state === "open" && cycle.review_mode === "360" && rosterIds.size > 0 ? (
              <GuestInviteForm cycleId={cycle.id} members={(members ?? []).filter(m => rosterIds.has(m.user_id)).map(m => ({ id: m.user_id, label: m.display_name ?? t("Persona del equipo") }))} />
            ) : cycle.state === "open" ? (
              <p className={s.muted}>{t("Las invitaciones externas solo están disponibles en ciclos 360° de equipo abiertos y para las personas de su grupo.")}</p>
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
                      <p className={s.muted}>{typeLabel[i.guest_type] ?? i.guest_type} · {t("evalúa a")} {name(i.subject_id)} · {t("vence")} {fmt(i.expires_at)}</p>
                    </div>
                    <div className={s.rowActions}>
                      <span className={s.badge}>{statusLabel(i.status, i.expires_at)}</span>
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
                      {sum?.visible && sum.averages ? (
                        <p className={s.num}>
                          {t("Comunicación")} {sum.averages.communication} · {t("Colaboración")} {sum.averages.collaboration} · {t("Entrega")} {sum.averages.delivery} · {t("Profesionalismo")} {sum.averages.professionalism} · {sum.responseCount} {t("respuestas")}
                        </p>
                      ) : (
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
    </main>
  );
}
