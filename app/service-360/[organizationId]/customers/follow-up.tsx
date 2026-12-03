import { randomUUID } from "node:crypto";
import Link from "next/link";
import { COPY } from "../../../../lib/service360/copy";
import { CUSTOMER_COPY } from "../../../../lib/service360/customer-copy";
import { COMMITMENT_STATUS, type CommitmentStatus } from "../../../../lib/service360/customers";
import type { Service360Locale } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { assignResponsible, saveCommitment } from "./actions";

type Assignee = { user_id: string; display_name: string };
export type Commitment = { id: string; title: string; due_on: string; status: CommitmentStatus; revision: number };

export default function CustomerFollowUp({ org, customer, revision, ticket, language, agentId, agentName, options,
  commitments, status, page, pageSize, href }: {
  org: string;
  customer: string;
  revision: number;
  ticket: string | null;
  language: Service360Locale;
  agentId: string | null;
  agentName: string | null;
  options: Assignee[] | null;
  commitments: Commitment[];
  status: CommitmentStatus;
  page: number;
  pageSize: number;
  href: (change: Record<string, string | null>) => string;
}) {
  const t = CUSTOMER_COPY[language];
  const common = COPY[language];
  const stale = agentId && !agentName;
  const today = new Date().toISOString().slice(0, 10);
  const format = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" });
  return <>
    <section aria-label={t.responsible}>
      {options ? <form className={styles.form} action={assignResponsible.bind(null, org, language, customer, revision, ticket)}>
        <label>{t.responsible}<select name="agent" defaultValue={agentId ?? ""}>
          <option value="">{common.unassigned}</option>
          {agentId && !options.some(({ user_id }) => user_id === agentId) &&
            <option value={agentId} disabled>{common.unavailableAssignee}</option>}
          {options.map((member) => <option key={member.user_id} value={member.user_id}>{member.display_name}</option>)}
        </select></label>
        <button type="submit">{t.assignResponsible}</button>
      </form> : <dl><dt>{t.responsible}</dt><dd>{agentName ?? (stale ? common.unavailableAssignee : common.unassigned)}</dd></dl>}
    </section>
    <section aria-labelledby="service360-customer-commitments">
      <h3 id="service360-customer-commitments">{t.commitments}</h3>
      <form className={styles.form} action={saveCommitment.bind(null, org, language, customer, ticket, randomUUID(), null, status)}>
        <label>{t.subject}<input name="title" required maxLength={240} /></label>
        <label>{t.dueOn}<input name="due" type="date" required min="2000-01-01" max="9999-12-31" /></label>
        <button type="submit" name="status" value="pending">{t.createCommitment}</button>
      </form>
      <nav className={styles.fields} aria-label={t.commitments}>
        {COMMITMENT_STATUS.map((option) => <Link key={option}
          href={href({ commitments: option, commitmentPage: null })} aria-current={option === status ? "page" : undefined}>
          {t[option]}
        </Link>)}
      </nav>
      {commitments.length ? <ul>{commitments.slice(0, pageSize).map((item) => <li key={item.id}>
        <details key={item.revision}>
          <summary><strong>{item.title}</strong> · <time dateTime={item.due_on}>{format.format(new Date(item.due_on + "T00:00:00Z"))}</time>
            {item.status === "pending" && item.due_on < today && <> · {t.overdue}</>}
          </summary>
          <form className={styles.form} action={saveCommitment.bind(null, org, language, customer, ticket, item.id, item.revision, status)}>
            <label>{t.subject}<input name="title" defaultValue={item.title} maxLength={240} required /></label>
            <label>{t.dueOn}<input name="due" type="date" defaultValue={item.due_on} min="2000-01-01" max="9999-12-31" required /></label>
            <div className={styles.fields}>
              <button type="submit" name="status" value={item.status}>{common.save}</button>
              {item.status === "pending"
                ? <button type="submit" name="status" value="completed">{t.finishCommitment}</button>
                : <button type="submit" name="status" value="pending">{t.reopenCommitment}</button>}
            </div>
          </form>
        </details>
      </li>)}</ul> : <p>{t.noCommitments}</p>}
      <nav className={styles.fields}>
        {page > 1 && <Link href={href({ commitmentPage: String(page - 1) })}>{common.previous}</Link>}
        {commitments.length > pageSize && <Link href={href({ commitmentPage: String(page + 1) })}>{common.next}</Link>}
      </nav>
    </section>
  </>;
}
