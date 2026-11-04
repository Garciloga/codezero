"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { upsertPlan } from "../actions";
import { label } from "../../../lib/perf/competencies";
import type { GapRow, KeyResultInput } from "../../../lib/perf/types";
import s from "../desempeno.module.css";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

/** Plan de desarrollo tipo OKR. Pre-llena resultados clave con las brechas más grandes. */
export function PlanEditor(props: { organizationId: string; subjectId: string; cycleId?: string | null; gaps: GapRow[] }) {
  const router = useRouter();
  const top = props.gaps.filter((g) => (g.gap ?? 0) > 0).slice(0, 3);
  const [objective, setObjective] = useState(top.length ? `Cerrar mis brechas en ${top.map((g) => label(g.competency_key)).join(", ")}` : "");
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

  return (
    <>
      <section className={s.panel}>
        <label className={s.label} htmlFor="objective">Objetivo</label>
        <input id="objective" className={s.input} value={objective} onChange={(e) => setObjective(e.target.value)} maxLength={300} />
        <label className={s.label} htmlFor="due" style={{ marginTop: 16 }}>Fecha límite</label>
        <input id="due" type="date" className={s.input} style={{ maxWidth: 240 }} value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
      </section>

      <section className={s.panel}>
        <h2>Resultados clave ({krs.length}/5)</h2>
        <ul className={s.krs}>
          {krs.map((k, i) => (
            <li key={i} className={s.krGrid}>
              <input className={cx(s.input, s.col12)} placeholder="Descripción medible" aria-label="Descripción" value={k.description} onChange={(e) => upd(i, { description: e.target.value })} />
              <select className={cx(s.input, s.col4)} aria-label="Competencia" value={k.competency_key ?? ""} onChange={(e) => upd(i, { competency_key: e.target.value || null })}>
                <option value="">Sin competencia</option>
                {props.gaps.map((g) => <option key={g.competency_key} value={g.competency_key}>{label(g.competency_key)}</option>)}
              </select>
              <input type="number" step="0.1" className={cx(s.input, s.col2)} aria-label="Valor inicial" placeholder="Inicio" value={k.start_value ?? 0} onChange={(e) => upd(i, { start_value: Number(e.target.value) })} />
              <input type="number" step="0.1" className={cx(s.input, s.col2)} aria-label="Meta" placeholder="Meta" value={k.target_value} onChange={(e) => upd(i, { target_value: Number(e.target.value) })} />
              <input className={cx(s.input, s.col2)} aria-label="Unidad" placeholder="Unidad" value={k.unit ?? ""} onChange={(e) => upd(i, { unit: e.target.value })} />
              <button type="button" className={cx(s.danger, s.col2)} onClick={() => setKrs((a) => a.filter((_, j) => j !== i))} disabled={krs.length === 1}>Quitar</button>
            </li>
          ))}
        </ul>
        {krs.length < 5 && (
          <button type="button" className={s.addBtn} onClick={() => setKrs((a) => [...a, { description: "", target_value: 100, unit: "%" }])}>+ Agregar resultado clave</button>
        )}
      </section>

      {error && <p role="alert" className={cx(s.status, s.err)}>{error}</p>}
      <div className={s.actions}>
        <button type="button" onClick={() => save("draft")} disabled={pending} className={s.btnGhost}>Guardar borrador</button>
        <button type="button" onClick={() => save("active")} disabled={pending} className={s.btn}>Activar plan</button>
      </div>
    </>
  );
}
