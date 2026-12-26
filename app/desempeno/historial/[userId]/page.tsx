import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../../../lib/localization/server";
import { performanceText } from "../../../../lib/perf/i18n";
import { perfContext } from "../../../../lib/perf/context";
import { label } from "../../../../lib/perf/competencies";
import { PrintButton } from "../../_components/PrintButton";
import pr from "../../print.module.css";
import s from "../../desempeno.module.css";
import { BarChart } from "../../../components/emerald/charts";

type H = { cycle_id: string; cycle_name: string; review_mode: string; starts_on: string; competency_key: string; current_level: number | string | null; required_level: number | string | null; gap: number | string | null };
type Overall = { internal: number | null; external: number | null; externalWeight: number; overall: number | null; released: boolean };
type Impact = { link_id: string; competency_key: string; activity_title: string; assigned_at: string; completed: boolean; baseline_level: number | null; after_level: number | null; after_cycle: string | null; delta: number | null };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Historial individual: evolución por competencia, resultado global (interno + externo) y efecto de la formación. La persona, su líder o RR. HH. */
export default async function History({ params, searchParams }: { params: Promise<{ userId: string }>; searchParams: Promise<{ empresa?: string }> }) {
  const { locale } = await localeContext();
  const t = (v: string) => performanceText(locale, v);
  const { userId } = await params;
  if (!UUID.test(userId)) notFound();
  const ctx = await perfContext((await searchParams).empresa);
  if (!ctx) redirect("/login");
  const org = ctx.current.organization_id;
  const { data, error } = await ctx.supabase.rpc("perf_subject_history", { p_org: org, p_subject: userId });
  if (error) notFound();
  const rows = (data ?? []) as H[];
  const { data: member } = await ctx.supabase.from("organization_memberships").select("display_name").eq("organization_id", org).eq("user_id", userId).maybeSingle();
  const cycles = [...new Map(rows.map(r => [r.cycle_id, r])).values()];
  const comps = [...new Set(rows.map(r => r.competency_key))];
  const overall = await Promise.all(cycles.map(c => ctx.supabase.rpc("perf_subject_overall", { p_cycle: c.cycle_id, p_subject: userId })
    .then(r => (r.error ? null : r.data) as Overall | null)));
  const { data: impactData } = await ctx.supabase.rpc("perf_learning_impact", { p_org: org, p_subject: userId });
  const impact = (impactData ?? []) as Impact[];
  const self = userId === ctx.user.id;
  const n = (v: unknown) => v == null ? "—" : Number(v).toFixed(2);

  return <main className={`${s.page} ${pr.sheet}`}>
    <header className={s.hero}>
      <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
      <h1>{self ? t("Mi historial de desempeño") : `${t("Historial de desempeño")} · ${member?.display_name ?? t("Colaborador")}`}</h1>
      <p className={s.lead}>{t("Resultados de ciclos anteriores por competencia. Las respuestas de pares, reportes directos y externos solo se muestran agregadas, con un mínimo de 3, y al cerrar el ciclo.")}</p>
      <nav className={`${s.rowActions} ${pr.noPrint}`}>
        <Link className={s.link} href="/desempeno">{t("← Mis evaluaciones")}</Link>
        <Link className={s.link} href={`/desempeno/planes/${userId}`}>{t("Objetivos y planes")}</Link>
        <PrintButton label={t("Exportar PDF")} />
      </nav>
    </header>

    {!cycles.length ? <section className={s.panel}><p className={s.empty}>{t("Todavía no hay evaluaciones enviadas en ciclos publicados.")}</p></section> : <>
      <section className={s.panel}>
        <h2>{t("Resultado global por ciclo")}</h2>
        {overall.some(o => o?.released && o.overall != null) && <BarChart label={t("Resultado global por ciclo")}
          points={cycles.map((c, i) => { const o = overall[i]; return { label: c.cycle_name, value: o?.released && o.overall != null ? Math.round(Number(o.overall) * 100) / 100 : null }; })}/>}
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Ciclo")}</th><th>{t("Modalidad")}</th><th>{t("Interno")}</th><th>{t("Externo")}</th><th>{t("Peso externo")}</th><th>{t("Global")}</th></tr></thead>
          <tbody>{cycles.map((c, i) => { const o = overall[i]; return <tr key={c.cycle_id}>
            <td>{c.cycle_name}</td><td>{c.review_mode === "custom" ? t("Personalizado") : `${c.review_mode}°`}</td>
            {!o ? <td colSpan={4}>—</td> : !o.released ? <td colSpan={4}>{t("Se publica al cerrar el ciclo")}</td> : <>
              <td>{n(o.internal)}</td><td>{o.external == null ? t("Sin mínimo de respuestas") : n(o.external)}</td><td>{o.externalWeight}%</td><td><strong>{n(o.overall)}</strong></td></>}
          </tr>; })}</tbody>
        </table></div>
      </section>

      <section className={s.panel}>
        <h2>{t("Evolución por competencia")}</h2>
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Competencia")}</th>{cycles.map(c => <th key={c.cycle_id}>{c.cycle_name}</th>)}<th>{t("Requerido (último)")}</th><th>{t("Cambio")}</th></tr></thead>
          <tbody>{comps.map(k => {
            const pts = cycles.map(c => rows.find(r => r.cycle_id === c.cycle_id && r.competency_key === k));
            const vals = pts.map(p => p?.current_level == null ? null : Number(p.current_level)).filter((v): v is number => v != null);
            const delta = vals.length > 1 ? vals.at(-1)! - vals[0] : null;
            const last = [...pts].reverse().find(p => p?.required_level != null);
            return <tr key={k}><th scope="row">{label(k)}</th>
              {pts.map((p, i) => <td key={i}>{n(p?.current_level)}</td>)}
              <td>{n(last?.required_level)}</td>
              <td className={delta == null ? undefined : delta >= 0 ? s.ok : s.bad}>{delta == null ? "—" : `${delta >= 0 ? "+" : ""}${delta.toFixed(2)}`}</td></tr>;
          })}</tbody>
        </table></div>
        <p className={s.muted}>{t("«—» indica que no hubo evidencia suficiente o que la vista aún no se publica.")}</p>
      </section>
    </>}

    {impact.length > 0 && <section className={s.panel}>
      <h2>{t("Formación asignada y su efecto")}</h2>
      <div className={s.tableWrap}><table className={s.table}>
        <thead><tr><th>{t("Competencia")}</th><th>{t("Actividad")}</th><th>{t("Completada")}</th><th>{t("Nivel antes")}</th><th>{t("Nivel después")}</th><th>{t("Cambio")}</th></tr></thead>
        <tbody>{impact.map(i => <tr key={i.link_id}>
          <td>{label(i.competency_key)}</td><td>{i.activity_title}</td><td>{i.completed ? t("Sí") : t("No")}</td>
          <td>{n(i.baseline_level)}</td><td>{i.after_level == null ? t("Pendiente de un nuevo ciclo") : `${n(i.after_level)} · ${i.after_cycle}`}</td>
          <td className={i.delta == null ? undefined : Number(i.delta) >= 0 ? s.ok : s.bad}>{i.delta == null ? "—" : `${Number(i.delta) >= 0 ? "+" : ""}${Number(i.delta).toFixed(2)}`}</td>
        </tr>)}</tbody>
      </table></div>
    </section>}
  </main>;
}
