import type { Metadata } from "next";
import Link from "next/link";
import { localeContext } from "../../../lib/localization/server";
import { DOCUMENTS_COPY } from "../../../lib/service360/documents-copy";
import { COPY } from "../../../lib/service360/copy";
import { KNOWLEDGE_COPY } from "../../../lib/service360/knowledge-copy";
import { PORTAL_COPY } from "../../../lib/service360/portal-copy";
import { SATISFACTION_COPY } from "../../../lib/service360/satisfaction-copy";
import { ratePortalRequest } from "./actions";
import { isOption, STATUS } from "../../../lib/service360/values";
import styles from "../workspace.module.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type PortalCase = { ticket_id: string; organization_name: string; status: string; created_at: string; brand_name: string | null };

type PortalDocument = { id: string; ticket_id: string; filename: string };
type PortalArticle = { article_id: string; organization_name: string; title: string; body: string };

export default async function Service360Portal({ searchParams }: { searchParams: Promise<{ article?: string | string[]; rating?: string | string[] }> }) {
  const [{ supabase, locale, user }, { article, rating }] = await Promise.all([localeContext(), searchParams]);
  const search = typeof article === "string" ? article.trim().slice(0, 120) : "";
  const t = PORTAL_COPY[locale];
  const common = COPY[locale];
  const satisfaction = SATISFACTION_COPY[locale];
  const ratingResult = isOption(["saved", "invalid"], rating) ? rating : null;
  const documentCopy = DOCUMENTS_COPY[locale];
  const articleCopy = KNOWLEDGE_COPY[locale];

  const help = <section className={styles.panel} aria-labelledby="portal-help">
    <h2 id="portal-help">{t.support}</h2>
    <ul>
      <li><Link href="/guias/garciloga-service-360-portal">{t.portalGuide}</Link></li>
      <li><Link href="/guias/garciloga-service-360-chat-formularios">{t.webGuide}</Link></li>
    </ul>
  </section>;

  if (!user) return <main className={`wrap ${styles.workspace}`} lang={locale}>
    <h1>{t.title}</h1>
    <Link href="/login?next=%2Fservice-360%2Fportal">{{ es: "Inicia sesión", en: "Sign in", pt: "Entrar", fr: "Se connecter" }[locale]}</Link>
    {help}
  </main>;

  const [requests, knowledge, documents, ratings] = await Promise.all([
    supabase.rpc("service360_portal_cases"),
    search ? supabase.rpc("service360_search_portal_articles", { p_query: search }) : supabase.rpc("service360_list_portal_articles"),
    supabase.rpc("service360_portal_documents"),
    supabase.rpc("service360_portal_satisfaction"),
  ]);
  if (requests.error || knowledge.error || documents.error || ratings.error) throw new Error("SERVICE360_PORTAL_UNAVAILABLE");
  const cases: PortalCase[] = requests.data ?? [];
  const filesByTicket = Map.groupBy((documents.data ?? []) as PortalDocument[], (file) => file.ticket_id);
  const articles: PortalArticle[] = knowledge.data ?? [];
  const scores = new Map<string, number | null>((ratings.data ?? []).map((item: {ticket_id: string; score: number | null}) => [item.ticket_id, item.score]));
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  return <main className={`wrap ${styles.workspace}`} lang={locale}>
    <h1>{t.title}</h1>
    {ratingResult && <p role="status">{satisfaction[ratingResult]}</p>}
    {cases.length ? <section className={styles.panel} aria-label={t.latest}>
      <p>{t.latest}</p>
      <ul className={styles.history}>{cases.map((item) => <li key={item.ticket_id}>
        <strong>{item.organization_name}</strong>
        {item.brand_name && <p>{common.brand} · {item.brand_name}</p>}
        <p>{t.reference} · {item.ticket_id}</p>
        {isOption(STATUS, item.status) && <p>{common.status} · {common[item.status]}</p>}
        <time dateTime={item.created_at}>{date.format(new Date(item.created_at))}</time>
        {filesByTicket.get(item.ticket_id)?.map((file) => <p key={file.id}>
          <a href={`/service-360/portal/documents/${file.id}`}>{documentCopy.download} · {file.filename}</a>
        </p>)}
        {scores.get(item.ticket_id) === null && <form className={styles.fields} action={ratePortalRequest.bind(null, item.ticket_id)}>
          <label>{satisfaction.rating} · {satisfaction.scale}<select name="score" defaultValue="" required>
            <option value="" disabled>{satisfaction.pick}</option>
            {[1, 2, 3, 4, 5].map((value) => <option value={value} key={value}>{value}</option>)}
          </select></label>
          <button type="submit">{satisfaction.send}</button>
        </form>}
        {typeof scores.get(item.ticket_id) === "number" && <p>{satisfaction.rating} · {scores.get(item.ticket_id)}/5</p>}
      </li>)}</ul>
    </section> : <p>{t.empty}</p>}
    {(articles.length > 0 || search) && <section className={styles.panel} aria-labelledby="portal-knowledge">
      <h2 id="portal-knowledge">{articleCopy.title}</h2>
      <form className={styles.fields} action="/service-360/portal#portal-knowledge" method="get">
        <label>{articleCopy.search}<input type="search" name="article" maxLength={120} defaultValue={search} /></label>
        <button type="submit">{common.filter}</button>
        {search && <Link href="/service-360/portal#portal-knowledge">{articleCopy.clear}</Link>}
      </form>
      {articles.length === 0 && <p role="status">{articleCopy.noResults}</p>}
      {articles.map((article) => <details key={article.article_id}>
        <summary>{article.title} · {article.organization_name}</summary>
        <p className={styles.content}>{article.body}</p>
      </details>)}
    </section>}
    {help}
  </main>;
}
