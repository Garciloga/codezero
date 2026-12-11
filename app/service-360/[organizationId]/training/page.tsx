import Link from "next/link";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COPY } from "../../../../lib/service360/copy";
import { QUALITY_COPY } from "../../../../lib/service360/quality-copy";
import { QUALITY_TRAINING_LINKS } from "../../../../lib/service360/quality-training";
import { TRAINING_COPY } from "../../../../lib/service360/training-copy";
import { isOption, LOCALES } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { completeTraining } from "./actions";

type Assignment = { ticket_id: string; criterion: keyof typeof QUALITY_TRAINING_LINKS; completed_at: string | null };

export default async function Training({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<{ lang?: string; result?: string }>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale, userId } = await requireService360(org, "write");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const t = TRAINING_COPY[language];
  const result = isOption(["saved", "invalid", "failed"], query.result) ? query.result : null;
  const { data, error } = await supabase.from("service360_training_assignments")
    .select("ticket_id,criterion,completed_at").eq("organization_id", org).eq("assignee_id", userId)
    .eq("rubric_version", 1).order("assigned_at", { ascending: false }).order("ticket_id");
  if (error) throw new Error("SERVICE360_TRAINING_UNAVAILABLE");
  const assignments: Assignment[] = data ?? [];

  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <header className={styles.heading}>
      <h1>{t.title}</h1>
      <Link href={`${service360Route(org)}?lang=${language}`}>{COPY[language].queue}</Link>
    </header>
    {result && <p role={result === "saved" ? "status" : "alert"}>{COPY[language][result]}</p>}
    <section className={styles.panel}>
      {assignments.length ? <ul className={styles.history}>{assignments.map((item) => <li key={`${item.ticket_id}:${item.criterion}`}>
        <Link href={QUALITY_TRAINING_LINKS[item.criterion]}>{QUALITY_COPY[language].practice[item.criterion]}</Link>
        <p>{item.completed_at ? t.completed : t.pending}</p>
        {!item.completed_at && <form action={completeTraining.bind(null, org, language, item.ticket_id, item.criterion)}>
          <button type="submit">{t.done}</button>
        </form>}
      </li>)}</ul> : <p>{t.empty}</p>}
    </section>
  </main>;
}
