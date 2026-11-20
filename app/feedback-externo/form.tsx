"use client";

import { useState, useTransition } from "react";
import { submitExternalFeedback } from "../desempeno/360/actions";
import type { FeedbackFormCopy } from "../../lib/external-pages-i18n";
import s from "../desempeno/desempeno.module.css";

const KEYS = ["communication", "collaboration", "delivery", "professionalism"] as const;

export function ExternalFeedbackForm({ token, copy }: { token: string; copy: FeedbackFormCopy }) {
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const [error, setError] = useState(false); const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return <p role="status" className={s.ok}>{copy.thanks}</p>;
  return <form onSubmit={e => { e.preventDefault(); setError(false);
    start(async () => { const r = await submitExternalFeedback(token, scores, comment); if (!r.ok) { setError(true); return; } setDone(true); }); }}>
    {KEYS.map(k => <fieldset key={k} className={s.scale}>
      <legend>{copy.q[k]}</legend>
      {[1, 2, 3, 4, 5].map(v => <label key={v}><input type="radio" name={k} value={v} checked={scores[k] === v}
        onChange={() => setScores(prev => ({ ...prev, [k]: v }))} /> {v}</label>)}
    </fieldset>)}
    <p className={s.muted}>{copy.scale}</p>
    <label>{copy.comment}<textarea className={s.textarea} maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} /></label>
    {error && <p role="alert" className={s.err}>{copy.error}</p>}
    <button className={s.btn} type="submit" disabled={pending || Object.keys(scores).length !== 4}>{copy.submit}</button>
  </form>;
}
