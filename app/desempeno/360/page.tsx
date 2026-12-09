import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { performanceText } from "../../../lib/perf/i18n";
import { perfContext } from "../../../lib/perf/context";
import { REVIEW_MODES, STATE_LABEL, type ReviewMode } from "../../../lib/perf/modes";
import { CycleBuilder } from "./cycle-builder";
import { CreditsPanel } from "./credits-panel";
import s from "../desempeno.module.css";

export default async function Center360({ searchParams }: { searchParams: Promise<{ empresa?: string; estado?: string }> }) {
  const { locale } = await localeContext();
  const t = (v: string) => performanceText(locale, v);
  const { empresa, estado } = await searchParams;
  const ctx = await perfContext(empresa);
  if (!ctx) redirect("/login");
  if (!ctx.isAdmin) notFound();
  const org = ctx.current.organization_id;
  const showArchived = estado === "archivados";
  let q = ctx.supabase.from("perf_review_cycles")
    .select("id,name,review_mode,state,starts_on,ends_on,frozen_at").eq("organization_id", org)
    .order("starts_on", { ascending: false }).limit(100);
  q = showArchived ? q.eq("state", "archived") : q.neq("state", "archived");
  const [{ data: cycles, error }, { data: credits }, { data: participants }] = await Promise.all([
    q,
    ctx.supabase.rpc("perf_360_credit_summary", { p_org: org }),
    ctx.supabase.from("perf_cycle_participants").select("cycle_id,status").eq("organization_id", org),
  ]);
  const summary = (credits ?? {}) as { reviewModes?: string[]; plan?: string | null };
  const allowed = summary.plan ? (summary.reviewModes ?? []).filter((m): m is ReviewMode => (REVIEW_MODES as readonly string[]).includes(m)) : null;
  const count = (id: string) => (participants ?? []).filter(p => p.cycle_id === id && p.status === "active").length;

  return <main className={s.page}>
    <header className={s.hero}>
      <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
      <h1>{t("Centro de ciclos de evaluación")}</h1>
      <p className={s.lead}>{t("Crea ciclos 90°, 180° o 360°, selecciona participantes, asigna evaluadores y da seguimiento hasta el cierre y los resultados consolidados.")}</p>
      <nav className={s.rowActions} aria-label={t("Navegación de Desempeño")}>
        <Link className={s.link} href="/desempeno">{t("← Mis evaluaciones")}</Link>
        <Link className={s.link} href={`/desempeno/analitica?empresa=${org}`}>{t("Analítica histórica")}</Link>
      </nav>
    </header>
    {ctx.orgs.filter(o => o.role === "owner" || o.role === "admin").length > 1 && <nav className={s.rowActions} aria-label={t("Seleccionar empresa")}>
      {ctx.orgs.filter(o => o.role === "owner" || o.role === "admin").map(o =>
        <Link key={o.organization_id} className={s.link} href={`/desempeno/360?empresa=${o.organization_id}`}>{o.name}</Link>)}
    </nav>}

    <CreditsPanel organizationId={org} summary={credits as Record<string, unknown> | null} />

    <section className={s.panel}>
      <h2>{t("Ciclos")}</h2>
      <nav className={s.rowActions}>
        <Link className={s.link} href={`/desempeno/360?empresa=${org}`} aria-current={!showArchived ? "page" : undefined}>{t("Activos")}</Link>
        <Link className={s.link} href={`/desempeno/360?empresa=${org}&estado=archivados`} aria-current={showArchived ? "page" : undefined}>{t("Archivados")}</Link>
      </nav>
      {error ? <p role="alert" className={s.bad}>{t("No se pudieron cargar los ciclos.")}</p> :
        !cycles?.length ? <p className={s.empty}>{t("Aún no hay ciclos en esta vista.")}</p> :
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Ciclo")}</th><th>{t("Modalidad")}</th><th>{t("Estado")}</th><th>{t("Período")}</th><th>{t("Participantes")}</th></tr></thead>
          <tbody>{cycles.map(c => <tr key={c.id}>
            <td><Link className={s.link} href={`/desempeno/360/${c.id}`}>{c.name}</Link></td>
            <td>{c.review_mode === "custom" ? t("Histórico") : `${c.review_mode}°`}</td>
            <td><span className={c.state === "open" ? s.badgeGood : c.state === "draft" ? s.badgeWarn : s.badge}>{t(STATE_LABEL[c.state] ?? c.state)}</span></td>
            <td>{c.starts_on} → {c.ends_on}</td>
            <td>{count(c.id)}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>

    <section className={s.panel}>
      <h2>{t("Nuevo ciclo")}</h2>
      <p className={s.muted}>{t("El ciclo se crea como borrador. Los participantes y evaluadores se congelan al publicarlo.")}</p>
      <CycleBuilder organizationId={org} allowedModes={allowed} />
    </section>
  </main>;
}
