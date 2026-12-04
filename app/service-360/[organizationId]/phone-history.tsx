import { CALL_DIRECTIONS, CALL_OUTCOMES, PHONE_COPY } from "../../../lib/service360/phone-copy";
import { COPY } from "../../../lib/service360/copy";
import type { Service360Locale } from "../../../lib/service360/values";
import styles from "../workspace.module.css";

export type CallEntry = {
  id: string;
  direction: typeof CALL_DIRECTIONS[number];
  outcome: typeof CALL_OUTCOMES[number];
  duration_seconds: number | null;
  created_at: string;
  source: "manual" | "twilio";
};

export default function PhoneHistory({ language, calls, record, date }: {
  language: Service360Locale; calls: CallEntry[]; record?: (form: FormData) => Promise<void>; date: Intl.DateTimeFormat;
}) {
  const t = PHONE_COPY[language];
  const seconds = new Intl.NumberFormat(language, { style: "unit", unit: "second" });
  return <section aria-labelledby="ticket-phone-history">
    <h3 id="ticket-phone-history">{t.title}</h3>
    {calls.length ? <ul>
      {calls.map((call) => <li key={call.id}>
        <time dateTime={call.created_at}>{date.format(new Date(call.created_at))}</time>
        {" · "}{t[call.direction]}{" · "}{t[call.outcome]}
        {call.source === "twilio" && " · Twilio"}
        {call.duration_seconds !== null && ` · ${seconds.format(call.duration_seconds)}`}
      </li>)}
    </ul> : <p>{t.noCalls}</p>}
    {record && <details>
      <summary>{t.manual}</summary>
      <form className={styles.form} action={record}>
        <div className={styles.fields}>
          <label>{t.direction}<select name="direction">
            {CALL_DIRECTIONS.map((direction) => <option key={direction} value={direction}>{t[direction]}</option>)}
          </select></label>
          <label>{t.outcome}<select name="outcome" defaultValue="missed">
            {CALL_OUTCOMES.map((outcome) => <option key={outcome} value={outcome}>{t[outcome]}</option>)}
          </select></label>
          <label>{t.duration}<input name="duration" type="number" min={0} max={86400} step={1} /></label>
        </div>
        <button type="submit">{COPY[language].save}</button>
      </form>
    </details>}
  </section>;
}
