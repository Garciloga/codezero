"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { upsertPlan } from "../actions";
import { label } from "../../../lib/perf/competencies";
import type { GapRow, KeyResultInput } from "../../../lib/perf/types";

/** Plan de desarrollo tipo OKR. Pre-llena resultados clave con las brechas más grandes. */
export function PlanEditor(props: {
  organizationId: string;
  subjectId: string;
  cycleId?: string | null;
  gaps: GapRow[];
}) {
  const router = useRouter();
  const top = props.gaps.filter((g) => (g.gap ?? 0) > 0).slice(0, 3);
  const [objective, setObjective] = useState(
    top.length ? `Cerrar mis brechas en ${top.map((g) => label(g.competency_key)).join(", ")}` : "",
  );
  const [dueOn, setDueOn] = useState("");
  const [krs, setKrs] = useState<KeyResultInput[]>(
    top.length
      ? top.map((g) => ({
          competency_key: g.competency_key,
          description: `Subir ${label(g.competency_key)} de ${g.current_level?.toFixed(1)} a ${g.required_level}`,
          start_value: g.current_level ?? 0,
          target_value: g.required_level,
          current_value: g.current_level ?? 0,
          unit: "nivel",
        }))
      : [{ description: "", target_value: 100, unit: "%" }],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const upd = (i: number, p: Partial<KeyResultInput>) => setKrs((a) => a.map((k, j) => (j === i ? { ...k, ...p } : k)));

  const save = (state: "draft" | "active") =>
    start(async () => {
      setError(null);
      const r = await upsertPlan({ ...props, objective, dueOn: dueOn || null, state, keyResults: krs });
      if (!r.ok) return setError(r.error);
      router.push(`/desempeno/planes/${props.subjectId}`);
    });

  const input = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20";

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <label className="mb-1 block text-sm font-medium text-slate-700">Objetivo</label>
        <input className={input} value={objective} onChange={(e) => setObjective(e.target.value)} maxLength={300} />
        <label className="mb-1 mt-4 block text-sm font-medium text-slate-700">Fecha límite</label>
        <input type="date" className={`${input} max-w-xs`} value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
      </div>

      <div className="space-y-3">
        <h2 className="font-medium text-slate-900">Resultados clave ({krs.length}/5)</h2>
        {krs.map((k, i) => (
          <div key={i} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-12">
            <input className={`${input} sm:col-span-12`} placeholder="Descripción medible" value={k.description} onChange={(e) => upd(i, { description: e.target.value })} />
            <select className={`${input} sm:col-span-4`} value={k.competency_key ?? ""} onChange={(e) => upd(i, { competency_key: e.target.value || null })}>
              <option value="">Sin competencia</option>
              {props.gaps.map((g) => (
                <option key={g.competency_key} value={g.competency_key}>{label(g.competency_key)}</option>
              ))}
            </select>
            <Num label="Inicio" v={k.start_value ?? 0} on={(v) => upd(i, { start_value: v })} cls={input} />
            <Num label="Meta" v={k.target_value} on={(v) => upd(i, { target_value: v })} cls={input} />
            <input className={`${input} sm:col-span-2`} placeholder="Unidad" value={k.unit ?? ""} onChange={(e) => upd(i, { unit: e.target.value })} />
            <button type="button" onClick={() => setKrs((a) => a.filter((_, j) => j !== i))} disabled={krs.length === 1} className="text-sm text-rose-600 disabled:opacity-30 sm:col-span-2">
              Quitar
            </button>
          </div>
        ))}
        {krs.length < 5 && (
          <button type="button" onClick={() => setKrs((a) => [...a, { description: "", target_value: 100, unit: "%" }])} className="text-sm font-medium text-indigo-600">
            + Agregar resultado clave
          </button>
        )}
      </div>

      {error && <p className="rounded-lg bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</p>}
      <div className="flex justify-end gap-3">
        <button onClick={() => save("draft")} disabled={pending} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">Guardar borrador</button>
        <button onClick={() => save("active")} disabled={pending} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white">Activar plan</button>
      </div>
    </div>
  );
}

function Num({ label: l, v, on, cls }: { label: string; v: number; on: (v: number) => void; cls: string }) {
  return (
    <label className="sm:col-span-2">
      <span className="sr-only">{l}</span>
      <input type="number" step="0.1" placeholder={l} className={cls} value={v} onChange={(e) => on(Number(e.target.value))} />
    </label>
  );
}
