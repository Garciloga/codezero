import { headers } from "next/headers";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { AUTOMATIONS_COPY } from "../../../lib/service360/automations-copy";
import { CUSTOMER_COPY } from "../../../lib/service360/customer-copy";
import { customerRoute } from "../../../lib/service360/customers";
import { DOCUMENTS_COPY } from "../../../lib/service360/documents-copy";
import { STAFF_KNOWLEDGE_COPY } from "../../../lib/service360/staff-knowledge-copy";
import { KNOWLEDGE_COPY } from "../../../lib/service360/knowledge-copy";
import { METRICS_COPY } from "../../../lib/service360/metrics-copy";
import { qualityTrainingRecommendations } from "../../../lib/service360/quality-training";
import { TRAINING_COPY } from "../../../lib/service360/training-copy";
import { DEFAULT_QUALITY_WEIGHTS, QUALITY_COPY, QUALITY_CRITERIA, QUALITY_WEIGHT_COPY, type QualityCriterionText } from "../../../lib/service360/quality-copy";
import { ROUTING_COPY } from "../../../lib/service360/routing-copy";
import { SLA_ALERT_KINDS, SLA_ALERTS_COPY } from "../../../lib/service360/sla-alerts-copy";
import { BRAND_THEME_COPY, WEB_THEMES } from "../../../lib/service360/brand-theme";
import { TICKET_CATEGORY_COPY } from "../../../lib/service360/ticket-category-copy";
import { SLA_CALENDAR_COPY } from "../../../lib/service360/sla-calendar-copy";
import { DUPLICATES_COPY } from "../../../lib/service360/duplicates-copy";
import { COPY, LANGUAGES } from "../../../lib/service360/copy";
import { isService360Id, requireService360, service360Route } from "../../../lib/service360/access";
import { isOption, LOCALES, PRIORITY, STAFF_ROLE, STATUS, TICKET_CATEGORIES } from "../../../lib/service360/values";
import { addNote, approveQualityReview, assignQualityTraining, assignTicket, createStructure, createTicket, queueExternalReply, recordQualityReview, recordTicketCall, removePortalDocument, removeResolutionSla, saveQualityForm, saveSlaCalendar, sharePortalDocument, setResolutionSla, setSlaException, setStaff, setDuplicateTicket, setTicketEligibility, setWebBrandTheme, updateTicket } from "./actions";
import ExternalSettings from "./external-settings";
import NaraReply from "./nara-reply";
import { analyzeTicket } from "../../../lib/service360/nara-triage";
import { NARA_TRIAGE_COPY } from "../../../lib/service360/nara-triage-copy";
import { suggestQualityScores } from "../../../lib/service360/nara-qa";
import { NARA_QA_COPY } from "../../../lib/service360/nara-qa-copy";
import { ATTACHMENTS_COPY } from "../../../lib/service360/attachments-copy";
import { ATTACHMENT_ONLY_BODY } from "../../../lib/service360/resend";
import PhoneHistory, { type CallEntry } from "./phone-history";
import styles from "../workspace.module.css";

const PAGE_SIZE = 30;
const RESEND_STATES = ["sent","delayed","failed","delivered","bounced","suppressed","complained"] as const;
const WHATSAPP_STATES = ["sent", "delivered", "read", "failed"] as const;
const DELIVERY_STATES = ["pending", "leased", "sent", "failed"] as const;
const RESULTS = ["saved", "invalid", "conflict", "failed", "rateLimited", "queued"] as const;
type Query = Record<string, string | string[] | undefined>;

