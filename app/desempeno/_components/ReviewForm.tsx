"use client";
import { useLanguage } from "../../components/localization/provider";
import { performanceText } from "../../../lib/perf/i18n";


import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveReview } from "../actions";
import { KIND_LABEL, SCALE, label } from "../../../lib/perf/competencies";
import type { Review } from "../../../lib/perf/types";
import s from "../desempeno.module.css";

type Row = { competency_key: string; score: number | null; comment: string };
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export function ReviewForm({ review, subjectName }: { review: Review; subjectName: string }) {
  const {locale}=useLanguage();
  const t=(value:string)=>performanceText(locale,value);
  const router = useRouter();
  const locked = review.state === "submitted";
  const competencies = useMemo(
    () =>
      [...review.perf_review_scores].sort(
        (a, b) => rank(b.weight) - rank(a.weight) || label(a.competency_key).localeCompare(label(b.competency_key)),
      ),
    [review.perf_review_scores],
  );
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(
      competencies.map((c) => [c.competency_key, { competency_key: c.competency_key, score: c.score, comment: c.comment ?? "" }]),
    ),
  );
  const [overall, setOverall] = useState(review.overall_comment ?? "");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const done = Object.values(rows).filter((r) => r.score != null).length;
  const total = competencies.length;
  const set = (k: string, patch: Partial<Row>) => setRows((p) => ({ ...p, [k]: { ...p[k], ...patch } }));

  const persist = (submit: boolean) =>
    start(async () => {
      setMsg(null);
      const res = await saveReview({
        reviewId: review.id,
        scores: Object.values(rows).map((r) => ({ ...r, comment: r.comment || null })),
        overallComment: overall,
        submit,
      });
      if (!res.ok) return setMsg({ type: "err", text: res.error });
      setMsg({ type: "ok", text: submit ? t("Evaluación enviada.") : t("Borrador guardado.") });
      if (submit) router.push("/desempeno");
      else router.refresh();
    });

  return (
    <form onSubmit={(e) => (e.preventDefault(), persist(true))} className={cx(s.page, s.narrow, locked && s.locked)}>
      <header className={s.sticky}>
        <p className={s.eyebrow}>{t(KIND_LABEL[review.kind])}</p>
        <h1 className={s.title}>{subjectName}</h1>
        <div className={s.progress}>
          <div className={s.track} aria-hidden>
            <div className={s.fill} style={{ width: `${(done / Math.max(total, 1)) * 100}%` }} />
          </div>
          <span className={s.num}>{done}/{total}</span>
        </div>
      </header>

      {competencies.map((c) => {
        const r = rows[c.competency_key];
        return (
          <section key={c.competency_key} className={s.panel}>
            <div className={s.compHead}>
              <h2>{t(label(c.competency_key))}</h2>
              <div className={s.tags}>
                {c.weight === "high" && <span className={s.tagCritical}>{t("Crítica para el rol")}</span>}
                <span className={s.tag}>{t("Requerido:")} {Number(c.required_level)}</span>
              </div>
            </div>

            <fieldset className={s.scale} disabled={locked}>
              <legend className={s.sr}>{t(label(c.competency_key))}: {t("calificación de 1 a 5")}</legend>
              {SCALE.map((opt) => {
                const active = r.score === opt.value;
                return (
                  <label key={opt.value} title={t(opt.hint)} className={cx(s.option, active && s.optionActive)}>
                    <input
                      type="radio"
                      name={c.competency_key}
                      value={opt.value}
                      checked={active}
                      onChange={() => set(c.competency_key, { score: opt.value })}
                    />
                    <strong>{opt.value}</strong>
                    <small>{t(opt.label)}</small>
                  </label>
                );
              })}
            </fieldset>

            <textarea
              value={r.comment}
              onChange={(e) => set(c.competency_key, { comment: e.target.value })}
              disabled={locked}
              maxLength={1000}
              rows={2}
              placeholder={t("Evidencia o ejemplo concreto (opcional)")}
              aria-label={`${t("Comentario sobre")} ${t(label(c.competency_key))}`}
              className={s.textarea}
            />
          </section>
        );
      })}

      <section className={s.panel}>
        <label className={s.label} htmlFor="overall">{t("Comentario general")}</label>
        <textarea id="overall" value={overall} onChange={(e) => setOverall(e.target.value)} disabled={locked} maxLength={4000} rows={4} className={s.input} />
      </section>

      {msg && <p role="status" className={cx(s.status, msg.type === "ok" ? s.ok : s.err)}>{msg.text}</p>}

      {!locked && (
        <div className={s.actions}>
          <button type="button" onClick={() => persist(false)} disabled={pending} className={s.btnGhost}>{t("Guardar borrador")}</button>
          <button type="submit" disabled={pending || done < total} className={s.btn}>{pending ? t("Guardando…") : t("Enviar evaluación")}</button>
        </div>
      )}
    </form>
  );
}

const rank = (w: string) => (w === "high" ? 2 : w === "medium" ? 1 : 0);
