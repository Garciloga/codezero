import Link from "next/link";
import { notFound } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COPY } from "../../../../lib/service360/copy";
import { METRICS_COPY } from "../../../../lib/service360/metrics-copy";
import { isOption, isService360Id, LOCALES } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";

const WINDOWS = ["7", "30", "90"] as const;
type Measurement = { minutes: number | null; sample: number };
type PeriodMetrics = {
  periodStart: string;
  periodEnd: string;
  firstResponse: Measurement & { eligible: number };
  resolution: Measurement;
};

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
  if (comparison.error || brands.error || channels.error || !comparison.data?.current || !comparison.data?.previous) {
    throw new Error("SERVICE360_METRICS_UNAVAILABLE");
  }

  const { current, previous }: { current: PeriodMetrics; previous: PeriodMetrics } = comparison.data;
  const t = METRICS_COPY[language];
  const common = COPY[language];
  const route = service360Route(org);
  const minutes = new Intl.NumberFormat(language, { style: "unit", unit: "minute", maximumFractionDigits: 2 });
  const number = new Intl.NumberFormat(language);
  const change = new Intl.NumberFormat(language, {
    style: "unit", unit: "minute", maximumFractionDigits: 2, signDisplay: "exceptZero",
  });
  const period = new Intl.DateTimeFormat(language, {
    timeZone: "UTC", dateStyle: "medium", timeStyle: "short",
  });
  const periods = [{ label: t.current, data: current }, { label: t.previous, data: previous }];
  const cards = [
    { key: "firstResponse", label: t.firstResponse, hint: t.responseHint },
    { key: "resolution", label: t.resolution, hint: t.resolutionHint },
  ] as const;
  const formatMinutes = (value: number | null) => value === null ? t.empty : minutes.format(value);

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
      </div>
    </section>
  </main>;
}
