import Link from "next/link";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COPY } from "../../../../lib/service360/copy";
import { AVAILABILITY_HOURS, AVAILABILITY_SOURCES, summarizeRoutingCapacity } from "../../../../lib/service360/routing";
import { WORKFORCE_DEMAND_COPY } from "../../../../lib/service360/workforce-demand-copy";
import { ROUTING_COPY } from "../../../../lib/service360/routing-copy";
import { isOption, LOCALES } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { AgentEligibility, RoutingRules, type Eligibility } from "./eligibility";
import { routeBacklog, setAvailabilitySource, setRouting, setRoutingAgent, setTimeOffAvailability } from "./actions";

type Agent = { id: string; name: string; maxActive: number | null; availableUntil: string | null; available: boolean; active: number };
const RESULTS = ["saved", "invalid", "failed", "rateLimited", "distributed"] as const;

export default async function RoutingPage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale, canConfigure } = await requireService360(org, "supervise");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const t = ROUTING_COPY[language];
  const demand = WORKFORCE_DEMAND_COPY[language];
  const common = COPY[language];
  const [{ data, error }, { data: eligibilityData, error: eligibilityError }, { data: queue, error: queueError }, { data: demandData, error: demandError }] = await Promise.all([
    supabase.rpc("service360_routing_snapshot", { p_org: org }),
    supabase.rpc("service360_eligibility_snapshot", { p_org: org }),
    supabase.rpc("service360_queue_summary", { p_org: org }),
    supabase.rpc("service360_workforce_demand", { p_org: org }),
  ]);
  if (error || eligibilityError || queueError || demandError || typeof queue?.unassigned !== "number" || !Array.isArray(data?.agents) || !eligibilityData) throw new Error("SERVICE360_ROUTING_UNAVAILABLE");
  const eligibility: Eligibility = eligibilityData;
  const qualifications = new Map(eligibility.qualifications.map((item) => [item.id, item]));

  const enabled = data.enabled === true;
  const availabilitySource: unknown = data.availabilitySource;
  const source = isOption(AVAILABILITY_SOURCES, availabilitySource) ? availabilitySource : "manual";
  const workforceEnabled = data.timeTrackingEnabled === true;
  const respectTimeOff = data.respectTimeOff === true;
  const timeOffEnabled = data.timeOffEnabled === true;
  const sourceLabels = {
    manual: t.manualSource, shift: t.shiftSource, attendance: t.attendanceSource, presence: t.presenceSource,
  };
  const roster: Agent[] = data.agents;
  const result = isOption(RESULTS, query.result) ? query.result : null;
  const count = typeof query.count === "string" && /^(?:[0-9]|1[0-9]|2[0-5])$/.test(query.count) ? Number(query.count) : 0;
  const date = new Intl.DateTimeFormat(language, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC", timeZoneName: "short",
  });
  const duration = new Intl.NumberFormat(language, { style: "unit", unit: "hour", unitDisplay: "long" });
  const now = Date.now();
  const capacity = summarizeRoutingCapacity(roster, now);
  const number = new Intl.NumberFormat(language);
  const day = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" });
  const demandRows: { work_day: string; observed: number | null; forecast: number | null }[] = demandData ?? [];
  const dailyDemand = (forecast: boolean) => <ul>{demandRows.filter((row) => (row.observed === null) === forecast).map((row) =>
    <li key={row.work_day}><time dateTime={row.work_day}>{day.format(new Date(row.work_day))}</time>
      {" · "}{number.format(row.forecast ?? row.observed ?? 0)}</li>)}</ul>;


  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <header className={styles.heading}>
      <h1>{t.title}</h1>
      <nav className={styles.fields}>
        <Link href={`${service360Route(org)}?lang=${language}`}>{common.queue}</Link>
        <Link href="/guias/garciloga-service-360-distribucion">{t.guide}</Link>
        <Link href="/guias/garciloga-service-360-asistencia">{t.availabilitySource}</Link>
      </nav>
    </header>
    {result && <p className={styles.feedback} role={result === "saved" || result === "distributed" ? "status" : "alert"}>
      {result === "distributed" ? count > 0 ? <>{t.assigned} · {count}</> : t.noAssignments : common[result]}
    </p>}
    <section className={styles.panel} aria-labelledby="routing-workload">
      <h2 id="routing-workload">{t.workload}</h2>
      <dl className={styles.metricGrid}>
        <div><dt>{t.backlog}</dt><dd>{number.format(queue.unassigned)}</dd></div>
        <div><dt>{t.availableAgents}</dt><dd>{number.format(capacity.availableAgents)}</dd></div>
        <div><dt>{t.freeSlots}</dt><dd>{number.format(capacity.freeSlots)}</dd></div>
      </dl>
      <p>{t.workloadHint}</p>
    </section>
    <section className={styles.panel} aria-labelledby="routing-demand">
      <h2 id="routing-demand">{demand.title}</h2>
      <p>{demand.method}</p>
      <h3>{demand.forecast} · {demand.date}</h3>
      {dailyDemand(true)}
      <details>
        <summary>{demand.history} · {demand.observed}</summary>
        {dailyDemand(false)}
      </details>
    </section>
    <div className={styles.layout}>
      <section className={styles.panel}>
        <h2>{enabled ? t.enabled : t.disabled}</h2>
        <p>{t.description}</p>
        <form className={styles.form} action={setRouting.bind(null, org, language, !enabled)}>
          <button type="submit">{enabled ? t.disable : t.enable}</button>
        </form>
        {enabled && <form className={styles.form} action={routeBacklog.bind(null, org, language)}>
          <button type="submit">{t.distribute}</button>
        </form>}
      </section>
      <section className={styles.panel}>
        <h2>{t.availabilitySource}</h2>
        {canConfigure ? <form className={styles.form} action={setAvailabilitySource.bind(null, org, language)}>
          <label>{t.availabilitySource}<select name="source" defaultValue={source}>
            {AVAILABILITY_SOURCES.map((option) => <option key={option} value={option}
              disabled={option !== "manual" && !workforceEnabled && option !== source}>{sourceLabels[option]}</option>)}
          </select></label>
          <button type="submit">{common.save}</button>
        </form> : <p>{sourceLabels[source]}</p>}
        {!workforceEnabled && (canConfigure || source !== "manual") && <p>{t.timeTrackingRequired}</p>}
      </section>
      {(canConfigure || (respectTimeOff && timeOffEnabled)) && <section className={styles.panel}>
        <h2>{t.timeOff}</h2>
        <p>{t.timeOffHint}</p>
        {canConfigure && (timeOffEnabled || respectTimeOff) &&
          <form className={styles.form} action={setTimeOffAvailability.bind(null, org, language)}>
            <label>{t.timeOff}<select name="respectTimeOff" defaultValue={respectTimeOff ? "on" : "off"}>
              <option value="off">{t.timeOffOff}</option>
              <option value="on" disabled={!timeOffEnabled}>{t.timeOffOn}</option>
            </select></label>
            <button type="submit">{common.save}</button>
          </form>}
        {!timeOffEnabled && <p>{t.timeOffRequired}</p>}
      </section>}
      <section className={styles.panel}>
        <h2>{t.agents}</h2>
        {roster.length ? <ul className={styles.history}>
          {roster.map((agent) => {
            const expires = agent.availableUntil ? Date.parse(agent.availableUntil) : 0;
            return <li key={agent.id}>
              <details>
                <summary><strong>{agent.name}</strong> · {t.active} · {agent.active}{agent.maxActive === null ? "" : ` / ${agent.maxActive}`}</summary>
                <p>{agent.maxActive === null ? t.unset : agent.available
                  ? <>{source === "manual" && agent.availableUntil
                    ? <>{t.available} <time dateTime={agent.availableUntil}>{date.format(expires)}</time></> : t.availableNow}
                    {agent.active >= agent.maxActive && <> · {t.full}</>}</> : t.unavailable}</p>
                <form className={styles.form} action={setRoutingAgent.bind(null, org, language, agent.id)}>
                  <label>{t.capacity}<input name="capacity" type="number" min={1} max={100} defaultValue={agent.maxActive ?? 5} required /></label>
                  {source === "manual" && <label>{t.availability}<select name="availability" defaultValue="">
                    <option value="">{t.keep}</option><option value="0">{t.unavailable}</option>
                    {AVAILABILITY_HOURS.map((hours) => <option key={hours} value={hours}>{duration.format(hours)}</option>)}
                  </select></label>}
                  <button type="submit">{common.save}</button>
                </form>
                <h3>{t.eligibility}</h3>
                <AgentEligibility org={org} language={language} agent={agent.id}
                  departments={eligibility.departments} qualification={qualifications.get(agent.id)} />
              </details>
            </li>;
          })}
        </ul> : <p>{t.empty}</p>}
      </section>
      <RoutingRules org={org} language={language} eligibility={eligibility} />
    </div>
  </main>;
}
