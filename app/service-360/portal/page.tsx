import type { Metadata } from "next";
import Link from "next/link";
import { localeContext } from "../../../lib/localization/server";
import { COPY } from "../../../lib/service360/copy";
import { PORTAL_COPY } from "../../../lib/service360/portal-copy";
import { isOption, STATUS } from "../../../lib/service360/values";
import styles from "../workspace.module.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type PortalCase = { ticket_id: string; organization_name: string; status: string; created_at: string };

export default async function Service360Portal() {
  const { supabase, locale, user } = await localeContext();
  const t = PORTAL_COPY[locale];
  const common = COPY[locale];

  if (!user) return <main className={`wrap ${styles.workspace}`} lang={locale}>
    <h1>{t.title}</h1>
    <Link href="/login?next=%2Fservice-360%2Fportal">{{ es: "Inicia sesión", en: "Sign in", pt: "Entrar", fr: "Se connecter" }[locale]}</Link>
  </main>;

  const { data, error } = await supabase.rpc("service360_portal_cases");
  if (error) throw new Error("SERVICE360_PORTAL_UNAVAILABLE");
  const cases: PortalCase[] = data ?? [];
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  return <main className={`wrap ${styles.workspace}`} lang={locale}>
    <h1>{t.title}</h1>
    {cases.length ? <section className={styles.panel} aria-label={t.latest}>
      <p>{t.latest}</p>
      <ul className={styles.history}>{cases.map((item) => <li key={item.ticket_id}>
        <strong>{item.organization_name}</strong>
        <p>{t.reference} · {item.ticket_id}</p>
        {isOption(STATUS, item.status) && <p>{common.status} · {common[item.status]}</p>}
        <time dateTime={item.created_at}>{date.format(new Date(item.created_at))}</time>
      </li>)}</ul>
    </section> : <p>{t.empty}</p>}
  </main>;
}
