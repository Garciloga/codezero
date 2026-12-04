import Link from "next/link";
import { notFound } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COPY } from "../../../../lib/service360/copy";
import { SATISFACTION_COPY } from "../../../../lib/service360/satisfaction-copy";
import { METRICS_COPY } from "../../../../lib/service360/metrics-copy";
import { metricsReportCsv, type MetricsReport, type PeriodMetrics } from "../../../../lib/service360/metrics-report";
import { isOption, isService360Id, LOCALES } from "../../../../lib/service360/values";
import { INTENTS, negativeShare, SENTIMENTS, TRIAGE_REPORT_LIMIT, triageReport, triageReportCsv, triageSeries } from "../../../../lib/service360/nara-triage";
import { NARA_TRIAGE_COPY } from "../../../../lib/service360/nara-triage-copy";
import styles from "../../workspace.module.css";

const WINDOWS = ["7", "30", "90"] as const;

export default async function IndicatorsPage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale } = await requireService360(org, "supervise");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const days = isOption(WINDOWS, query.days) ? query.days : "30";
  const brand = query.brand || "";
  const channel = query.channel || "";
  if ((brand !== "" && !isService360Id(brand)) || (channel !== "" && channel !== "manual" && !isService360Id(channel))) notFound();

  const [comparison, brands, channels] = await Promise.all([
    supabase.rpc("service360_compare_response_metrics", {
      p_org: org, p_days: Number(days), p_brand: brand || null,
      p_channel: channel !== "manual" ? channel || null : null, p_manual: channel === "manual",
    }),
    supabase.from("service360_brands").select("id,name").eq("organization_id", org).order("name").order("id"),
    supabase.from("service360_external_channels").select("id,name").eq("organization_id", org).order("name").order("id"),
  ]);
  if (comparison.error?.code === "22023") notFound();
  if (comparison.error || brands.error || channels.error || !comparison.data?.current || !comparison.data?.previous
    || !Array.isArray(comparison.data.history) || !comparison.data.history.length) {
    throw new Error("SERVICE360_METRICS_UNAVAILABLE");
  }

  const report: MetricsReport = comparison.data;
  const { current, previous, history } = report;
  const t = METRICS_COPY[language];
  const triageCopy = NARA_TRIAGE_COPY[language];
  // Same half-open windows and filters as the metrics; one extra row per window reveals truncation.
  const triageWindow = (from: string, until: string) => {
    let tickets = supabase.from("service360_tickets").select("created_at,subject,description").eq("organization_id", org)
      .gte("created_at", new Date(from).toISOString()).lt("created_at", new Date(until).toISOString());
    if (brand) tickets = tickets.eq("brand_id", brand);
    if (channel === "manual") tickets = tickets.is("external_channel_id", null);
    else if (channel) tickets = tickets.eq("external_channel_id", channel);
    return tickets.order("created_at", { ascending: false }).order("id").limit(TRIAGE_REPORT_LIMIT + 1);
  };
  const [triageCurrent, triagePrevious] = await Promise.all([
    triageWindow(current.periodStart, current.periodEnd), triageWindow(previous.periodStart, previous.periodEnd),
  ]);
  if (triageCurrent.error || triagePrevious.error) throw new Error("SERVICE360_TRIAGE_REPORT");
  const triage = triageReport(triageCurrent.data ?? []);
  const triageBefore = triageReport(triagePrevious.data ?? []);
  const triageDays = triageSeries((triageCurrent.data ?? []).slice(0, TRIAGE_REPORT_LIMIT), history.map((point) => point.periodStart));
  const negativeNow = negativeShare(triage);
  const negativeBefore = negativeShare(triageBefore);
  const negativeDelta = negativeNow === null || negativeBefore === null ? null : negativeNow - negativeBefore;
  const triageDownload = `data:text/csv;charset=utf-8,${encodeURIComponent(triageReportCsv(triage, {
    dimension: triageCopy.csvDimension, value: triageCopy.csvValue, tickets: triageCopy.csvTickets, negative: triageCopy.csvNegative },
    { previous: triageBefore, days: triageDays }))}`;
  const common = COPY[language];
  const satisfaction = SATISFACTION_COPY[language];
  const route = service360Route(org);
  const minutes = new Intl.NumberFormat(language, { style: "unit", unit: "minute", maximumFractionDigits: 2 });
  const number = new Intl.NumberFormat(language);
  const change = new Intl.NumberFormat(language, {
    style: "unit", unit: "minute", maximumFractionDigits: 2, signDisplay: "exceptZero",
  });
  const percent = new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 2 });
  const points = new Intl.NumberFormat(language, { maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const period = new Intl.DateTimeFormat(language, {
    timeZone: "UTC", dateStyle: "medium", timeStyle: "short",
  });
  const day = new Intl.DateTimeFormat(language, { timeZone: "UTC", day: "numeric", month: "short" });
  const periods = [{ label: t.current, data: current }, { label: t.previous, data: previous }];
  const cards = [
    { key: "firstResponse", label: t.firstResponse, hint: t.responseHint },
    { key: "resolution", label: t.resolution, hint: t.resolutionHint },
  ] as const;
  const formatMinutes = (value: number | null) => value === null ? t.empty : minutes.format(value);
  const formatSla = (value: number | null) => value === null ? t.empty : percent.format(value / 100);
  const slaDelta = current.sla.percent === null || previous.sla.percent === null ? null : current.sla.percent - previous.sla.percent;
  const currentCsat = current.csat?.percent ?? null;
  const previousCsat = previous.csat?.percent ?? null;
  const csatDelta = currentCsat === null || previousCsat === null ? null : currentCsat - previousCsat;
  const plots = [
    ...cards.map(({ key, label }) => ({ label, read: (data: PeriodMetrics) => data[key].minutes, format: formatMinutes })),
    { label: t.sla, read: (data: PeriodMetrics) => data.sla.percent, format: formatSla },
    { label: satisfaction.csat, read: (data: PeriodMetrics) => data.csat?.percent ?? null, format: formatSla },
  ];
  const download = `data:text/csv;charset=utf-8,${encodeURIComponent(metricsReportCsv(report, brand, channel))}`;

  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <header className={styles.heading}>
      <h1>{t.title}</h1>
      <nav className={styles.fields}>
        <Link href={`${route}?lang=${language}`}>{COPY[language].queue}</Link>
        <Link href="/guias/garciloga-service-360-indicadores">{t.guide}</Link>
      </nav>
    </header>
    <section className={styles.panel} aria-label={t.periods}>
      <nav className={styles.languages} aria-label={t.periods}>
        {WINDOWS.map((window) => {
          const params = new URLSearchParams({ lang: language, days: window, brand, channel });
          return <Link key={window} href={`${route}/indicators?${params}`}
            aria-current={window === days ? "page" : undefined}>{t.dayWindows[window]}</Link>;
        })}
      </nav>
      <form className={`${styles.form} ${styles.fields}`} method="get" action={`${route}/indicators`}>
        <input type="hidden" name="lang" value={language} />
        <input type="hidden" name="days" value={days} />
        <label>{common.brand}<select name="brand" defaultValue={brand} key={brand}>
          <option value="">{common.all}</option>
          {brands.data?.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select></label>
        <label>{common.channel}<select name="channel" defaultValue={channel} key={channel}>
          <option value="">{common.all}</option>
          <option value="manual">{common.manual}</option>
          {channels.data?.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select></label>
        <button type="submit">{common.filter}</button>
      </form>
      <dl className={styles.fields}>
        {periods.map(({ label, data }) => <div key={label}>
          <dt>{label}</dt>
          <dd className={styles.metricDates}><time dateTime={data.periodStart}>{period.format(new Date(data.periodStart))}</time>
            {" – "}<time dateTime={data.periodEnd}>{period.format(new Date(data.periodEnd))}</time>{" UTC"}</dd>
        </div>)}
      </dl>
      <div className={styles.metricGrid}>
        {cards.map(({ key, label, hint }) => {
          const currentMinutes = current[key].minutes;
          const previousMinutes = previous[key].minutes;
          const delta = currentMinutes === null || previousMinutes === null ? null : currentMinutes - previousMinutes;
          return <article className={styles.panel} key={key}>
            <h2>{label}</h2>
            <p>{hint}</p>
            {periods.map(({ label: periodLabel, data }) => <section key={periodLabel} aria-label={periodLabel}>
              <h3>{periodLabel}</h3>
              <p className={styles.metricValue}>{formatMinutes(data[key].minutes)}</p>
              <p>{t.sample} · {number.format(data[key].sample)}</p>
              {key === "firstResponse" && <p>{t.contacts} · {number.format(data.firstResponse.eligible)}</p>}
            </section>)}
            <p>{t.delta} · {delta === null ? t.empty : change.format(delta)}</p>
          </article>;
        })}
        <article className={styles.panel}>
          <h2>{t.sla}</h2>
          <p>{t.slaHint}</p>
          {periods.map(({ label, data }) => <section key={label} aria-label={label}>
            <h3>{label}</h3>
            <p className={styles.metricValue}>{formatSla(data.sla.percent)}</p>
            <p>{t.sample} · {number.format(data.sla.sample)}</p>
            <p>{t.slaMet} · {number.format(data.sla.met)}<br />{t.slaBreached} · {number.format(data.sla.breached)}</p>
          </section>)}
          <p>{t.slaDelta} · {slaDelta === null ? t.empty : points.format(slaDelta)}</p>
        </article>
        <article className={styles.panel}>
          <h2>{satisfaction.csat}</h2>
          <p>{satisfaction.hint}</p>
          {periods.map(({ label, data }) => <section key={label} aria-label={label}>
            <h3>{label}</h3>
            <p className={styles.metricValue}>{formatSla(data.csat?.percent ?? null)}</p>
            <p>{t.sample} · {number.format(data.csat?.sample ?? 0)}</p>
            <p>{satisfaction.satisfied} · {number.format(data.csat?.satisfied ?? 0)}</p>
          </section>)}
          <p>{t.slaDelta} · {csatDelta === null ? t.empty : points.format(csatDelta)}</p>
        </article>
      </div>
    </section>
    <section className={styles.panel} aria-labelledby="service360-triage-report">
      <h2 id="service360-triage-report">{triageCopy.reportTitle}</h2>
      <p>{triageCopy.reportHint}</p>
      <p>{triageCopy.reportSample} · {t.current} {number.format(triage.sample)} · {t.previous} {number.format(triageBefore.sample)}</p>
      {(triage.truncated || triageBefore.truncated) && <p>{triageCopy.reportTruncated}</p>}
      <p>{triageCopy.negativeShare} · {negativeNow === null ? t.empty : percent.format(negativeNow / 100)}
        {" · "}{triageCopy.negativeDelta} · {negativeDelta === null ? t.empty : points.format(negativeDelta)}</p>
      {triage.sample === 0 ? <p>{triageCopy.reportEmpty}</p> : <>
        <table>
          <caption>{triageCopy.intent}</caption>
          <thead><tr><th scope="col">{triageCopy.intent}</th><th scope="col">{t.current}</th><th scope="col">{triageCopy.reportNegative}</th><th scope="col">{t.previous}</th></tr></thead>
          <tbody>{([...INTENTS, "none"] as const).map((intent) => <tr key={intent}>
            <th scope="row">{intent === "none" ? triageCopy.reportNone : triageCopy.intents[intent]}</th>
            <td>{number.format(triage.intents[intent])} · {percent.format(triage.intents[intent] / triage.sample)}</td>
            <td>{number.format(triage.negativeByIntent[intent])}</td>
            <td>{number.format(triageBefore.intents[intent])}</td>
          </tr>)}</tbody>
        </table>
        <table>
          <caption>{triageCopy.sentiment}</caption>
          <thead><tr><th scope="col">{triageCopy.sentiment}</th><th scope="col">{triageCopy.csvTickets}</th></tr></thead>
          <tbody>{SENTIMENTS.map((sentiment) => <tr key={sentiment}>
            <th scope="row">{triageCopy.sentiments[sentiment]}</th>
            <td>{number.format(triage.sentiments[sentiment])} · {percent.format(triage.sentiments[sentiment] / triage.sample)}</td>
          </tr>)}</tbody>
        </table>
        <details>
          <summary>{triageCopy.dailyTitle}</summary>
          <table>
            <thead><tr><th scope="col">{triageCopy.day}</th><th scope="col">{triageCopy.csvTickets}</th>
              <th scope="col">{triageCopy.reportNegative}</th><th scope="col">{triageCopy.topIntent}</th></tr></thead>
            <tbody>{triageDays.map((point) => <tr key={point.periodStart}>
              <th scope="row">{day.format(new Date(point.periodStart))}</th>
              <td>{number.format(point.sample)}</td>
              <td>{number.format(point.negative)}</td>
              <td>{point.topIntent ? triageCopy.intents[point.topIntent] : t.empty}</td>
            </tr>)}</tbody>
          </table>
        </details>
        <a href={triageDownload} download="service-360-intent-tone.csv">{triageCopy.reportCsv}</a>
      </>}
    </section>
    <section className={styles.panel} aria-labelledby="service360-metrics-history">
      <header className={styles.heading}>
        <h2 id="service360-metrics-history">{t.history}</h2>
        <a href={download} download="service-360-metrics.csv">{t.exportCsv}</a>
      </header>
      <div className={styles.metricGrid}>
        {plots.map(({ label, read, format }) => {
          const values = history.map(read);
          const max = Math.max(0, ...values.map((value) => value ?? 0));
          const hasData = values.some((value) => value !== null);
          return <div className={styles.panel} key={label}>
            <h3>{label}</h3>
            {hasData ? <>
              <p>{t.maximum} · {format(max)}</p>
              <div className={styles.historyBars} aria-hidden="true">
                {values.map((value, index) => <div key={history[index].periodStart}>
                  {value !== null && <span style={{
                    height: max > 0 ? `${value / max * 100}%` : 0,
                  }} />}
                </div>)}
              </div>
              <p className={styles.historyDates}>{day.format(new Date(current.periodStart))}
                <span>{day.format(new Date(history[history.length - 1].periodStart))}</span></p>
            </> : <p>{t.empty}</p>}
          </div>;
        })}
      </div>
      <details>
        <summary>{t.historyTable}</summary>
        <table className={styles.metricsTable}>
          <thead><tr><th scope="col">{t.date}</th><th scope="col">{t.firstResponse}</th><th scope="col">{t.resolution}</th><th scope="col">{t.sla}</th><th scope="col">{satisfaction.csat}</th></tr></thead>
          <tbody>{history.map((point) => <tr key={point.periodStart}>
            <th scope="row"><time dateTime={point.periodStart}>{period.format(new Date(point.periodStart))}</time></th>
            <td>{formatMinutes(point.firstResponse.minutes)}<br />{t.sample} · {number.format(point.firstResponse.sample)}
              <br />{t.contacts} · {number.format(point.firstResponse.eligible)}</td>
            <td>{formatMinutes(point.resolution.minutes)}<br />{t.sample} · {number.format(point.resolution.sample)}</td>
            <td>{formatSla(point.sla.percent)}<br />{t.sample} · {number.format(point.sla.sample)}
              <br />{t.slaMet} · {number.format(point.sla.met)}
              <br />{t.slaBreached} · {number.format(point.sla.breached)}</td>
            <td>{formatSla(point.csat?.percent ?? null)}<br />{t.sample} · {number.format(point.csat?.sample ?? 0)}<br />
              {satisfaction.satisfied} · {number.format(point.csat?.satisfied ?? 0)}</td>
          </tr>)}</tbody>
        </table>
      </details>
    </section>
  </main>;
}
