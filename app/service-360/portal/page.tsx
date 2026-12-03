import type { Metadata } from "next";
import Link from "next/link";
import { localeContext } from "../../../lib/localization/server";
import { COPY } from "../../../lib/service360/copy";
import { KNOWLEDGE_COPY } from "../../../lib/service360/knowledge-copy";
import { PORTAL_COPY } from "../../../lib/service360/portal-copy";
import { isOption, STATUS } from "../../../lib/service360/values";
import styles from "../workspace.module.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type PortalCase = { ticket_id: string; organization_name: string; status: string; created_at: string; brand_name: string | null };

type PortalArticle = { article_id: string; organization_name: string; title: string; body: string };

export default async function Service360Portal() {
  const { supabase, locale, user } = await localeContext();
  const t = PORTAL_COPY[locale];
  const common = COPY[locale];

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

  const [requests, knowledge] = await Promise.all([
    supabase.rpc("service360_portal_cases"),
    supabase.rpc("service360_list_portal_articles"),
  ]);
  if (requests.error || knowledge.error) throw new Error("SERVICE360_PORTAL_UNAVAILABLE");
  const cases: PortalCase[] = requests.data ?? [];
  const articles: PortalArticle[] = knowledge.data ?? [];
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  return <main className={`wrap ${styles.workspace}`} lang={locale}>
    <h1>{t.title}</h1>
    {cases.length ? <section className={styles.panel} aria-label={t.latest}>
      <p>{t.latest}</p>
      <ul className={styles.history}>{cases.map((item) => <li key={item.ticket_id}>
        <strong>{item.organization_name}</strong>
        {item.brand_name && <p>{common.brand} · {item.brand_name}</p>}
        <p>{t.reference} · {item.ticket_id}</p>
        {isOption(STATUS, item.status) && <p>{common.status} · {common[item.status]}</p>}
        <time dateTime={item.created_at}>{date.format(new Date(item.created_at))}</time>
      </li>)}</ul>
    </section> : <p>{t.empty}</p>}
    {articles.length > 0 && <section className={styles.panel} aria-labelledby="portal-knowledge">
      <h2 id="portal-knowledge">{KNOWLEDGE_COPY[locale].title}</h2>
      {articles.map((article) => <details key={article.article_id}>
        <summary>{article.title} · {article.organization_name}</summary>
        <p className={styles.content}>{article.body}</p>
      </details>)}
    </section>}
    {help}
  </main>;
}
