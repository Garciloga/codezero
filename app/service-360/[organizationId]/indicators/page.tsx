import Link from "next/link";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COPY } from "../../../../lib/service360/copy";
import { METRICS_COPY } from "../../../../lib/service360/metrics-copy";
import { isOption, LOCALES } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";

const WINDOWS = ["7", "30", "90"] as const;
type Measurement = { minutes: number | null; sample: number };
type ResponseMetrics = {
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
  const { data, error } = await supabase.rpc("service360_response_metrics", { p_org: org, p_days: Number(days) });
  if (error || !data?.firstResponse || !data?.resolution) throw new Error("SERVICE360_METRICS_UNAVAILABLE");

  const metrics: ResponseMetrics = data;
  const t = METRICS_COPY[language];
  const route = service360Route(org);
  const minutes = new Intl.NumberFormat(language, { style: "unit", unit: "minute", maximumFractionDigits: 2 });
  const number = new Intl.NumberFormat(language);
  const period = new Intl.DateTimeFormat(language, {
    timeZone: "UTC", dateStyle: "medium", timeStyle: "short",
  });
  const cards = [
    { label: t.firstResponse, hint: t.responseHint, ...metrics.firstResponse },
    { label: t.resolution, hint: t.resolutionHint, eligible: null, ...metrics.resolution },
  ];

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
        {WINDOWS.map((window) => <Link key={window} href={`${route}/indicators?lang=${language}&days=${window}`}
          aria-current={window === days ? "page" : undefined}>{t.dayWindows[window]}</Link>)}
      </nav>
      <p><time dateTime={metrics.periodStart}>{period.format(new Date(metrics.periodStart))}</time>
        {" – "}<time dateTime={metrics.periodEnd}>{period.format(new Date(metrics.periodEnd))}</time>{" UTC"}</p>
      <div className={styles.metricGrid}>
        {cards.map((card) => <article className={styles.panel} key={card.label}>
          <h2>{card.label}</h2>
          <p className={styles.metricValue}>{card.minutes === null ? t.empty : minutes.format(card.minutes)}</p>
          <p>{card.hint}</p>
          <p>{t.sample} · {number.format(card.sample)}</p>
          {card.eligible !== null && <p>{t.contacts} · {number.format(card.eligible)}</p>}
        </article>)}
      </div>
    </section>
  </main>;
}