export default async function Service360Page({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Query>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale, userId, canWrite, canConfigure, canSupervise } = await requireService360(org, "read");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const t = COPY[language];
  const duplicates = DUPLICATES_COPY[language];
  const categories = TICKET_CATEGORY_COPY[language];
  const brandTheme = BRAND_THEME_COPY[language];
  const quality = QUALITY_COPY[language];
  const sources = STAFF_KNOWLEDGE_COPY[language];
  const trainingCopy = TRAINING_COPY[language];
  const documentCopy = DOCUMENTS_COPY[language];
  const routingCopy = ROUTING_COPY[language];
  const customerCopy = CUSTOMER_COPY[language];
  const customerHref = `${customerRoute(org)}?lang=${language}`;
  const route = service360Route(org);
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const status = isOption(STATUS, query.status) ? query.status : "";
  const priority = isOption(PRIORITY, query.priority) ? query.priority : "";
  const category = isOption(TICKET_CATEGORIES, query.category) ? query.category : "";
  const channel = query.channel === "manual" || isService360Id(query.channel) ? query.channel : "";
  const department = isService360Id(query.department) ? query.department : "";
  const assignment = isOption(["mine", "unassigned"], query.assignment) ? query.assignment : "";
  const ticketId = isService360Id(query.ticket) ? query.ticket : "";
  const sourceQuery = typeof query.source === "string" ? query.source.trim().slice(0, 120) : "";
  const requestedPage = Number(query.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 10000) : 1;
  const date = new Intl.DateTimeFormat(language, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" });
  function href(change: Record<string, string>) {
    const entries = Object.entries({ lang: language, q, status, priority, category, department, assignment, channel, ticket: ticketId, page: String(page), ...change });
    return `${route}?${new URLSearchParams(entries.filter(([, value]) => value))}`;
  }

  let queue = supabase.from("service360_tickets").select("id,subject,status,priority,updated_at,external_channel_id")
    .eq("organization_id", org).order("updated_at", { ascending: false }).order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  if (status) queue = queue.eq("status", status);
  if (priority) queue = queue.eq("priority", priority);
  if (category) queue = queue.eq("category", category);
  if (channel === "manual") queue = queue.is("external_channel_id", null);
  else if (channel) queue = queue.eq("external_channel_id", channel);
  if (department) queue = queue.eq("department_id", department);
  if (assignment === "mine") queue = queue.eq("assigned_to", userId);
  if (assignment === "unassigned") queue = queue.is("assigned_to", null);
  // PostgREST treats * as an alias for %. Remove it and escape SQL wildcard input.
  const search = q.replaceAll("*", "").replace(/[\\%_]/g, "\\$&");
  if (search) queue = queue.ilike("subject", `%${search}%`);

  const [tickets, brands, units, departments, selected, notes, audit, staff, members, assignees, summary, slaRules, slaCalendar, slaClosures, channels, inbound, outbound, customerLink, qualityReview, qualityWeights, ticketDocuments, trainingAssignments, qualityApproval, sourceMatches, calls, primaryLink, relatedLinks, duplicateSuggestions] = await Promise.all([
    queue,
    supabase.from("service360_brands").select("id,name,web_theme").eq("organization_id", org).order("name"),
    supabase.from("service360_business_units").select("id,name").eq("organization_id", org).order("name"),
    supabase.from("service360_departments").select("id,name,business_unit_id").eq("organization_id", org).order("name"),
    ticketId ? supabase.from("service360_tickets").select("*").eq("organization_id", org).eq("id", ticketId).maybeSingle() : null,
    ticketId ? supabase.from("service360_notes").select("id,body,created_at").eq("organization_id", org)
      .eq("ticket_id", ticketId).order("created_at", { ascending: false }).order("id").limit(50) : null,
    ticketId && canSupervise ? supabase.from("service360_audit").select("id,entity,action,created_at,changes")
      .eq("organization_id", org).eq("ticket_id", ticketId).order("id", { ascending: false }).limit(50) : null,
    canConfigure ? supabase.from("service360_staff").select("user_id,role").eq("organization_id", org) : null,
    canConfigure ? supabase.from("organization_memberships").select("user_id,display_name")
      .eq("organization_id", org).eq("active", true).order("display_name").limit(500) : null,
    ticketId && canSupervise ? supabase.rpc("service360_assignment_options", { p_org: org }) : null,
    supabase.rpc("service360_queue_summary", { p_org: org }),
    canConfigure ? supabase.from("service360_sla_rules").select("priority,resolution_minutes").eq("organization_id", org) : null,
    canConfigure ? supabase.from("service360_sla_calendars").select("time_zone,days,opens_minute,closes_minute")
      .eq("organization_id", org).maybeSingle() : null,
    canConfigure ? supabase.from("service360_sla_closures").select("closed_on,opens_minute,closes_minute").eq("organization_id", org)
      .gte("closed_on", new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)).order("closed_on").limit(30) : null,
    supabase.from("service360_external_channels").select("id,name,brand_id,active,web_kind,phone_enabled,web_embed_origins").eq("organization_id", org).order("name"),
    ticketId ? supabase.from("service360_inbound_messages").select("event_id,subject,body,received_at")
      .eq("organization_id", org).eq("ticket_id", ticketId).order("received_at", { ascending: false }).order("event_id").limit(50) : null,
    ticketId ? supabase.from("service360_outbound_messages").select("id,body,created_at,state,whatsapp_state,resend_state")
      .eq("organization_id", org).eq("ticket_id", ticketId).order("created_at", { ascending: false }).order("id").limit(50) : null,
    ticketId && canWrite ? supabase.from("service360_customer_tickets").select("customer_id")
      .eq("organization_id", org).eq("ticket_id", ticketId).maybeSingle() : null,
    ticketId && canSupervise ? supabase.from("service360_quality_reviews")
      .select("clarity,resolution,protocol,score,ticket_revision,reviewer_id,clarity_weight,resolution_weight,protocol_weight,weight_revision,criteria")
      .eq("organization_id", org).eq("ticket_id", ticketId).eq("rubric_version", 1).maybeSingle() : null,
    canConfigure || (ticketId && canSupervise) ? supabase.from("service360_quality_weights")
      .select("clarity_weight,resolution_weight,protocol_weight,revision,criteria").eq("organization_id", org).maybeSingle() : null,
    ticketId && canSupervise ? supabase.rpc("service360_ticket_documents", { p_org: org, p_ticket: ticketId }) : null,
    ticketId && canSupervise ? supabase.from("service360_training_assignments").select("criterion,assignee_id,completed_at")
      .eq("organization_id", org).eq("ticket_id", ticketId).eq("rubric_version", 1) : null,
    ticketId && canSupervise ? supabase.from("service360_quality_approvals").select("approved_at")
      .eq("organization_id", org).eq("ticket_id", ticketId).eq("rubric_version", 1).maybeSingle() : null,
    ticketId && canWrite && sourceQuery ? supabase.rpc("service360_staff_knowledge", { p_org: org, p_ticket: ticketId, p_query: sourceQuery }) : null,
    ticketId ? supabase.from("service360_calls").select("id,direction,outcome,duration_seconds,created_at,source")
      .eq("organization_id", org).eq("ticket_id", ticketId).order("created_at", { ascending: false }).order("id").limit(50) : null,
    ticketId ? supabase.from("service360_ticket_duplicates").select("canonical_id")
      .eq("organization_id", org).eq("ticket_id", ticketId).maybeSingle() : null,
    ticketId ? supabase.from("service360_ticket_duplicates").select("ticket_id")
      .eq("organization_id", org).eq("canonical_id", ticketId).order("ticket_id").limit(50) : null,
    ticketId && canSupervise ? supabase.rpc("service360_duplicate_suggestions", { p_org: org, p_ticket: ticketId }) : null,
  ]);
  if ([tickets, brands, units, departments, selected, notes, audit, staff, members, assignees, summary, slaRules, slaCalendar, slaClosures, channels, inbound, outbound, customerLink, qualityReview, qualityWeights, ticketDocuments, trainingAssignments, qualityApproval, sourceMatches, calls, primaryLink, relatedLinks, duplicateSuggestions].some((result) => result?.error)) {
    throw new Error("SERVICE360_DATA_UNAVAILABLE");
  }
  const calendar = slaCalendar?.data;
  const calendarCopy = SLA_CALENDAR_COPY[language];
  const weekday = new Intl.DateTimeFormat(language, { weekday: "long", timeZone: "UTC" });
  const clock = (minutes: number) => new Date(minutes * 60_000).toISOString().slice(11, 16);
  const weights = qualityWeights?.data ?? DEFAULT_QUALITY_WEIGHTS;
  const weightCopy = QUALITY_WEIGHT_COPY[language];
  const ticket = selected?.data;
  const requestHeaders = await headers();
  const retention = canConfigure ? await supabase.from("service360_attachment_retention").select("retention_days")
    .eq("organization_id", org).maybeSingle() : null;
  const appOrigin = (() => {
    try { return new URL(process.env.NEXT_PUBLIC_APP_URL ?? "").origin; } catch { return `https://${requestHeaders.get("host") ?? "localhost"}`; }
  })();
  const attachmentRows = ticket?.external_channel_id
    ? await supabase.rpc("service360_list_inbound_attachments", { p_org: org, p_ticket: ticket.id }) : null;
  const attachmentsByEvent = new Map<string, { channel_id: string; event_id: string; attachment_id: string; filename: string; bytes: number }[]>();
  for (const row of (attachmentRows?.error ? [] : attachmentRows?.data ?? []) as { channel_id: string; event_id: string; attachment_id: string; filename: string; bytes: number }[])
    attachmentsByEvent.set(row.event_id, [...(attachmentsByEvent.get(row.event_id) ?? []), row]);
  const attachmentCopy = ATTACHMENTS_COPY[language];
  // Local, deterministic triage over the latest customer text; nothing is sent out or stored.
  const triage = ticket ? analyzeTicket({ subject: ticket.subject, body: ticket.external_channel_id
    ? (inbound?.data ?? []).slice(0, 5).map((message) => message.body).join("\n") : ticket.description }) : null;
  const triageCopy = NARA_TRIAGE_COPY[language];
  // Assisted QA over replies the provider accepted or that are still queued; failed sends are excluded.
  const qaSuggestion = ticket && canSupervise ? suggestQualityScores({
    customer: { subject: ticket.subject, body: ticket.description },
    replies: (outbound?.data ?? []).filter((message) => message.state !== "failed").map((message) => message.body).reverse(),
    status: ticket.status,
  }) : null;
  const qaCopy = NARA_QA_COPY[language];
  const selectedRoutingLanguage: unknown = ticket?.routing_language;
  const ticketLanguage = isOption(LOCALES, selectedRoutingLanguage) ? selectedRoutingLanguage : null;
  const activeChannel = channels.data?.some((item) => item.id === ticket?.external_channel_id && item.active && !item.phone_enabled);
  const channelNames = new Map(channels.data?.map(({ id, name }) => [id, name]));
  const unitNames = new Map(units.data?.map((unit) => [unit.id, unit.name]));
  const departmentLabels = new Map(departments.data?.map((item) =>
    [item.id, [unitNames.get(item.business_unit_id), item.name].filter(Boolean).join(" · ")]));
  const counts = summary.data;
  const operationCards = counts ? [
    { label: t.backlog, count: counts.backlog },
    { label: t.unassigned, count: counts.unassigned },
    { label: t.urgentBacklog, count: counts.urgent },
    { label: t.myBacklog, count: counts.mine },
    { label: t.slaAlerts, count: counts.sla_alerts, href: canSupervise ? `${route}/sla-alerts?lang=${language}` : null },
  ] : [];
  const availableAssignees: { user_id: string; display_name: string }[] = assignees?.data ?? [];
  const staleAssignee = ticket?.assigned_to && !availableAssignees.some((member) => member.user_id === ticket.assigned_to);
  const review = qualityReview?.data;
  const currentCriteria: QualityCriterionText = weights.criteria ?? {};
  const reviewedCriteria: QualityCriterionText = review?.criteria ?? {};
  const training = review ? qualityTrainingRecommendations(review) : [];
  const roster = new Map(staff?.data?.map(({ user_id, role }) => [user_id, role]));
  const result = isOption(RESULTS, query.result) ? query.result : null;

  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <header className={styles.heading}>
      <h1 translate="no">Garciloga Service 360°</h1>
      <div className={styles.fields}>
        {canWrite && <Link href={customerHref}>{customerCopy.title}</Link>}
        {canWrite && <Link href={`${route}/training?lang=${language}`}>{trainingCopy.title}</Link>}
        {canSupervise && <Link href={`${route}/routing?lang=${language}`}>{routingCopy.title}</Link>}
        {canConfigure && <Link href={`${route}/knowledge?lang=${language}`}>{KNOWLEDGE_COPY[language].title}</Link>}
        {canSupervise && <Link href={`${route}/indicators?lang=${language}`}>{METRICS_COPY[language].title}</Link>}
        {canSupervise && <Link href={`${route}/automations?lang=${language}`}>{AUTOMATIONS_COPY[language].title}</Link>}
      </div>
      <nav aria-label={t.language} className={styles.languages}>
        {LOCALES.map((key) => <Link key={key} href={href({ lang: key })} hrefLang={key}
          aria-current={language === key ? "true" : undefined}>{LANGUAGES[key]}</Link>)}
      </nav>
    </header>
    {result && <p className={styles.feedback} role={result === "saved" || result === "queued" ? "status" : "alert"}>{t[result]}</p>}
    {operationCards.length > 0 && <section aria-labelledby="service360-operations">
      <h2 id="service360-operations">{t.operations}</h2>
      <dl className={styles.metricGrid}>
        {operationCards.map(({ label, count, href }) =>
          <div className={styles.panel} key={label}><dt>{href ? <Link href={href}>{label}</Link> : label}</dt><dd>{count}</dd></div>)}
      </dl>
    </section>}
    <div className={styles.layout}>
      <section className={styles.panel} aria-labelledby="service360-inbox">
        <h2 id="service360-inbox">{t.queue}</h2>
        <form className={styles.form} action={route}>
          <input name="lang" type="hidden" value={language} />
          <label>{t.search}<input name="q" type="search" defaultValue={q} maxLength={120} /></label>
          <div className={styles.fields}>
            <label>{t.status}<select name="status" defaultValue={status}>
              <option value="">{t.all}</option>
              {STATUS.map((item) => <option key={item} value={item}>{t[item]}</option>)}
            </select></label>
            <label>{t.priority}<select name="priority" defaultValue={priority}>
              <option value="">{t.all}</option>
              {PRIORITY.map((item) => <option key={item} value={item}>{t[item]}</option>)}
            </select></label>
            <label>{categories.label}<select name="category" defaultValue={category}>
              <option value="">{t.all}</option>
              {TICKET_CATEGORIES.map((item) => <option key={item} value={item}>{categories[item]}</option>)}
            </select></label>
          </div>
          <div className={styles.fields}>
            <label>{t.department}<select name="department" defaultValue={department}>
              <option value="">{t.all}</option>
              {[...departmentLabels].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            <label>{t.assignment}<select name="assignment" defaultValue={assignment}>
              <option value="">{t.all}</option>
              <option value="unassigned">{t.unassigned}</option>
              <option value="mine">{t.assignedToMe}</option>
            </select></label>
          </div>
          <label>{t.channel}<select name="channel" defaultValue={channel}>
            <option value="">{t.all}</option>
            <option value="manual">{t.manual}</option>
            {channels.data?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <button type="submit">{t.filter}</button>
        </form>
        {tickets.data?.length ? <ul className={styles.tickets}>
          {tickets.data.slice(0, PAGE_SIZE).map((item) => <li key={item.id}>
            <Link href={href({ ticket: item.id })} aria-current={ticketId === item.id ? "true" : undefined}>
              <strong>{item.subject}</strong>
              <span>{isOption(STATUS, item.status) && t[item.status]} · {isOption(PRIORITY, item.priority) && t[item.priority]} · {channelNames.get(item.external_channel_id) ?? t.manual}</span>
            </Link>
          </li>)}
        </ul> : <p>{t.empty}</p>}
        <nav className={styles.fields}>
          {page > 1 && <Link href={href({ page: String(page - 1), ticket: "" })}>{t.previous}</Link>}
          {(tickets.data?.length ?? 0) > PAGE_SIZE && <Link href={href({ page: String(page + 1), ticket: "" })}>{t.next}</Link>}
        </nav>
      </section>

      <div className={styles.column}>
        {ticketId && !ticket && <p role="alert">{t.unavailable}</p>}
        {ticket && <section className={styles.panel} aria-label={t.details}>
          <h2>{ticket.subject}</h2>
          {canWrite && <p><Link href={`${customerHref}&ticket=${ticket.id}${customerLink?.data ? "&customer=" + customerLink.data.customer_id : ""}`}>
            {customerLink?.data ? customerCopy.linked : customerCopy.link}
          </Link></p>}
          <p>{[brands.data?.find((item) => item.id === ticket.brand_id)?.name, departmentLabels.get(ticket.department_id)]
            .filter(Boolean).join(" · ") || t.noBrand}</p>
          {ticket.external_channel_id ? <section aria-label={t.inbound}>
            <h3>{t.inbound} · {channelNames.get(ticket.external_channel_id)}</h3>
            <ul>
              {inbound?.data?.map((message) => <li key={message.event_id}>
                <time dateTime={message.received_at}>{date.format(new Date(message.received_at))}</time>
                <p className={styles.content}>{message.body === ATTACHMENT_ONLY_BODY ? attachmentCopy.onlyFile : message.body}</p>
                {attachmentsByEvent.get(message.event_id)?.length ? <section aria-label={attachmentCopy.title}>
                  <h4>{attachmentCopy.title}</h4>
                  <ul>{attachmentsByEvent.get(message.event_id)?.map((file) => <li key={file.attachment_id}>
                    <a href={`/service-360/${org}/attachments/${file.attachment_id}?${new URLSearchParams({ ticket: ticket.id, channel: file.channel_id, event: file.event_id })}`}
                      download>{attachmentCopy.download} · {file.filename}</a> <span>{`(${Math.max(1, Math.round(file.bytes / 1024))} KiB)`}</span>
                  </li>)}</ul>
                </section> : null}
              </li>)}
            </ul>
          </section> : <p className={styles.content}>{ticket.description}</p>}
          {ticket.external_channel_id && <section aria-label={t.outbound}>
            <h3>{t.outbound}</h3>
            {outbound?.data?.length ? <ul>
              {outbound.data.map((message) => <li key={message.id}>
                <time dateTime={message.created_at}>{date.format(new Date(message.created_at))}</time>
                {isOption(DELIVERY_STATES, message.state) && <span> · {t.deliveryState[message.state]}</span>}
                {isOption(WHATSAPP_STATES, message.whatsapp_state) && <span> · {t.whatsappState[message.whatsapp_state]}</span>}
                {isOption(RESEND_STATES, message.resend_state) && <span> · {t.resendState[message.resend_state]}</span>}
                <p className={styles.content}>{message.body}</p>
              </li>)}
            </ul> : <p>{t.noOutbound}</p>}
            {canWrite && activeChannel && <NaraReply key={ticket.id} org={org} ticket={ticket.id} language={language}
              queue={queueExternalReply.bind(null, org, language, ticket.id, randomUUID())} />}
          </section>}
          {triage && canWrite && <section aria-label={triageCopy.title}>
            <h3>{triageCopy.title}</h3>
            <p>{triageCopy.note}</p>
            <dl>
              <dt>{triageCopy.intent}</dt><dd>{triage.intent ? triageCopy.intents[triage.intent] : triageCopy.unknown}</dd>
              <dt>{triageCopy.urgency}</dt><dd>{t[triage.urgency]}{triage.urgency !== ticket.priority && <> · {triageCopy.differs}</>}</dd>
              <dt>{triageCopy.sentiment}</dt><dd>{triageCopy.sentiments[triage.sentiment]}</dd>
              <dt>{triageCopy.language}</dt><dd>{triage.language ? triageCopy.languages[triage.language] : triageCopy.unknown}</dd>
              {triage.summary.length > 0 && <><dt>{triageCopy.summary}</dt><dd>{triage.summary.map((line, index) => <p key={index} className={styles.content}>{line}</p>)}</dd></>}
            </dl>
          </section>}
          <PhoneHistory language={language} calls={(calls?.data ?? []) as CallEntry[]} date={date}
            record={canWrite ? recordTicketCall.bind(null, org, language, ticket.id, randomUUID()) : undefined} />
          {ticket.resolution_due_at && <p>{t.dueBy} <time dateTime={ticket.resolution_due_at}>
            {date.format(new Date(ticket.resolution_due_at))}
          </time></p>}
          {canWrite && <form className={styles.form} action={updateTicket.bind(null, org, language, ticket.id, ticket.revision)}>
            <div className={styles.fields}>
              <label>{t.status}<select name="status" defaultValue={ticket.status}>
                {STATUS.map((item) => <option key={item} value={item}>{t[item]}</option>)}
              </select></label>
              <label>{t.priority}<select name="priority" defaultValue={ticket.priority}>
                {PRIORITY.map((item) => <option key={item} value={item}>{t[item]}</option>)}
              </select></label>
            </div>
            <label>{categories.label}<select name="category" defaultValue={ticket.category ?? ""}>
              <option value="">{categories.none}</option>
              {TICKET_CATEGORIES.map((item) => <option key={item} value={item}>{categories[item]}</option>)}
            </select></label>
            <button type="submit">{t.save}</button>
          </form>}
          {canSupervise && (customerLink?.data || (ticketDocuments?.data?.length ?? 0) > 0) && <section aria-label={documentCopy.title}>
            <h3>{documentCopy.title}</h3>
            {customerLink?.data && <form className={styles.form} action={sharePortalDocument.bind(null, org, language, ticket.id, customerLink.data.customer_id, randomUUID())}>
              <label>{documentCopy.file}<input type="file" name="document" accept="application/pdf,.pdf" required /></label>
              <button type="submit">{documentCopy.share}</button>
            </form>}
            <ul>{ticketDocuments?.data?.map((item: { id: string; filename: string }) => <li key={item.id}>
              <form className={styles.fields} action={removePortalDocument.bind(null, org, language, ticket.id, item.id)}>
                <span>{item.filename}</span><button type="submit">{documentCopy.remove}</button>
              </form>
            </li>)}</ul>
          </section>}
          {canWrite && <details open={Boolean(sourceQuery)}>
            <summary>{sources.title}</summary>
            <form className={styles.fields} action={`${route}#ticket-sources`} method="get" id="ticket-sources">
              <input type="hidden" name="lang" value={language} />
              <input type="hidden" name="ticket" value={ticket.id} />
              <label>{sources.search}<input type="search" required name="source" maxLength={120} defaultValue={sourceQuery} /></label>
              <button type="submit">{t.filter}</button>
            </form>
            {sourceMatches?.data?.map((item: { article_id: string; title: string; body: string }) =>
              <details key={item.article_id}><summary>{item.title}</summary><p className={styles.content}>{item.body}</p></details>)}
            {sourceMatches && sourceMatches.data?.length === 0 && <p role="status">{sources.empty}</p>}
          </details>}
          <details>
            <summary>{duplicates.title}</summary>
            <p>{duplicates.reference} · <code>{ticket.id}</code></p>
            {primaryLink?.data && <p>{duplicates.canonical} · <Link href={href({ ticket: primaryLink.data.canonical_id })}>{primaryLink.data.canonical_id}</Link></p>}
            {!!relatedLinks?.data?.length && <>
              <p>{duplicates.related}</p>
              <ul>{relatedLinks.data.map((item) => <li key={item.ticket_id}><Link href={href({ ticket: item.ticket_id })}>{item.ticket_id}</Link></li>)}</ul>
            </>}
            {!!duplicateSuggestions?.data?.length && <>
              <p>{duplicates.suggestions}</p>
              <ul>{duplicateSuggestions.data.map((item: { ticket_id: string; subject: string }) =>
                <li key={item.ticket_id}><Link href={href({ ticket: item.ticket_id })}>{item.subject} · {item.ticket_id}</Link></li>)}</ul>
            </>}
            {canSupervise && !relatedLinks?.data?.length && <>
              <form className={styles.form} action={setDuplicateTicket.bind(null, org, language, ticket.id, primaryLink?.data?.canonical_id ?? null)}>
                <label>{duplicates.canonical}<input name="canonical" required maxLength={36} defaultValue={primaryLink?.data?.canonical_id} /></label>
                <button type="submit">{duplicates.link}</button>
              </form>
              {primaryLink?.data && <form action={setDuplicateTicket.bind(null, org, language, ticket.id, primaryLink.data.canonical_id)}>
                <input type="hidden" name="canonical" value="" />
                <button type="submit">{duplicates.unlink}</button>
              </form>}
            </>}
          </details>
          {canSupervise && (review || ticket.status === "resolved" || ticket.status === "closed") && <section>
            <h3>{quality.title}</h3>
            <p>{quality.rubric}</p>
            {review ? <>
              <p>{quality.saved} · {review.score}/100</p>
              <p>{qualityApproval?.data ? quality.approved : quality.awaitingApproval}</p>
              {!qualityApproval?.data && review.reviewer_id !== userId && <form action={approveQualityReview.bind(null, org, language, ticket.id)}>
                <button type="submit">{quality.approve}</button>
              </form>}
              <dl>{QUALITY_CRITERIA.map((key) =>
                <div key={key}>
                  <dt>{reviewedCriteria[key]?.label || quality[key]}</dt>
                  <dd>{review[key]}/4 · {review[`${key}_weight`]}%
                    {reviewedCriteria[key]?.guidance && <p>{reviewedCriteria[key].guidance}</p>}
                  </dd>
                </div>)}</dl>
              {training.length > 0 && <section aria-labelledby="quality-training">
                <h4 id="quality-training">{quality.training}</h4>
                <p>{quality.rubric} · {quality.ticketRevision} {review.ticket_revision}</p>
                <ul>{training.map(({ criterion, href }) => {
                  const assignment = trainingAssignments?.data?.find((item) =>
                    item.criterion === criterion && item.assignee_id === ticket.assigned_to);
                  return <li key={criterion}>
                    <Link href={href} prefetch={false}>{quality.practice[criterion]}</Link> · {review[criterion]}/4
                    {assignment ? <p>{assignment.completed_at ? trainingCopy.completed : trainingCopy.pending}</p>
                      : ticket.assigned_to && !staleAssignee && <form action={assignQualityTraining.bind(null, org, language, ticket.id, criterion, ticket.assigned_to)}>
                        <button type="submit">{trainingCopy.assign}</button>
                      </form>}
                  </li>;
                })}</ul>
              </section>}
            </> : <form className={styles.form} action={recordQualityReview.bind(null, org, language, ticket.id, ticket.revision, weights.revision)}>
              <p>{quality.scale}</p>
              <aside aria-label={qaCopy.title}>
                <h4>{qaCopy.title}</h4>
                {qaSuggestion ? <>
                  <p>{qaCopy.note}</p>
                  <dl>{QUALITY_CRITERIA.map((key) => <div key={key}>
                    <dt>{currentCriteria[key]?.label || quality[key]} · {qaSuggestion[key].score}/4</dt>
                    <dd>{qaSuggestion[key].reasons.map((reason) => qaCopy.reasons[reason]).join(" · ")}</dd>
                  </div>)}</dl>
                </> : <p>{qaCopy.noReply}</p>}
              </aside>
              <div className={styles.fields}>{QUALITY_CRITERIA.map((key) =>
                <label key={key}>{currentCriteria[key]?.label || quality[key]} · {weights[`${key}_weight`]}%
                  {currentCriteria[key]?.guidance && <span>{currentCriteria[key].guidance}</span>}
                  <select required name={key} defaultValue="">
                    <option disabled value="">—</option>
                    {[0, 1, 2, 3, 4].map((score) => <option key={score} value={score}>{score}</option>)}
                  </select>
                </label>)}</div>
              <button type="submit">{quality.save}</button>
            </form>}
          </section>}
          {ticketLanguage && <p>{routingCopy.routingLanguage} · {LANGUAGES[ticketLanguage]}</p>}
          {canSupervise && !ticket.assigned_to && (ticket.status === "open" || ticket.status === "pending") && <details>
            <summary>{routingCopy.ticketEligibility}</summary>
            <form className={styles.form} action={setTicketEligibility.bind(null, org, language, ticket.id, ticket.revision)}>
              <label>{t.department}<select name="department" defaultValue={ticket.department_id ?? ""}>
                <option value="">{routingCopy.anyDepartment}</option>
                {[...departmentLabels].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select></label>
              <label>{routingCopy.routingLanguage}<select name="routingLanguage" defaultValue={ticketLanguage ?? ""}>
                <option value="">{routingCopy.useDefault}</option>
                {LOCALES.map((code) => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
              </select></label>
              <button type="submit">{t.save}</button>
            </form>
          </details>}
          {canSupervise && <form className={styles.form} action={assignTicket.bind(null, org, language, ticket.id, ticket.revision)}>
            <label>{t.assignee}<select name="assignee" defaultValue={ticket.assigned_to ?? ""}>
              <option value="">{t.unassigned}</option>
              {staleAssignee && <option value={ticket.assigned_to} disabled>{t.unavailableAssignee}</option>}
              {availableAssignees.map((member) => <option key={member.user_id} value={member.user_id}>{member.display_name}</option>)}
            </select></label>
            <button type="submit">{t.assign}</button>
          </form>}
          <h3>{t.notes}</h3>
          {canWrite && <form className={styles.form} action={addNote.bind(null, org, language, ticket.id)}>
            <label>{t.note}<textarea name="note" required maxLength={4000} rows={3} /></label>
            <button type="submit">{t.addNote}</button>
          </form>}
          {notes?.data?.length ? <ul className={styles.history}>
            {notes.data.map((note) => <li key={note.id}>
              <time dateTime={note.created_at}>{date.format(new Date(note.created_at))}</time>
              <p className={styles.content}>{note.body}</p>
            </li>)}
          </ul> : <p>{t.noNotes}</p>}
          {audit && <details>
            <summary>{t.audit}</summary>
            {audit.data?.length ? <ul className={styles.history}>
              {audit.data.map((event) => {
                const changedStatus = event.changes?.status?.after;
                const changedPriority = event.changes?.priority?.after;
                const changedCategory: unknown = event.changes?.category?.after;
                const alertKind: unknown = event.entity === "service360_sla_alert" ? event.changes?.kind : null;
                return <li key={event.id}>
                  <time dateTime={event.created_at}>{date.format(new Date(event.created_at))}</time>
                  <p>{event.entity === "service360_automation_run" ? (event.changes?.action === "review"
                    ? AUTOMATIONS_COPY[language].review : AUTOMATIONS_COPY[language].set_priority)
                    : event.entity === "service360_sla_escalation" ? `${t.slaAlerts} · ${SLA_ALERTS_COPY[language].escalated}`
                    : isOption(SLA_ALERT_KINDS, alertKind) ? `${t.slaAlerts} · ${SLA_ALERTS_COPY[language][alertKind]}`
                    : event.entity === "service360_portal_documents" ? (event.action === "DELETE" ? documentCopy.remove : documentCopy.share)
                    : event.entity === "service360_training_assignments" ? (event.action === "INSERT" ? trainingCopy.assign : trainingCopy.completed)
                    : event.entity === "service360_ticket_duplicates" ? (event.action === "DELETE" ? duplicates.unlink : duplicates.link)
                    : event.entity === "service360_quality_approvals" ? quality.approved
                    : event.entity === "service360_quality_reviews" ? quality.saved
                    : event.entity === "service360_notes" ? t.noteAdded
                    : event.action === "INSERT" ? t.ticketCreated : t.ticketUpdated}</p>
                  {isOption(STATUS, changedStatus) && <span>{t.status} · {t[changedStatus]} </span>}
                  {(isOption(TICKET_CATEGORIES, changedCategory) || changedCategory === null) &&
                    <span>{categories.label} · {changedCategory === null ? categories.none : categories[changedCategory]} </span>}
                  {isOption(PRIORITY, changedPriority) && <span>{t.priority} · {t[changedPriority]} </span>}
                  {event.changes?.assigned_to && event.action === "UPDATE" && <span>
                    {t.assignee} · {event.changes.assigned_to.after
                      ? availableAssignees.find((member) => member.user_id === event.changes.assigned_to.after)?.display_name ?? t.unavailableAssignee
                      : t.unassigned}
                  </span>}
                </li>;
              })}
            </ul> : <p>{t.noAudit}</p>}
          </details>}
        </section>}
        {canWrite && <section className={styles.panel}>
          <h2>{t.create}</h2>
          <form className={styles.form} action={createTicket.bind(null, org, language)}>
            <label>{t.subject}<input name="subject" required maxLength={200} /></label>
            <label>{t.description}<textarea name="description" required maxLength={8000} rows={4} /></label>
            <div className={styles.fields}>
              <label>{t.brand}<select name="brand">
                <option value="">{t.noBrand}</option>
                {brands.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></label>
              <label>{t.priority}<select name="priority" defaultValue="normal">
                {PRIORITY.map((item) => <option key={item} value={item}>{t[item]}</option>)}
              </select></label>
            </div>
            <label>{t.department}<select name="department">
              <option value="">{t.noDepartment}</option>
              {[...departmentLabels].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            <label>{routingCopy.routingLanguage}<select name="routingLanguage" defaultValue="">
              <option value="">{routingCopy.useDefault}</option>
              {LOCALES.map((code) => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
            </select></label>
            <button type="submit">{t.create}</button>
          </form>
        </section>}
        {canConfigure && <details className={styles.panel}>
          <summary>{t.settings}</summary>
          {([["brand", t.brand, t.addBrand], ["unit", t.unit, t.addUnit], ["department", t.department, t.addDepartment]] as const)
            .map(([kind, heading, label]) => <section key={kind}>
              <h3>{heading}</h3>
              <form className={styles.form} action={createStructure.bind(null, org, language)}>
                <input name="kind" type="hidden" value={kind} />
                {kind === "department" && <label>{t.unit}<select name="unit" required defaultValue="">
                  <option value="" disabled>{t.unit}</option>
                  {units.data?.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
                </select></label>}
                <label>{t.name}<input name="name" required maxLength={120} /></label>
                <button type="submit">{label}</button>
              </form>
            </section>)}
          {!!brands.data?.length && <section aria-label={brandTheme.title}>
            <h3>{brandTheme.title}</h3>
            {brands.data.map((brand) => <form key={brand.id} className={styles.fields} action={setWebBrandTheme.bind(null, org, language, brand.id)}>
              <label>{brandTheme.palette} · {brand.name}
                <select name="theme" defaultValue={brand.web_theme}>
                  {WEB_THEMES.map((theme) => <option key={theme} value={theme}>{brandTheme[theme]}</option>)}
                </select>
              </label>
              <button type="submit">{t.save}</button>
            </form>)}
          </section>}
          <ExternalSettings organizationId={org} language={language} copy={t}
            brands={brands.data ?? []} channels={channels.data ?? []} appOrigin={appOrigin}
            retentionDays={retention?.data?.retention_days ?? null} />
          <h3>{t.sla}</h3>
          {Boolean(slaRules?.data?.length) && <ul>
            {slaRules?.data?.map((rule) => isOption(PRIORITY, rule.priority)
              ? <li key={rule.priority}>
                <form className={styles.fields} action={removeResolutionSla.bind(null, org, language, rule.priority)}>
                  <span>{t[rule.priority]} · {new Intl.NumberFormat(language, { style: "unit", unit: "minute", unitDisplay: "short" }).format(rule.resolution_minutes)}</span>
                  <button type="submit" aria-label={`${t.removeSla} · ${t[rule.priority]}`}>{t.removeSla}</button>
                </form>
              </li> : null)}
          </ul>}
          <form className={styles.form} action={setResolutionSla.bind(null, org, language)}>
            <div className={styles.fields}>
              <label>{t.priority}<select name="priority" defaultValue="normal">
                {PRIORITY.map((item) => <option key={item} value={item}>{t[item]}</option>)}
              </select></label>
              <label>{t.slaMinutes}<input name="minutes" type="number" required min={1} max={43200} step={1} /></label>
            </div>
            <button type="submit">{t.saveSla}</button>
          </form>
          <h3>{calendarCopy.title}</h3>
          <p>{calendar ? calendarCopy.active : calendarCopy.inactive}</p>
          <form className={styles.form} action={saveSlaCalendar.bind(null, org, language, false)}>
            <label>{calendarCopy.zone}<input name="zone" required maxLength={64} defaultValue={calendar?.time_zone ?? "UTC"} /></label>
            <fieldset>
              <legend>{calendarCopy.days}</legend>
              <div className={styles.fields}>{Array.from({ length: 7 }, (_, day) => (
                <label key={day}>
                  <input type="checkbox" name="day" value={day} defaultChecked={Boolean((calendar?.days ?? 31) & (1 << day))} />
                  {weekday.format(new Date(Date.UTC(2024, 0, 1 + day)))}
                </label>
              ))}</div>
            </fieldset>
            <p>{calendarCopy.interval}</p>
            <div className={styles.fields}>
              <label>{calendarCopy.opens}<input type="time" name="opens" required defaultValue={clock(calendar?.opens_minute ?? 540)} /></label>
              <label>{calendarCopy.closes}<input type="time" name="closes" required defaultValue={clock(calendar?.closes_minute ?? 1020)} /></label>
            </div>
            <button type="submit">{calendarCopy.save}</button>
          </form>
          {calendar && <form action={saveSlaCalendar.bind(null, org, language, true)}>
            <button type="submit">{calendarCopy.remove}</button>
          </form>}
          {calendar && <section>
            <h4>{calendarCopy.closures}</h4>
            <p>{calendarCopy.closuresHelp}</p>
            <form className={styles.fields} action={setSlaException.bind(null, org, language, "closed")}>
              <label>{calendarCopy.closureDate}<input type="date" name="closedOn" required /></label>
              <button type="submit">{calendarCopy.addClosure}</button>
              <button type="submit" formAction={setSlaException.bind(null, org, language, "remove")}>{calendarCopy.removeClosure}</button>
            </form>
            <form className={styles.fields} action={setSlaException.bind(null, org, language, "hours")}>
              <label>{calendarCopy.specialDate}<input type="date" name="closedOn" required /></label>
              <label>{calendarCopy.opens}<input type="time" name="opens" required /></label>
              <label>{calendarCopy.closes}<input type="time" name="closes" required /></label>
              <button type="submit">{calendarCopy.saveSpecial}</button>
            </form>
            {!!slaClosures?.data?.length && <ul>
              {slaClosures.data.map(({ closed_on, opens_minute, closes_minute }: {
                closed_on: string; opens_minute: number | null; closes_minute: number | null;
              }) => (
                <li key={closed_on}>
                  <time dateTime={closed_on}>{closed_on}</time>{" · "}
                  {opens_minute !== null && closes_minute !== null
                    ? `${clock(opens_minute)}–${clock(closes_minute)}` : calendarCopy.allDayClosed}
                </li>
              ))}
            </ul>}
          </section>}
          <h3>{weightCopy.title}</h3>
          <p>{weightCopy.instructions}</p>
          <form className={styles.form} action={saveQualityForm.bind(null, org, language, weights.revision)}>
            {QUALITY_CRITERIA.map((key) => (
              <fieldset key={key}>
                <legend>{quality[key]}</legend>
                <div className={styles.fields}>
                  <label>%<input name={key} type="number" min={1} max={98} step={1} defaultValue={weights[`${key}_weight`]} required /></label>
                  <label>{weightCopy.label}<input name={`${key}Label`} maxLength={60} defaultValue={currentCriteria[key]?.label} /></label>
                  <label>{weightCopy.guidance}<input name={`${key}Guidance`} maxLength={240} defaultValue={currentCriteria[key]?.guidance} /></label>
                </div>
              </fieldset>
            ))}
            <button type="submit">{weightCopy.save}</button>
          </form>
          <h3>{t.staff}</h3>
          <form className={styles.form} action={setStaff.bind(null, org, language)}>
            <label>{t.member}<select name="user" required defaultValue="">
              <option value="" disabled>{t.member}</option>
              {members?.data?.map((member) => {
                const role = roster.get(member.user_id);
                return <option key={member.user_id} value={member.user_id}>
                  {member.display_name}{isOption(STAFF_ROLE, role) ? ` · ${t[role]}` : ""}
                </option>;
              })}
            </select></label>
            <label>{t.role}<select name="role" defaultValue="agent">
              {STAFF_ROLE.map((item) => <option key={item} value={item}>{t[item]}</option>)}
              <option value="remove">{t.remove}</option>
            </select></label>
            <button type="submit">{t.apply}</button>
          </form>
        </details>}
      </div>
    </div>
  </main>;
}
