import Link from "next/link";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COPY } from "../../../../lib/service360/copy";
import { SLA_ALERT_KINDS, SLA_ALERTS_COPY } from "../../../../lib/service360/sla-alerts-copy";
import { isOption, LOCALES, PRIORITY } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { refreshSlaAlerts } from "./actions";

type Alert = { ticket_id: string; subject: string; priority: string; due_at: string; recorded_at: string };
const RESULTS = ["failed", "refreshed", "rateLimited"] as const;

export default async function SlaAlertsPage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale } = await requireService360(org, "supervise");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const kind = isOption(SLA_ALERT_KINDS, query.kind) ? query.kind : "overdue";
  const result = isOption(RESULTS, query.result) ? query.result : null;
  const { data, error } = await supabase.rpc("service360_sla_alerts", { p_org: org, p_kind: kind });
  if (error || !Array.isArray(data)) throw new Error("SERVICE360_SLA_ALERTS_UNAVAILABLE");
  const alerts: Alert[] = data;
  const route = service360Route(org);
  const t = SLA_ALERTS_COPY[language];
  const common = COPY[language];
  const date = new Intl.DateTimeFormat(language, {
    timeZone: "UTC", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });

  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <header className={styles.heading}>
      <h1>{common.slaAlerts}</h1>
      <nav className={styles.fields}>
        <Link href={`${route}?lang=${language}`}>{common.queue}</Link>
        <Link href="/guias/garciloga-service-360-alertas-sla">{t.guide}</Link>
      </nav>
    </header>
    <section className={styles.panel} aria-label={t[kind]}>
      <nav className={styles.languages} aria-label={common.slaAlerts}>
        {SLA_ALERT_KINDS.map((item) => <Link key={item} href={`${route}/sla-alerts?lang=${language}&kind=${item}`}
          aria-current={item === kind ? "page" : undefined}>{t[item]}</Link>)}
      </nav>
      <p>{t.hint}</p>
      <form className={styles.form} action={refreshSlaAlerts.bind(null, org, language, kind)}>
        <button type="submit">{t.refresh}</button>
      </form>
      {result && <p className={styles.feedback} role={result === "refreshed" ? "status" : "alert"}>
        {result === "refreshed" ? t.refreshed : common[result]}
      </p>}
      {alerts.length ? <ul className={styles.tickets}>
        {alerts.map((alert) => <li key={alert.ticket_id}>
          <Link href={`${route}?lang=${language}&ticket=${alert.ticket_id}`}>
            <strong>{alert.subject}</strong>
            <span>{isOption(PRIORITY, alert.priority) ? common[alert.priority] : ""} · {common.sla} ·{" "}
              <time dateTime={alert.due_at}>{date.format(new Date(alert.due_at))}</time></span>
            <span>{t.recorded} · <time dateTime={alert.recorded_at}>{date.format(new Date(alert.recorded_at))}</time></span>
          </Link>
        </li>)}
      </ul> : <p>{t.empty}</p>}
    </section>
  </main>;
}
