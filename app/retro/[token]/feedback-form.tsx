"use client";
import { useState, useTransition } from "react";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { submitGuestFeedback } from "./actions";
import s from "../../desempeno/desempeno.module.css";
import { Button, RadioGroup, TextArea } from "../../ui";

const STANDARD: Record<string, string> = Object.fromEntries([
  ["communication", "Comunicación: claridad y oportunidad con la que informa."],
  ["collaboration", "Colaboración: disposición para trabajar contigo y resolver."],
  ["delivery", "Entrega: cumple lo acordado en tiempo y calidad."],
  ["professionalism", "Profesionalismo: trato respetuoso, ético y confiable."],
]);
type Key = string;

/** Preguntas del formulario configurado por la empresa; las 4 estándar conservan su texto traducido. */
export function GuestFeedbackForm({ token, questions }: { token: string; questions: { key: string; label: string }[] }) {
  const QUESTIONS = questions.map(q => [q.key, STANDARD[q.key] ?? q.label] as const);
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
        <RadioGroup key={key} variant="scale" label={STANDARD[key] ? t(label) : label} name={key} value={scores[key] ? String(scores[key]) : undefined}
          onChange={id => setScores(prev => ({ ...prev, [key]: Number(id) }))} options={[1, 2, 3, 4, 5].map(n => ({ id: String(n), label: String(n) }))} />
      ))}
      <p className={s.muted}>{t("1 = muy por debajo de lo esperado · 5 = excelente")}</p>
      <TextArea label={t("Comentario opcional (no incluyas datos personales)")} className={s.label} maxLength={1000} value={comment} onChange={e => setComment(e)} />
      <div className={s.actions}>
        <Button type="submit" disabled={pending || !complete}>{pending ? t("Enviando…") : t("Enviar respuesta")}</Button>
      </div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
    </form>
  );
}
