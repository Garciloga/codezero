import { localeContext } from "../../../lib/localization/server";
import { st } from "../../../lib/screening/i18n";
import { CHECK_LABEL } from "../../../lib/screening/labels";
import { WORKFLOW_LABEL, money, type ScreeningMetrics } from "../../../lib/screening/model";
import { dateLocale, requireScreening } from "../../../lib/screening/server";
import { ScreeningNav } from "../nav";
import s from "../../desempeno/desempeno.module.css";



function Bars({ data, label, t }: { data: Record<string, number>; label: (k: string) => string; t: (v: string) => string }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map(e => e[1]));
  if (!entries.length) return <p className={s.empty}>{t("Sin datos en el periodo.")}</p>;
  return (
    <ul className={s.bars}>
      {entries.map(([k, n]) => (
        <li key={k}>
          <div className={s.barHead}><span>{label(k)}</span><span className={s.num}>{n}</span></div>
          <div className={s.track} role="img" aria-label={`${label(k)}: ${n}`}><div className={s.barGood} style={{ width: (100 * n / max) + "%" }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default async function IndicatorsPage({ searchParams }: { searchParams: Promise<{ empresa?: string; desde?: string; hasta?: string }> }) {
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const sp = await searchParams;
  const ctx = await requireScreening(sp.empresa, "metrics.read");
  const org = ctx.current.organizationId;
  const okDate = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
  const from = okDate(sp.desde), to = okDate(sp.hasta);
  const [{ data }, { data: settings }] = await Promise.all([
    ctx.supabase.rpc("screening_metrics", { p_org: org, p_from: from, p_to: to }),
    ctx.supabase.from("screening_org_settings").select("currency").eq("organization_id", org).maybeSingle(),
  ]);
  const m = data as ScreeningMetrics | null;
  const cur = settings?.currency ?? "MXN", dl = dateLocale(locale);
  const slaPct = m && (m.slaMet + m.slaMissed) ? Math.round(100 * m.slaMet / (m.slaMet + m.slaMissed)) : null;
  const qs = `empresa=${org}${from ? "&desde=" + from : ""}${to ? "&hasta=" + to : ""}`;
  const margin = m && m.revenueCents !== null ? (m.revenueCents ?? 0) - (m.providerCostCents ?? 0) : null;

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Background Screening")}</p>
        <header className="gx-heading"><h1>{t("Indicadores")}</h1></header>
        <p className={s.lead}>{t("Datos agregados de operación y negocio. No se clasifica ni se puntúa a personas.")}</p>
        <ScreeningNav locale={locale} roles={ctx.roles} current={ctx.current} active="/screening/indicadores" />
      </header>
      <section className={s.panel}>
        <form className={s.inline} method="get">
          <input type="hidden" name="empresa" value={org} />
          <label className={s.label}>{t("Desde")}<input className={s.input} type="date" name="desde" defaultValue={from ?? ""} /></label>
          <label className={s.label}>{t("Hasta")}<input className={s.input} type="date" name="hasta" defaultValue={to ?? ""} /></label>
          <button className={s.btn} type="submit">{t("Aplicar")}</button>
          <a className={s.link} href={`/api/screening/metrics-export?format=csv&${qs}`}>CSV</a>
          <a className={s.link} href={`/api/screening/metrics-export?format=xlsx&${qs}`}>Excel</a>
          <a className={s.link} href={`/api/screening/metrics-export?format=pdf&${qs}`}>PDF</a>
        </form>
        <p className={s.muted}>{t("Periodo por defecto: últimos 90 días.")}</p>
      </section>
      {!m ? <p className={s.empty}>{t("No se pudieron cargar los indicadores.")}</p> : (
        <>
          <section className={s.kpis}>
            {[
              [m.requested, "Investigaciones solicitadas"], [m.completed, "Finalizadas"], [m.pending, "Pendientes"], [m.overdue, "Atrasadas"],
              [m.avgResolutionHours !== null ? `${m.avgResolutionHours} h` : "—", "Tiempo promedio de resolución"],
              [slaPct !== null ? slaPct + "%" : "—", "Cumplimiento de SLA"], [m.clarifications, "Solicitudes de aclaración"],
              [m.discrepantChecks, "Discrepancias (agregadas)"],
            ].map(([n, l]) => <div key={String(l)} className={s.kpi}><span className={s.num}>{n}</span><span className={s.muted}>{t(String(l))}</span></div>)}
          </section>
          <section className={s.kpis}>
            {[
              [money(m.revenueCents, cur, dl), "Ingresos registrados"], [money(m.providerCostCents, cur, dl), "Costos de proveedores"],
              [money(margin, cur, dl), "Margen bruto"], [m.creditsConsumed, "Créditos consumidos"], [m.pendingPricing, "Consumos sin precio aprobado"],
            ].map(([n, l]) => <div key={String(l)} className={s.kpi}><span className={s.num}>{n}</span><span className={s.muted}>{t(String(l))}</span></div>)}
          </section>
          <div className={s.split}>
            <section className={s.panel}><h2>{t("Por estado")}</h2><Bars data={m.byStatus} t={t} label={k => t(WORKFLOW_LABEL[k] ?? k)} /></section>
            <section className={s.panel}><h2>{t("Por país")}</h2><Bars data={m.byCountry} t={t} label={k => k} /></section>
            <section className={s.panel}><h2>{t("Por tipo de servicio")}</h2><Bars data={m.byService} t={t} label={k => t(CHECK_LABEL[k] ?? k)} /></section>
            <section className={s.panel}><h2>{t("Volumen y carga por investigador")}</h2>
              <Bars data={Object.fromEntries(m.byInvestigator.map(i => [i.name + " (" + i.closed + " " + t("cerradas") + ")", i.open]))} t={t} label={k => k} />
            </section>
          </div>
          <section className={s.panel}>
            <h2>{t("Volumen y rentabilidad por cliente")}</h2>
            <div className={s.tableWrap}><table className={s.table}>
              <thead><tr><th>{t("Cliente")}</th><th>{t("Investigaciones")}</th><th>{t("Ingresos")}</th><th>{t("Costos")}</th><th>{t("Margen")}</th><th>{t("Créditos")}</th></tr></thead>
              <tbody>{m.byClient.map(c => (
                <tr key={c.name}><td>{c.name === "(interno)" ? t("Interno") : c.name}</td><td>{c.cases}</td><td>{money(c.revenueCents, cur, dl)}</td><td>{money(c.providerCostCents, cur, dl)}</td>
                  <td>{c.revenueCents !== null ? money((c.revenueCents ?? 0) - (c.providerCostCents ?? 0), cur, dl) : "—"}</td><td>{c.creditsUsed ?? 0}</td></tr>
              ))}</tbody>
            </table></div>
          </section>
        </>
      )}
    </main>
  );
}
