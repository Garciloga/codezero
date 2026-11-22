"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { performanceText } from "../../../lib/perf/i18n";
import { saveReview } from "../actions";
import { KIND_LABEL, SCALE, label } from "../../../lib/perf/competencies";
import type { Review } from "../../../lib/perf/types";
import s from "../desempeno.module.css";
import ui from "./ReviewForm.module.css";

type Row = { competency_key: string; score: number | null; comment: string };
const cx = (...classes: (string | false | undefined)[]) => classes.filter(Boolean).join(" ");
const rank = (weight: string) => (weight === "high" ? 2 : weight === "medium" ? 1 : 0);

export function ReviewForm({ review, subjectName }: { review: Review; subjectName: string }) {
  const { locale } = useLanguage();
  const t = (value: string) => performanceText(locale, value);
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
      competencies.map((c) => [
        c.competency_key,
        { competency_key: c.competency_key, score: c.score, comment: c.comment ?? "" },
      ]),
    ),
  );
  const [overall, setOverall] = useState(review.overall_comment ?? "");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const done = Object.values(rows).filter((row) => row.score != null).length;
  const total = competencies.length;
  const progress = total ? Math.round((done / total) * 100) : 0;
  const set = (key: string, patch: Partial<Row>) =>
    setRows((previous) => ({ ...previous, [key]: { ...previous[key], ...patch } }));

  const persist = (submit: boolean) =>
    start(async () => {
      setMsg(null);
      const result = await saveReview({
        reviewId: review.id,
        scores: Object.values(rows).map((row) => ({ ...row, comment: row.comment || null })),
        overallComment: overall,
        submit,
      });
      if (!result.ok) {
        setMsg({ type: "err", text: result.error });
        return;
      }
      setMsg({ type: "ok", text: submit ? t("Evaluación enviada.") : t("Borrador guardado.") });
      if (submit) router.push("/desempeno");
      else router.refresh();
    });

  return (
    <form
      className={cx(s.page, ui.review, locked && ui.readOnly)}
      onSubmit={(event) => {
        event.preventDefault();
        if (!locked && done === total) persist(true);
      }}
    >
      <header className={ui.hero}>
        <nav className={ui.breadcrumb} aria-label={t("Ruta de navegación")}>
          <Link href="/desempeno">{t("Desempeño y carrera")}</Link>
          <span aria-hidden="true">/</span>
          <span>{t("Evaluación de desempeño")}</span>
        </nav>
        <div className={ui.heroMain}>
          <div className={ui.heroIntro}>
            <span className={ui.kind}><span aria-hidden="true" className={ui.kindDot} />{t(KIND_LABEL[review.kind])}</span>
            <h1 className={ui.personName}>{subjectName}</h1>
            <p className={ui.heroDescription}>
              {t("Califica cada competencia del 1 al 5. Puedes agregar ejemplos concretos.")}
            </p>
          </div>
          <div className={ui.completionBox}>
            <strong>{done}<span> / {total}</span></strong>
            <span>{t("Competencias evaluadas")}</span>
          </div>
        </div>
        <div className={ui.progressArea}>
          <div className={ui.progressLabels}>
            <span>{locked ? t("Evaluación enviada.") : done === total ? t("Lista para enviar") : t("En progreso")}</span>
            <strong>{progress}%</strong>
          </div>
          <div
            className={ui.progressTrack}
            role="progressbar"
            aria-label={t("Competencias evaluadas")}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
          >
            <span className={ui.progressFill} style={{ width: progress + "%" }} />
          </div>
        </div>
      </header>

      <div className={ui.sectionHeading}>
        <div>
          <p>{t("Evaluación de desempeño")}</p>
          <h2>{t("Competencias del puesto")}</h2>
        </div>
        <span className={ui.totalChip}>{total} {t("competencias")}</span>
      </div>

      <div className={ui.competencyList}>
        {competencies.map((competency, index) => {
          const row = rows[competency.competency_key];
          const title = t(label(competency.competency_key));
          const requiredLevel = Number(competency.required_level);
          const titleId = "review-competency-" + index;
          const evidenceId = "review-evidence-" + index;

          return (
            <section key={competency.competency_key} className={ui.competencyCard} aria-labelledby={titleId}>
              <div className={ui.cardHeading}>
                <span className={ui.cardIndex} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <div className={ui.cardTitleGroup}>
                  <h3 id={titleId}>{title}</h3>
                  <span className={cx(ui.ratingState, row.score != null && ui.ratingStateDone)}>
                    <span aria-hidden="true" className={ui.stateDot} />
                    {row.score != null ? t("Calificada") : t("Pendiente")}
                  </span>
                </div>
                <div className={ui.cardTags}>
                  {competency.weight === "high" && (
                    <span className={ui.criticalTag}>{t("Crítica para el rol")}</span>
                  )}
                  <span className={ui.requiredTag}>{t("Nivel esperado")} <strong>{requiredLevel}/5</strong></span>
                </div>
              </div>

              <fieldset className={ui.scale} disabled={locked}>
                <legend>{t("Selecciona el nivel observado")}</legend>
                <div className={ui.scaleGrid}>
                  {SCALE.map((option) => {
                    const active = row.score === option.value;
                    return (
                      <label
                        key={option.value}
                        className={cx(ui.scaleOption, active && ui.scaleOptionSelected)}
                        title={t(option.hint)}
                      >
                        <input
                          type="radio"
                          name={competency.competency_key}
                          value={option.value}
                          checked={active}
                          onChange={() => set(competency.competency_key, { score: option.value })}
                          aria-label={option.value + ". " + t(option.label) + ": " + t(option.hint)}
                        />
                        <span className={ui.optionTop}>
                          <strong>{option.value}</strong>
                          <span className={ui.optionMark} aria-hidden="true" />
                        </span>
                        <span className={ui.optionName}>{t(option.label)}</span>
                        <span className={ui.optionHint}>{t(option.hint)}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className={ui.evidence}>
                <label htmlFor={evidenceId}>{t("Evidencia o ejemplo concreto (opcional)")}</label>
                <textarea
                  id={evidenceId}
                  value={row.comment}
                  onChange={(event) => set(competency.competency_key, { comment: event.target.value })}
                  disabled={locked}
                  maxLength={1000}
                  rows={2}
                  placeholder={t("Describe una situación observable...")}
                />
              </div>
            </section>
          );
        })}
      </div>

      <section className={ui.summary}>
        <div className={ui.summaryHeading}>
          <span className={ui.summaryIcon} aria-hidden="true">✦</span>
          <div>
            <p>{t("Para finalizar")}</p>
            <h2>{t("Comentario general")}</h2>
          </div>
        </div>
        <label className={ui.summaryLabel} htmlFor="overall">{t("Observaciones adicionales (opcional)")}</label>
        <textarea
          id="overall"
          value={overall}
          onChange={(event) => setOverall(event.target.value)}
          disabled={locked}
          maxLength={4000}
          rows={4}
          placeholder={t("Resume fortalezas, oportunidades y próximos pasos...")}
        />
      </section>

      {msg && (
        <p role={msg.type === "err" ? "alert" : "status"} className={cx(ui.feedback, msg.type === "err" ? ui.feedbackError : ui.feedbackSuccess)}>
          {msg.text}
        </p>
      )}

      {!locked && (
        <footer className={ui.actionBar}>
          <p>{done < total ? t("Completa todas las competencias para enviar.") : t("Revisa tus respuestas antes de enviar.")}</p>
          <div className={ui.actionButtons}>
            <button type="button" onClick={() => persist(false)} disabled={pending} className={ui.saveButton}>
              {t("Guardar borrador")}
            </button>
            <button type="submit" disabled={pending || done < total} className={ui.submitButton}>
              {pending ? t("Guardando…") : t("Enviar evaluación")}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </footer>
      )}
    </form>
  );
}
