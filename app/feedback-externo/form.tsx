"use client";

import { useState, useTransition } from "react";
import { submitExternalFeedback } from "../desempeno/360/actions";
import s from "../desempeno/desempeno.module.css";

const QUESTIONS: [string, string][] = [
  ["communication", "Comunicación: explica con claridad y responde a tiempo"],
  ["collaboration", "Colaboración: trabaja contigo para resolver"],
  ["delivery", "Entrega: cumple lo acordado con calidad"],
  ["professionalism", "Profesionalismo: trato respetuoso y confiable"],
];

export function ExternalFeedbackForm({ token }: { token: string }) {
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const [error, setError] = useState(""); const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return <p role="status" className={s.ok}>Gracias. Tu respuesta quedó registrada de forma confidencial.</p>;
  return <form onSubmit={e => { e.preventDefault(); setError("");
    start(async () => { const r = await submitExternalFeedback(token, scores, comment); if (!r.ok) { setError(r.error); return; } setDone(true); }); }}>
    {QUESTIONS.map(([k, q]) => <fieldset key={k} className={s.scale}>
      <legend>{q}</legend>
      {[1, 2, 3, 4, 5].map(v => <label key={v}><input type="radio" name={k} value={v} checked={scores[k] === v}
        onChange={() => setScores(prev => ({ ...prev, [k]: v }))} /> {v}</label>)}
    </fieldset>)}
    <p className={s.muted}>1 = muy por debajo de lo esperado · 5 = excelente</p>
    <label>Comentario opcional (no incluyas datos personales)<textarea className={s.textarea} maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} /></label>
    {error && <p role="alert" className={s.err}>{error}</p>}
    <button className={s.btn} type="submit" disabled={pending || Object.keys(scores).length !== 4}>Enviar respuesta</button>
  </form>;
}
