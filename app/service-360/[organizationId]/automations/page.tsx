import Link from "next/link";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { AUTOMATIONS_COPY, AUTOMATION_ACTIONS, AUTOMATION_EVENTS } from "../../../../lib/service360/automations-copy";
import { COPY } from "../../../../lib/service360/copy";
import { isOption, LOCALES, PRIORITY } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { acknowledgeReminder, toggleAutomation } from "./actions";
import Builder from "./builder";

type Rule = {
  id: string; name: string; event: typeof AUTOMATION_EVENTS[number]; department_id: string | null;
  match_priority: typeof PRIORITY[number] | null; action: typeof AUTOMATION_ACTIONS[number];
  target_priority: typeof PRIORITY[number] | null; enabled: boolean;
};
type Run = {
  ticket_id: string; subject: string; rule_name: string; event: typeof AUTOMATION_EVENTS[number];
  executed_action: typeof AUTOMATION_ACTIONS[number]; target_priority: typeof PRIORITY[number] | null; recorded_at: string;
};

type Reminder = { ticket_id: string; subject: string; event: "sla_due_soon" | "sla_overdue"; rule_name: string; due_at: string };

export default async function AutomationsPage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale, canConfigure } = await requireService360(org, "supervise");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const result = isOption(["saved", "invalid", "failed"] as const, query.result) ? query.result : null;
  const [runs, rules, departments, reminders] = await Promise.all([
    supabase.rpc("service360_recent_automation_runs", { p_org: org }),
    canConfigure ? supabase.from("service360_automation_rules")
      .select("id,name,event,department_id,match_priority,action,target_priority,enabled")
      .eq("organization_id", org).order("created_at").order("id") : null,
    canConfigure ? supabase.from("service360_departments").select("id,name").eq("organization_id", org).order("name") : null,
    supabase.rpc("service360_automation_reminders", { p_org: org }),
  ]);
  if (runs.error || reminders.error || rules?.error || departments?.error || !Array.isArray(runs.data)) {
    throw new Error("SERVICE360_AUTOMATIONS_UNAVAILABLE");
  }

  const route = service360Route(org);
  const t = AUTOMATIONS_COPY[language];
  const common = COPY[language];
  const savedRules: Rule[] = rules?.data ?? [];
  const executions: Run[] = runs.data;
  const pendingReminders: Reminder[] = reminders.data ?? [];
  const departmentNames = new Map(departments?.data?.map(({ id, name }) => [id, name]));
  const date = new Intl.DateTimeFormat(language, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "UTC", timeZoneName: "short",
  });

  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <header className={styles.heading}>
      <h1>{t.title}</h1>
      <nav className={styles.fields}>
        <Link href={`${route}?lang=${language}`}>{common.queue}</Link>
        <Link href="/guias/garciloga-service-360-automatizaciones">{t.guide}</Link>
      </nav>
    </header>
    {result && <p className={styles.feedback} role={result === "saved" ? "status" : "alert"}>{common[result]}</p>}
    {canConfigure && <div className={styles.layout}>
      <Builder org={org} language={language} departments={departments?.data ?? []} />
      <section className={styles.panel} aria-labelledby="automation-rules">
        <h2 id="automation-rules">{t.rules}</h2>
        {savedRules.length ? <ul className={styles.history}>
          {savedRules.map((rule) => <li key={rule.id}>
            <strong>{rule.name}</strong> · {rule.enabled ? t.active : t.inactive}
            <p>{t[rule.event]} · {rule.department_id ? departmentNames.get(rule.department_id) : common.all}
              {" · "}{rule.match_priority ? common[rule.match_priority] : common.all}</p>
            <p>{t[rule.action]}{rule.target_priority && ` · ${common[rule.target_priority]}`}</p>
            <form className={styles.form} action={toggleAutomation.bind(null, org, language, rule.id, !rule.enabled)}>
              <button type="submit">{rule.enabled ? t.pause : t.activate}</button>
            </form>
          </li>)}
        </ul> : <p>{t.noRules}</p>}
      </section>
    </div>}
    <section className={styles.panel} aria-labelledby="automation-reminders">
      <h2 id="automation-reminders">{t.reminders}</h2>
      {pendingReminders.length ? <ul className={styles.tickets}>
        {pendingReminders.map((reminder) => <li key={`${reminder.ticket_id}:${reminder.event}`}>
          <Link href={`${route}?lang=${language}&ticket=${reminder.ticket_id}`}>
            <strong>{reminder.subject}</strong><span>{reminder.rule_name} · {t[reminder.event]}</span>
            <span><time dateTime={reminder.due_at}>{date.format(new Date(reminder.due_at))}</time></span>
          </Link>
          <form action={acknowledgeReminder.bind(null, org, language, reminder.ticket_id, reminder.event)}>
            <button type="submit">{t.acknowledge}</button>
          </form>
        </li>)}
      </ul> : <p>{t.noReminders}</p>}
    </section>
    <section className={styles.panel} aria-labelledby="automation-history">
      <h2 id="automation-history">{t.history}</h2>
      {executions.length ? <ul className={styles.tickets}>
        {executions.map((run) => <li key={`${run.ticket_id}:${run.event}:${run.recorded_at}`}>
          <Link href={`${route}?lang=${language}&ticket=${run.ticket_id}`}>
            <strong>{run.subject}</strong><span>{run.rule_name} · {t[run.event]} · {t[run.executed_action]}
              {run.target_priority && ` · ${common[run.target_priority]}`}</span>
            <span><time dateTime={run.recorded_at}>{date.format(new Date(run.recorded_at))}</time></span>
          </Link>
        </li>)}
      </ul> : <p>{t.noRuns}</p>}
    </section>
  </main>;
}
