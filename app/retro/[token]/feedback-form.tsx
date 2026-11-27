"use client";
import { useState, useTransition } from "react";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { submitGuestFeedback } from "./actions";
import s from "../../desempeno/desempeno.module.css";
import { Button } from "../../ui";

const QUESTIONS = [
  ["communication", "Comunicación: claridad y oportunidad con la que informa."],
  ["collaboration", "Colaboración: disposición para trabajar contigo y resolver."],
  ["delivery", "Entrega: cumple lo acordado en tiempo y calidad."],
  ["professionalism", "Profesionalismo: trato respetuoso, ético y confiable."],
] as const;
type Key = (typeof QUESTIONS)[number][0];

export function GuestFeedbackForm({ token }: { token: string }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const [scores, setScores] = useState<Partial<Record<Key, number>>>({});
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return <p role="status" className={s.ok}>{t("¡Gracias! Tu respuesta se registró. Ya puedes cerrar esta página.")}</p>;
  const complete = QUESTIONS.every(([k]) => scores[k]);
  return (
    <form onSubmit={e => {
      e.preventDefault();
      if (pending || !complete) return;
      start(async () => {
        setError("");
        const r = await submitGuestFeedback(token, scores as Record<Key, number>, comment);
        if (!r.ok) { setError(t(r.error)); return; }
        setDone(true);
      });
    }}>
      {QUESTIONS.map(([key, label]) => (
        <fieldset key={key} className={s.scale} style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
          <legend className={s.label}>{t(label)}</legend>
          <div className={s.rowActions} role="radiogroup">
            {[1, 2, 3, 4, 5].map(n => (
              <label key={n} className={`${s.option} ${scores[key] === n ? s.optionActive : ""}`}>
                <input className={s.sr} type="radio" name={key} value={n} checked={scores[key] === n}
                  onChange={() => setScores(prev => ({ ...prev, [key]: n }))} />
                {n}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <p className={s.muted}>{t("1 = muy por debajo de lo esperado · 5 = excelente")}</p>
      <label className={s.label}>{t("Comentario opcional (no incluyas datos personales)")}
        <textarea className={s.textarea} maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} />
      </label>
      <div className={s.actions}>
        <Button type="submit" disabled={pending || !complete}>{pending ? t("Enviando…") : t("Enviar respuesta")}</Button>
      </div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
    </form>
  );
}
