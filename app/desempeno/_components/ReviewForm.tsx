"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveReview } from "../actions";
import { KIND_LABEL, SCALE, label } from "../../../lib/perf/competencies";
import type { Review } from "../../../lib/perf/types";

type Row = { competency_key: string; score: number | null; comment: string };

export function ReviewForm({ review, subjectName }: { review: Review; subjectName: string }) {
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
      setMsg({ type: "ok", text: submit ? "Evaluación enviada." : "Borrador guardado." });
      if (submit) router.push("/desempeno");
      else router.refresh();
    });

  return (
    <form onSubmit={(e) => (e.preventDefault(), persist(true))} className="mx-auto max-w-3xl space-y-6">
      <header className="sticky top-0 z-10 -mx-4 border-b border-slate-200 bg-white/90 px-4 py-4 backdrop-blur">
        <p className="text-xs font-medium uppercase tracking-wide text-indigo-600">{KIND_LABEL[review.kind]}</p>
        <h1 className="text-xl font-semibold text-slate-900">{subjectName}</h1>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-indigo-600 transition-all" style={{ width: `${(done / Math.max(total, 1)) * 100}%` }} />
          </div>
          <span className="text-sm tabular-nums text-slate-600">
            {done}/{total}
          </span>
        </div>
      </header>

      {competencies.map((c) => {
        const r = rows[c.competency_key];
        return (
          <fieldset key={c.competency_key} disabled={locked} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <legend className="sr-only">{label(c.competency_key)}</legend>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-medium text-slate-900">{label(c.competency_key)}</h2>
              <div className="flex gap-2 text-xs">
                {c.weight === "high" && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">Crítica para el rol</span>}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">Requerido: {Number(c.required_level)}</span>
              </div>
            </div>

            <div role="radiogroup" className="grid grid-cols-5 gap-2">
              {SCALE.map((s) => {
                const active = r.score === s.value;
                return (
                  <label
                    key={s.value}
                    title={s.hint}
                    className={`flex cursor-pointer flex-col items-center rounded-lg border px-1 py-3 text-center transition
                      ${active ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-600/20" : "border-slate-200 hover:border-slate-300"}
                      ${locked ? "cursor-not-allowed opacity-70" : ""}`}
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name={c.competency_key}
                      value={s.value}
                      checked={active}
                      onChange={() => set(c.competency_key, { score: s.value })}
                    />
                    <span className={`text-lg font-semibold ${active ? "text-indigo-700" : "text-slate-800"}`}>{s.value}</span>
                    <span className="mt-0.5 text-[11px] leading-tight text-slate-500">{s.label}</span>
                  </label>
                );
              })}
            </div>

            <textarea
              value={r.comment}
              onChange={(e) => set(c.competency_key, { comment: e.target.value })}
              maxLength={1000}
              rows={2}
              placeholder="Evidencia o ejemplo concreto (opcional)"
              className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </fieldset>
        );
      })}

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <label className="mb-2 block font-medium text-slate-900">Comentario general</label>
        <textarea
          value={overall}
          onChange={(e) => setOverall(e.target.value)}
          disabled={locked}
          maxLength={4000}
          rows={4}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
      </div>

      {msg && (
        <p role="status" className={`rounded-lg px-4 py-2 text-sm ${msg.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
          {msg.text}
        </p>
      )}

      {!locked && (
        <div className="flex justify-end gap-3 pb-10">
          <button type="button" onClick={() => persist(false)} disabled={pending} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            Guardar borrador
          </button>
          <button type="submit" disabled={pending || done < total} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
            {pending ? "Guardando…" : "Enviar evaluación"}
          </button>
        </div>
      )}
    </form>
  );
}

const rank = (w: string) => (w === "high" ? 2 : w === "medium" ? 1 : 0);
