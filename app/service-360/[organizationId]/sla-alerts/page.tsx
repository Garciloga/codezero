import Link from "next/link";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COPY } from "../../../../lib/service360/copy";
import { SLA_ALERT_KINDS, SLA_ALERTS_COPY } from "../../../../lib/service360/sla-alerts-copy";
import { isOption, LOCALES, PRIORITY } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { refreshSlaAlerts } from "./actions";
import EscalationRules from "./escalation-rules";

type Alert = {
  ticket_id: string; subject: string; priority: string; due_at: string; recorded_at: string;
  supervisor_name?: string | null; mine?: boolean;
};
const RESULTS = ["failed", "refreshed", "rateLimited", "saved", "invalid"] as const;

export default async function SlaAlertsPage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale, canConfigure } = await requireService360(org, "supervise");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const kind = isOption(SLA_ALERT_KINDS, query.kind) ? query.kind : "overdue";
  const result = isOption(RESULTS, query.result) ? query.result : null;
  const showRules = canConfigure && kind === "escalated";
  const [list, departments, options, staff, rules] = await Promise.all([
    kind === "escalated" ? supabase.rpc("service360_escalated_tickets", { p_org: org })
      : supabase.rpc("service360_sla_alerts", { p_org: org, p_kind: kind }),
    showRules ? supabase.from("service360_departments").select("id,name").eq("organization_id", org).order("name") : null,
    showRules ? supabase.rpc("service360_assignment_options", { p_org: org }) : null,
    showRules ? supabase.from("service360_staff").select("user_id").eq("organization_id", org).eq("role", "supervisor") : null,
    showRules ? supabase.from("service360_sla_escalation_rules").select("department_id,priority,supervisor_id,grace_minutes,enabled")
      .eq("organization_id", org).order("department_id").order("priority") : null,
  ]);
  if ([list, departments, options, staff, rules].some((item) => item?.error) || !Array.isArray(list.data)) {
    throw new Error("SERVICE360_SLA_ALERTS_UNAVAILABLE");
  }
  const alerts: Alert[] = list.data;
  const supervisors = new Set(staff?.data?.map(({ user_id }) => user_id));
  const assignmentOptions: { user_id: string; display_name: string }[] = options?.data ?? [];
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
        <Link href={kind === "escalated" ? "/guias/garciloga-service-360-escalamiento-sla" : "/guias/garciloga-service-360-alertas-sla"}>
          {kind === "escalated" ? t.escalationGuide : t.guide}
        </Link>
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
      {result && <p className={styles.feedback} role={result === "refreshed" || result === "saved" ? "status" : "alert"}>
        {result === "refreshed" ? t.refreshed : common[result]}
      </p>}
      {alerts.length ? <ul className={styles.tickets}>
        {alerts.map((alert) => <li key={alert.ticket_id}>
          <Link href={`${route}?lang=${language}&ticket=${alert.ticket_id}`}>
            <strong>{alert.subject}</strong>
            <span>{isOption(PRIORITY, alert.priority) ? common[alert.priority] : ""} · {common.sla} ·{" "}
              <time dateTime={alert.due_at}>{date.format(new Date(alert.due_at))}</time></span>
            <span>{t.recorded} · <time dateTime={alert.recorded_at}>{date.format(new Date(alert.recorded_at))}</time></span>
            {kind === "escalated" && <span>{alert.mine ? t.mine : alert.supervisor_name ?? t.unavailable}</span>}
          </Link>
        </li>)}
      </ul> : <p>{t.empty}</p>}
    </section>
    {showRules && <EscalationRules org={org} language={language} departments={departments?.data ?? []}
      supervisors={assignmentOptions.filter((option) => supervisors.has(option.user_id))} rules={rules?.data ?? []} />}
  </main>;
}
