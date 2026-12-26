import Link from "next/link";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COPY } from "../../../../lib/service360/copy";
import { KNOWLEDGE_COPY } from "../../../../lib/service360/knowledge-copy";
import { isOption, LOCALES, type Service360Locale } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { savePortalArticle } from "./actions";

type Article = { id: string; title: string; body: string; published: boolean; revision: number };
const RESULTS = ["saved", "invalid", "conflict", "failed"] as const;

function ArticleForm({ org, language, article }: { org: string; language: Service360Locale; article?: Article }) {
  const t = KNOWLEDGE_COPY[language];
  return <form className={styles.form} action={savePortalArticle.bind(null, org, language, article?.id ?? null, article?.revision ?? null)}>
    <label>{t.heading}<input name="title" maxLength={160} required defaultValue={article?.title} /></label>
    <label>{t.body}<textarea name="body" rows={6} maxLength={4000} required defaultValue={article?.body} /></label>
    <label><input type="checkbox" name="published" defaultChecked={article?.published} /> {t.publish}</label>
    <button type="submit">{COPY[language].save}</button>
  </form>;
}

export default async function KnowledgePage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<{ lang?: string; result?: string }>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale } = await requireService360(org, "configure");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const t = KNOWLEDGE_COPY[language];
  const result = isOption(RESULTS, query.result) ? query.result : null;
  const { data, error } = await supabase.from("service360_portal_articles")
    .select("id,title,body,published,revision").eq("organization_id", org).order("title").order("id");
  if (error) throw new Error("SERVICE360_KNOWLEDGE_UNAVAILABLE");
  const articles: Article[] = data ?? [];

  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <header className={styles.heading}>
      <h1>{t.title}</h1>
      <Link href={`${service360Route(org)}?lang=${language}`}>{COPY[language].queue}</Link>
    </header>
    {result && <p role={result === "saved" ? "status" : "alert"}>{COPY[language][result]}</p>}
    <section className={styles.panel}>
      <p>{t.limit}</p>
      {articles.length < 50 && <details><summary>{t.create}</summary><ArticleForm org={org} language={language} /></details>}
      {articles.map((article) => <details key={article.id}>
        <summary>{article.title} · {article.published ? t.published : t.draft}</summary>
        <ArticleForm org={org} language={language} article={article} />
      </details>)}
    </section>
  </main>;
}
