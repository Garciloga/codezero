"use client";

import { useActionState } from "react";
import Link from "next/link";
import { COPY } from "../../../../lib/service360/copy";
import { CUSTOMER_COPY } from "../../../../lib/service360/customer-copy";
import { customerRoute, type CustomerSearch as SearchState } from "../../../../lib/service360/customers";
import type { Service360Locale } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { searchCustomers } from "./actions";

const initial: SearchState = { status: "idle", rows: [] };

export default function CustomerSearch({ org, language, ticketId }: {
  org: string;
  language: Service360Locale;
  ticketId: string | null;
}) {
  const common = COPY[language];
  const t = CUSTOMER_COPY[language];
  const [result, search, pending] = useActionState(searchCustomers.bind(null, org), initial);

  function profile(id: string) {
    const query = new URLSearchParams({ lang: language, customer: id });
    if (ticketId) query.set("ticket", ticketId);
    return `${customerRoute(org)}?${query}`;
  }

  return <div>
    <form action={search} className={styles.form}>
      <label>{t.find}<input name="query" type="search" required maxLength={120} /></label>
      <button disabled={pending} type="submit">{common.filter}</button>
    </form>
    {result.status === "failed" && <p role="alert">{common.failed}</p>}
    {result.status === "results" && (result.rows.length ? <ul className={styles.tickets} aria-label={t.find}>
      {result.rows.map(({ id, display_name, company }) => <li key={id}>
        <Link href={profile(id)}><strong>{display_name}</strong>{company && <span>{company}</span>}</Link>
      </li>)}
    </ul> : <p role="status">{t.empty}</p>)}
  </div>;
}
