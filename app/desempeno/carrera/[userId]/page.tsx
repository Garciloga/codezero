import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../../../lib/localization/server";
import { performanceText } from "../../../../lib/perf/i18n";
import { perfContext } from "../../../../lib/perf/context";
import { label } from "../../../../lib/perf/competencies";
import { ProposeCareer, ReviewCareer } from "../../_components/CareerReview";
import { ROLE_WORKFLOWS } from "../../../../lib/career-role-workflows";
import s from "../../desempeno.module.css";

type Factor = { competency: string; weight: string; required: number; current: number | null; previous: number | null; gap: number | null; contribution: number; weightUnits: number };
type Step = { question?: string; answer?: boolean; value?: number | null; result?: string };
type Readiness = { available: boolean; reason?: string; cycleName?: string; readiness?: number; band?: string; criticalGaps?: number; missingEvidence?: number; trend?: number | null; factors?: Factor[]; path?: Step[]; disclaimer?: string };
type RecRow = { id: string; target_position_key: string; readiness: number; band: string; status: string; created_at: string; reviewed_at: string | null; review_note: string | null; plan_id: string | null };
const BAND: Record<string, string> = { ready: "Preparado", ready_soon: "Preparado a corto plazo", developing: "En desarrollo", not_ready: "Aún no preparado" };
const STATUS: Record<string, string> = { proposed: "Pendiente de revisión", accepted: "Aceptada", rejected: "Rechazada", superseded: "Reemplazada" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POS = /^[a-z0-9_-]{2,90}$/;
const pos = (k: string) => (ROLE_WORKFLOWS as Record<string, { title?: string }>)[k]?.title ?? k.replace(/[_-]+/g, " ");

/** Prisma · preparación de carrera explicable. Solo apoyo: la decisión la registra una persona (líder o RR. HH.). */
export default async function Career({ params, searchParams }: { params: Promise<{ userId: string }>; searchParams: Promise<{ empresa?: string; objetivo?: string }> }) {
  const { locale } = await localeContext();
  const t = (v: string) => performanceText(locale, v);
  const { userId } = await params;
  const q = await searchParams;
  if (!UUID.test(userId)) notFound();
  const ctx = await perfContext(q.empresa);
  if (!ctx) redirect("/login");
  const org = ctx.current.organization_id;
  const self = userId === ctx.user.id;
  const { data: canManage } = await ctx.supabase.rpc("perf_can_manage", { p_org: org, p_subject: userId });
  if (!self && canManage !== true) notFound();
  const [{ data: profiles }, { data: member }, { data: recs }] = await Promise.all([
    ctx.supabase.from("learning_job_profiles").select("position_key").order("position_key"),
    ctx.supabase.from("organization_memberships").select("display_name").eq("organization_id", org).eq("user_id", userId).maybeSingle(),
    ctx.supabase.from("perf_career_recommendations").select("id,target_position_key,readiness,band,status,created_at,reviewed_at,review_note,plan_id")
      .eq("organization_id", org).eq("subject_id", userId).order("created_at", { ascending: false }).limit(30),
  ]);
  const positions = [...new Set((profiles ?? []).map(p => p.position_key as string))];
  const target = q.objetivo && POS.test(q.objetivo) && positions.includes(q.objetivo) ? q.objetivo : null;
  let r: Readiness | null = null;
  if (target) {
    const { data, error } = await ctx.supabase.rpc("perf_career_readiness", { p_org: org, p_subject: userId, p_target: target });
    r = error ? { available: false, reason: error.message.replace(/^perf:\s*/, "") } : data as Readiness;
  }
  const rows = (recs ?? []) as RecRow[];

  return <main className={s.page}>
    <header className={s.hero}>
      <p className={s.eyebrow}>{t("Prisma · Preparación de carrera")}</p>
      <h1>{self ? t("Mi preparación para otro puesto") : `${t("Preparación de carrera")} · ${member?.display_name ?? t("Colaborador")}`}</h1>
      <p className={s.lead}>{t("Compara el último ciclo cerrado con el perfil de competencias del puesto objetivo y explica cada factor. Es un apoyo: ninguna promoción ni cambio de puesto ocurre sin la revisión de una persona.")}</p>
      <nav className={s.rowActions}>
        <Link className={s.link} href={`/desempeno/historial/${userId}`}>{t("Historial")}</Link>
        <Link className={s.link} href={`/desempeno/planes/${userId}`}>{t("Objetivos y planes")}</Link>
      </nav>
    </header>

    <form className={s.panel} method="get">
      <input type="hidden" name="empresa" value={org} />
      <div className={s.rowActions}>
        <label>{t("Puesto objetivo")} <select name="objetivo" defaultValue={target ?? ""} required>
          <option value="" disabled>{t("Selecciona un puesto")}</option>
          {positions.map(p => <option key={p} value={p}>{pos(p)}</option>)}
        </select></label>
        <button className={s.link} type="submit">{t("Analizar")}</button>
      </div>
      {!positions.length && <p className={s.muted}>{t("No hay perfiles de puesto con competencias configurados.")}</p>}
    </form>

    {r && (!r.available ? <section className={s.panel}><p role="status" className={s.empty}>{t(r.reason ?? "Sin evidencia suficiente.")}</p></section> : <>
      <section className={s.kpis} aria-label={t("Resultado")}>
        <div className={s.kpi}><strong>{r.readiness}%</strong><span>{t("Cobertura ponderada del perfil")}</span></div>
        <div className={s.kpi}><strong>{t(BAND[r.band!] ?? r.band!)}</strong><span>{t("Banda")}</span></div>
        <div className={s.kpi}><strong className={r.criticalGaps ? s.warn : undefined}>{r.criticalGaps}</strong><span>{t("Brechas críticas")}</span></div>
        <div className={s.kpi}><strong>{r.missingEvidence}</strong><span>{t("Competencias sin evidencia")}</span></div>
        <div className={s.kpi}><strong>{r.trend == null ? "—" : `${r.trend >= 0 ? "+" : ""}${r.trend}`}</strong><span>{t("Tendencia vs. ciclo anterior")}</span></div>
      </section>
      <section className={s.panel}>
        <h2>{t("Por qué este resultado")}</h2>
        <ol className={s.list}>{r.path!.map((p, i) => p.result
          ? <li key={i}><strong>{t("Resultado")}: {t(BAND[p.result] ?? p.result)}</strong></li>
          : <li key={i}>{t(p.question!)}: <strong>{p.answer === undefined ? (p.value ?? "—") : `${p.answer ? t("Sí") : t("No")} (${p.value})`}</strong></li>)}</ol>
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Competencia")}</th><th>{t("Peso")}</th><th>{t("Requerido")}</th><th>{t("Actual")}</th><th>{t("Anterior")}</th><th>{t("Brecha")}</th><th>{t("Aporte")}</th></tr></thead>
          <tbody>{r.factors!.map(f => <tr key={f.competency}>
            <th scope="row">{label(f.competency)}</th><td>{t(f.weight === "high" ? "Alto" : f.weight === "low" ? "Bajo" : "Medio")}</td>
            <td>{f.required}</td><td>{f.current ?? t("Sin evidencia")}</td><td>{f.previous ?? "—"}</td>
            <td className={f.gap != null && f.gap > 0 ? s.bad : s.ok}>{f.gap == null ? "—" : f.gap > 0 ? f.gap : t("Cumple")}</td><td>{f.contribution} / {f.weightUnits}</td></tr>)}</tbody>
        </table></div>
        <p className={s.muted}>{t("Ciclo analizado")}: {r.cycleName}. {t(r.disclaimer ?? "")}</p>
        {canManage === true && <ProposeCareer orgId={org} subjectId={userId} target={target!} />}
      </section>
    </>)}

    <section className={s.panel}>
      <h2>{t("Recomendaciones y revisiones")}</h2>
      {!rows.length ? <p className={s.empty}>{t("Aún no hay recomendaciones registradas.")}</p> : <ul className={s.list}>{rows.map(x => <li key={x.id}>
        <strong>{pos(x.target_position_key)}</strong> · {Number(x.readiness)}% · {t(BAND[x.band] ?? x.band)} · <span className={x.status === "proposed" ? s.badgeWarn : s.badge}>{t(STATUS[x.status] ?? x.status)}</span>
        <span className={s.muted}> · {new Date(x.created_at).toLocaleDateString(locale)}</span>
        {x.review_note && <p>{t("Justificación")}: {x.review_note}</p>}
        {x.plan_id && <Link className={s.link} href={`/desempeno/planes/${userId}`}>{t("Ver plan de carrera")}</Link>}
        {x.status === "proposed" && canManage === true && !self && <ReviewCareer subjectId={userId} recId={x.id} targetLabel={pos(x.target_position_key)} />}
      </li>)}</ul>}
    </section>
  </main>;
}
