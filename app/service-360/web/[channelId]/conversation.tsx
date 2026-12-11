"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Service360Locale } from "../../../../lib/service360/values";
import { WEB_COPY } from "../../../../lib/service360/web-copy";
import styles from "./web.module.css";

type Message = { id: string; body: string; at: string };
type Exchange = { status: string; incoming?: Message[]; replies?: Message[] };
type Submission = { requestId: string; subject: string; body: string };

function makeToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default function Conversation({ channelId, kind, language }: {
  channelId: string; kind: "chat" | "form"; language: Service360Locale;
}) {
  const copy = WEB_COPY[language];
  const storageKey = `garciloga.service360.web.${channelId}`;
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [conversation, setConversation] = useState(false);
  const [messages, setMessages] = useState<(Message & { visitor: boolean })[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"error" | "expired" | "limit" | "storage" | "unavailable" | "">("");
  const [resetConfirm, setResetConfirm] = useState(false);
  const submission = useRef<Submission | null>(null);
  const generation = useRef(0);
  const readSequence = useRef(0);
  const exchange = useCallback(async (access: string, data: object): Promise<Exchange> => {
    const response = await fetch(`/api/service-360/web/${channelId}`, {
      method: "POST", headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
      body: JSON.stringify(data), signal: AbortSignal.timeout(10_000),
    });
    return response.json();
  }, [channelId]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved && /^[a-f0-9]{64}$/.test(saved)) setToken(saved);
    } catch {
      setNotice("storage");
    }
    setReady(true);
  }, [storageKey]);

  const endConversation = useCallback((reason: "expired" | "unavailable") => {
    generation.current++;
    submission.current = null;
    // The server already ended access. Storage failure must not leave the transcript visible.
    try { localStorage.removeItem(storageKey); } catch {}
    setToken("");
    setMessages([]);
    setConversation(false);
    setSubject("");
    setBody("");
    setResetConfirm(false);
    setNotice(reason);
  }, [storageKey]);

  const read = useCallback(async (access: string, manual = false) => {
    const current = generation.current;
    const sequence = ++readSequence.current;
    try {
      const result = await exchange(access, { action: "read" });
      if (current !== generation.current || sequence !== readSequence.current) return;
      if (result.status === "conversation") {
        const incoming = (result.incoming ?? []).map((message) => ({ ...message, visitor: true }));
        const replies = (result.replies ?? []).map((message) => ({ ...message, visitor: false }));
        setMessages([...incoming, ...replies].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)));
        setConversation(true);
        setNotice((value) => value === "limit" || value === "unavailable" ? "" : value);
      } else if (result.status === "expired" || result.status === "unavailable") endConversation(result.status);
      else if (manual && result.status === "rate_limited") setNotice("limit");
      else if (manual && result.status !== "empty") setNotice("error");
    } catch {
      if (manual && current === generation.current && sequence === readSequence.current) setNotice("error");
    }
  }, [endConversation, exchange]);

  const readBlocked = notice === "expired" || notice === "unavailable";

  useEffect(() => {
    if (!token || readBlocked) return;
    void read(token);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void read(token);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [read, readBlocked, token]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !body.trim()) return;
    let access = token;
    if (!access) {
      try {
        access = makeToken();
        localStorage.setItem(storageKey, access);
        setToken(access);
      } catch {
        setNotice("storage");
        return;
      }
    }
    const current = generation.current;
    setBusy(true);
    setNotice("");
    const previous = submission.current;
    const message = { subject: subject.trim(), body: body.trim() };
    const draft = previous?.subject === message.subject && previous.body === message.body
      ? previous : { ...message, requestId: crypto.randomUUID() };
    submission.current = draft;
    try {
      const result = await exchange(access, { action: "send", ...draft });
      if (current !== generation.current) return;
      if (result.status === "accepted" || result.status === "duplicate" || (result.status === "conflict" && kind === "form")) {
        setConversation(true);
        setBody("");
        submission.current = null;
        await read(access);
      } else if (result.status === "expired" || result.status === "unavailable") endConversation(result.status);
      else if (result.status === "rate_limited") setNotice("limit");
      else setNotice("error");
    } catch {
      if (current === generation.current) setNotice("error");
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    if (!token || refreshing || busy || readBlocked) return;
    setRefreshing(true);
    setNotice("");
    try {
      await read(token, true);
    } finally {
      setRefreshing(false);
    }
  }

  function reset() {
    if (!resetConfirm && notice !== "expired") {
      setResetConfirm(true);
      return;
    }
    try { localStorage.removeItem(storageKey); } catch { setNotice("storage"); return; }
    generation.current++;
    submission.current = null;
    setToken("");
    setSubject("");
    setBody("");
    setMessages([]);
    setConversation(false);
    setNotice("");
    setResetConfirm(false);
  }

  const date = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });
  return <>
    <p className={styles.muted}>{copy.privacy}</p>
    {notice && <p role="status" className={styles.notice}>{copy[notice]}</p>}
    {conversation && !messages.length && <p role="status">{copy.waiting}</p>}
    {messages.length > 0 && <ol className={styles.thread} aria-live="polite">
      {messages.map(({ id, body: messageBody, at, visitor }) => <li key={id} className={visitor ? styles.visitor : styles.staff}>
        <div><strong>{visitor ? copy.you : copy.staff}</strong><time dateTime={at}>{date.format(new Date(at))}</time></div>
        <p>{messageBody}</p>
      </li>)}
    </ol>}
    {notice !== "expired" && notice !== "unavailable" && (!conversation || kind === "chat") && <form onSubmit={send} className={styles.form}>
      {!conversation && <label>{copy.subject}<input required maxLength={200} value={subject} onChange={(event) => setSubject(event.target.value)} /></label>}
      <label>{copy.message}<textarea required maxLength={8000} rows={4} value={body} onChange={(event) => setBody(event.target.value)} /></label>
      <button disabled={!ready || busy} type="submit">{busy ? copy.sending : copy.send}</button>
    </form>}
    {(conversation || notice === "expired") && <div className={styles.controls}>
      {conversation && !readBlocked && <button disabled={busy || refreshing} className={styles.secondary} type="button" onClick={refresh}>
        {refreshing ? copy.refreshing : copy.refresh}
      </button>}
      <button disabled={busy || refreshing} className={styles.secondary} type="button" onClick={reset}>{resetConfirm ? copy.confirmReset : copy.reset}</button>
      {resetConfirm && <button className={styles.secondary} type="button" onClick={() => setResetConfirm(false)}>{copy.cancel}</button>}
    </div>}
  </>;
}
