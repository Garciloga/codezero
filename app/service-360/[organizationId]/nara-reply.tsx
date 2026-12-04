"use client";

import { useActionState, useRef, useState } from "react";
import { NARA_REPLY_COPY } from "../../../lib/service360/nara-reply-copy";
import { COPY } from "../../../lib/service360/copy";
import type { Service360Locale } from "../../../lib/service360/values";
import { findNaraReply, type NaraReplyResult } from "./actions";
import styles from "../workspace.module.css";

export default function NaraReply({ org, ticket, language, queue }: {
  org: string; ticket: string; language: Service360Locale; queue: (data: FormData) => Promise<void>;
}) {
  const t = NARA_REPLY_COPY[language];
  const common = COPY[language];
  const [query, setQuery] = useState("");
  const [result, search, pending] = useActionState(findNaraReply.bind(null, org, ticket), { status: "idle" } as NaraReplyResult);
  const reply = useRef<HTMLTextAreaElement>(null);
  const show = result.status !== "idle" && result.query === query.trim();

  return <>
    <details>
      <summary>{t.title}</summary>
      <form className={styles.form} action={search}>
        <label>{t.query}<input name="query" maxLength={120} required value={query}
          onChange={(event) => setQuery(event.target.value)} /></label>
        <button type="submit" disabled={pending}>{t.search}</button>
      </form>
      {show && result.status === "found" && <div className={styles.content}>
        <p>{t.source} · {result.title}</p>
        <p>{result.excerpt}</p>
        <button type="button" onClick={() => {
          if (!reply.current) return;
          const draft = reply.current;
          draft.setRangeText(result.excerpt, draft.selectionStart, draft.selectionEnd, "end");
          draft.focus();
        }}>{t.insert}</button>
      </div>}
      {show && result.status !== "idle" && result.status !== "found" && <p role="status">
        {result.status === "empty" ? t.empty : common.failed}
      </p>}
    </details>
    <form className={styles.form} action={queue}>
      <label>{common.reply}<textarea ref={reply} name="body" required maxLength={8000} rows={4} /></label>
      <button type="submit">{common.queueReply}</button>
    </form>
  </>;
}
