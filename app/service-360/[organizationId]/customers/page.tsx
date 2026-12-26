import Link from "next/link";
import { PORTAL_COPY } from "../../../../lib/service360/portal-copy";
import { SATISFACTION_COPY } from "../../../../lib/service360/satisfaction-copy";
import { COPY } from "../../../../lib/service360/copy";
import { CUSTOMER_COPY } from "../../../../lib/service360/customer-copy";
import { COMMITMENT_STATUS, CUSTOMER_CHANNELS, customerRoute } from "../../../../lib/service360/customers";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { isOption, isService360Id, LOCALES, STATUS } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import CustomerFollowUp, { type Commitment } from "./follow-up";
import CustomerSearch from "./search";
import { linkCustomer, saveCustomer, setHarkatSharing, setPortalAccess } from "./actions";

const PAGE_SIZE = 30;
const COMMITMENT_PAGE_SIZE = 15;
const RESULTS = ["saved", "invalid", "duplicate", "conflict", "failed", "rateLimited"] as const;

export default async function CustomersPage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale, canConfigure, canSupervise } = await requireService360(org, "write");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const t = CUSTOMER_COPY[language];
  const common = COPY[language];
  const satisfaction = SATISFACTION_COPY[language];
  const portal = PORTAL_COPY[language];
  const customerId = isService360Id(query.customer) ? query.customer : null;
  const ticketId = isService360Id(query.ticket) ? query.ticket : null;
  const result = isOption(RESULTS, query.result) ? query.result : null;
  const pageNumber = Number(query.page);
  const page = Number.isSafeInteger(pageNumber) && pageNumber > 0 ? Math.min(pageNumber, 10000) : 1;
  const route = customerRoute(org);
  const commitmentStatus = isOption(COMMITMENT_STATUS, query.commitments) ? query.commitments : "pending";
  const rawCommitmentPage = Number(query.commitmentPage);
  const commitmentPage = Number.isSafeInteger(rawCommitmentPage) && rawCommitmentPage > 0 ? Math.min(rawCommitmentPage, 10000) : 1;
  function href(change: Record<string, string | null>) {
    const commitmentFilters = change.customer === undefined
      ? { commitments: commitmentStatus, commitmentPage: String(commitmentPage) } : {};
    const filters = { lang: language, customer: customerId, ticket: ticketId, page: String(page), ...commitmentFilters, ...change };
    return `${route}?${new URLSearchParams(Object.entries(filters).flatMap(([key, value]) => value ? [[key, value]] : []))}`;
  }
  const workspace = `${service360Route(org)}?lang=${language}`;
  const ticketHref = (id: string) => `${workspace}&ticket=${id}`;
  const directory = supabase.from("service360_customers").select("id,display_name,company")
    .eq("organization_id", org).order("display_name").order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const [customers, selected, history, ticketResult, existingLink, sharing, agent, options, commitments, ratingProfile, portalAccess] = await Promise.all([
    directory,
    customerId ? supabase.from("service360_customers").select("id,display_name,company,email,phone,preferred_channel,responsible_agent_id,revision")
      .eq("organization_id", org).eq("id", customerId).maybeSingle() : null,
    customerId ? supabase.rpc("service360_customer_history", { p_org: org, p_customer: customerId }) : null,
    ticketId ? supabase.from("service360_tickets").select("id,subject").eq("organization_id", org).eq("id", ticketId).maybeSingle() : null,
    ticketId ? supabase.from("service360_customer_tickets").select("customer_id").eq("organization_id", org).eq("ticket_id", ticketId).maybeSingle() : null,
    canConfigure ? supabase.from("service360_harkat_sharing").select("enabled").eq("organization_id", org).maybeSingle() : null,
    customerId ? supabase.rpc("service360_customer_responsible", { p_org: org, p_customer: customerId }) : null,
    customerId && canSupervise ? supabase.rpc("service360_assignment_options", { p_org: org }) : null,
    customerId ? supabase.from("service360_customer_commitments").select("id,title,due_on,status,revision")
      .eq("organization_id", org).eq("customer_id", customerId).eq("status", commitmentStatus).order("due_on").order("id")
      .range((commitmentPage - 1) * COMMITMENT_PAGE_SIZE, commitmentPage * COMMITMENT_PAGE_SIZE) : null,
    customerId && canSupervise ? supabase.rpc("service360_customer_satisfaction", { p_org: org, p_customer: customerId }) : null,
    customerId && canSupervise ? supabase.rpc("service360_customer_portal_active", { p_org: org, p_customer: customerId }) : null,
  ]);
  if ([customers, selected, history, ticketResult, existingLink, sharing, agent, options, commitments, ratingProfile, portalAccess].some((value) => value?.error)) {
    throw new Error("SERVICE360_CUSTOMERS_UNAVAILABLE");
  }
  const customer = selected?.data;
  const customerRating: { sample: number; percent: number | null } | null = ratingProfile?.data ?? null;
  const ticket = ticketResult?.data;
  const linked = existingLink?.data?.customer_id ?? null;
  const sharingEnabled = sharing?.data?.enabled === true;
  const date = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" });
  const followUpItems: Commitment[] = commitments?.data ?? [];
  const items: { id: string; subject: string; status: unknown; updated_at: string }[] = history?.data ?? [];
  const preferredLabels = {
    email: t.emailChannel, phone: t.phoneChannel, whatsapp: t.whatsappChannel, web: t.webChannel,
  };
  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <header className={styles.heading}>
      <h1>{t.title}</h1>
      <nav className={styles.fields}><Link href={workspace}>{common.queue}</Link>
        <Link href="/guias/garciloga-service-360-clientes">{t.guide}</Link></nav>
    </header>
    {result && <p className={styles.feedback} role={result === "saved" ? "status" : "alert"}>
      {result === "duplicate" ? t.duplicate : common[result]}
    </p>}
    {ticket && <p>{t.ticket} · <Link href={ticketHref(ticket.id)}>{ticket.subject}</Link></p>}
    {(ticketId && !ticket || customerId && !customer) && <p role="alert">{t.unavailable}</p>}
    <div className={styles.layout}>
      <section className={styles.panel} aria-label={t.directory}>
        <h2>{t.directory}</h2>
        <CustomerSearch org={org} language={language} ticketId={ticket?.id ?? null} />
        <p><Link href={href({ customer: null })}>{t.create}</Link></p>
        {customers.data?.length ? <ul className={styles.tickets}>
          {customers.data.slice(0, PAGE_SIZE).map(({ id, display_name, company }) => <li key={id}>
            <Link href={href({ customer: id })} aria-current={customerId === id ? "true" : undefined}>
              <strong>{display_name}</strong>{company && <span>{company}</span>}
            </Link>
          </li>)}
        </ul> : <p>{t.empty}</p>}
        <nav className={styles.fields}>
          {page > 1 && <Link href={href({ page: String(page - 1) })}>{common.previous}</Link>}
          {(customers.data?.length ?? 0) > PAGE_SIZE && <Link href={href({ page: String(page + 1) })}>{common.next}</Link>}
        </nav>
      </section>
      <div className={styles.column}>
        {(!customerId || customer) && <section className={styles.panel}>
          <h2>{customer ? t.dossier : t.create}</h2>
          {ticket && customer && <form action={linkCustomer.bind(null, org, language, ticket.id,
            linked === customer.id ? null : customer.id, linked)}>
            <button type="submit">{linked === customer.id ? t.unlink : t.link}</button>
          </form>}
          <form key={customer?.id ?? "new"} className={styles.form} action={saveCustomer.bind(null, org, language, customer?.id ?? null, customer?.revision ?? null, ticket?.id ?? null)}>
            <label>{t.name}<input name="name" required maxLength={160} defaultValue={customer?.display_name ?? ""} /></label>
            <label>{t.company}<input name="company" maxLength={160} defaultValue={customer?.company ?? ""} /></label>
            <label>{t.email}<input type="email" name="email" maxLength={254} defaultValue={customer?.email ?? ""} /></label>
            <label>{t.phone}<input type="tel" name="phone" pattern="[+]?[0-9]{7,15}" maxLength={16} defaultValue={customer?.phone ?? ""} /></label>
            <label>{t.preferred}<select name="preferred" defaultValue={customer?.preferred_channel ?? ""}>
              <option value="">{t.none}</option>
              {CUSTOMER_CHANNELS.map((channel) => <option key={channel} value={channel}>{preferredLabels[channel]}</option>)}
            </select></label>
            <button type="submit">{common.save}</button>
          </form>
          {customer && <CustomerFollowUp key={customer.id} org={org} customer={customer.id} revision={customer.revision}
            ticket={ticket?.id ?? null} language={language} agentId={customer.responsible_agent_id}
            agentName={typeof agent?.data === "string" ? agent.data : null} options={canSupervise ? options?.data ?? [] : null}
            commitments={followUpItems} status={commitmentStatus} page={commitmentPage} pageSize={COMMITMENT_PAGE_SIZE} href={href} />}
          {customer && customerRating && customerRating.sample > 0 && customerRating.percent !== null && <p>
            {satisfaction.csat} · {new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 2 }).format(customerRating.percent / 100)}
            {" · "}{satisfaction.sample} {customerRating.sample}
          </p>}
          {customer && canSupervise && <section aria-label={portal.access}>
            <h3>{portal.access}</h3>
            <p>{portalAccess?.data === true ? portal.active : portal.inactive}</p>
            <p>{portal.help}</p>
            <div className={styles.fields}>
              <form action={setPortalAccess.bind(null, org, language, customer.id, customer.revision, true)}>
                <button disabled={!customer.email} type="submit">{portal.enable}</button>
              </form>
              <form action={setPortalAccess.bind(null, org, language, customer.id, customer.revision, false)}>
                <button type="submit">{portal.disable}</button>
              </form>
            </div>
            <Link href="/service-360/portal">{portal.title}</Link>
          </section>}
          {customer && <section aria-label={t.history}>
            <h3>{t.history}</h3>
            {items.length ? <ul className={styles.tickets}>{items.map((item) => <li key={item.id}>
              <Link href={ticketHref(item.id)}><strong>{item.subject}</strong>
                <span>{isOption(STATUS, item.status) && common[item.status]} · {date.format(new Date(item.updated_at))}</span>
              </Link>
            </li>)}</ul> : <p>{t.emptyHistory}</p>}
          </section>}
        </section>}
        {canConfigure && <section className={styles.panel}>
          <h2>{t.sharing}</h2>
          <p>{t.sharingNote}</p>
          <form action={setHarkatSharing.bind(null, org, language, !sharingEnabled)}>
            <button type="submit">{sharingEnabled ? t.disable : t.enable}</button>
          </form>
        </section>}
      </div>
    </div>
  </main>;
}
