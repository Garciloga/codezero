"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { performanceText } from "../../../lib/perf/i18n";
import { Button, Select, TextField } from "../../ui";
import { assignLearningFromGap } from "../actions";
import s from "../desempeno.module.css";

export type Rec = { competency_key: string; competency_label: string; criticality: "critical" | "relevant"; gap: number; current_level: number | null; required_level: number;
  activity_id: number | null; activity_title: string | null; activity_kind: string | null; already_assigned: boolean; completed: boolean };

/** Recomendaciones de formación por brecha (crítica/relevante) con asignación real a Academia (learning_assignments). */
const KIND: Record<string, string> = { capstone: "Proyecto final", deliverable: "Entregable", exercise: "Ejercicio práctico", project: "Proyecto", lesson: "Lección", quiz: "Evaluación", case: "Caso", simulation: "Simulación", reading: "Lectura", video: "Video" };

export function GapLearning({ cycleId, subjectId, recs, canAssign, plans }: { cycleId: string; subjectId: string; recs: Rec[]; canAssign: boolean; plans: { id: string; objective: string }[] }) {
  const { locale } = useLanguage();
  const t = (v: string) => performanceText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [due, setDue] = useState("");
  const [plan, setPlan] = useState("");
  const groups = [...new Map(recs.map(r => [r.competency_key, r])).values()];
  const assign = (r: Rec) => {
    if (pending || r.activity_id == null) return;
    start(async () => {
      setError("");
      const res = await assignLearningFromGap(cycleId, subjectId, r.activity_id!, r.competency_key, due, plan || null);
      if (!res.ok) { setError(res.error); return; }
      setOpen(null); setDue(""); router.refresh();
    });
  };
  if (!groups.length) return <p className={s.empty}>{t("No hay brechas abiertas en este ciclo: no se recomienda formación adicional.")}</p>;
  return <div>
    {error && <p role="alert" className={s.bad}>{error}</p>}
    {groups.map(g => <article key={g.competency_key} className={s.panel}>
      <header className={s.rowActions}>
        <h3>{g.competency_label}</h3>
        <span className={g.criticality === "critical" ? s.badgeWarn : s.badge}>{g.criticality === "critical" ? t("Prioridad alta") : t("Prioridad media")}</span>
        <span className={s.muted}>{t("Actual")} {g.current_level == null ? "—" : Number(g.current_level).toFixed(2)} · {t("Requerido")} {Number(g.required_level).toFixed(2)}</span>
      </header>
      {recs.filter(r => r.competency_key === g.competency_key && r.activity_id != null).length === 0
        ? <p className={s.muted}>{t("El catálogo de Academia no tiene actividades activas para esta competencia.")}</p>
        : <ul className={s.list}>{recs.filter(r => r.competency_key === g.competency_key && r.activity_id != null).map(r => {
          const key = `${r.competency_key}:${r.activity_id}`;
          return <li key={key}>
            <strong>{r.activity_title}</strong> <span className={s.muted}>· {r.activity_kind ? t(KIND[r.activity_kind] ?? "Actividad") : ""}</span>{" "}
            {r.completed ? <span className={s.badge}>{t("Completada")}</span> : r.already_assigned ? <span className={s.badge}>{t("Asignada")}</span> : null}
            {canAssign && !r.completed && (open === key
              ? <div className={s.rowActions}>
                  <TextField label={t("Fecha límite")} type="date" value={due} onChange={setDue} />
                  {plans.length > 0 && <Select label={t("Vincular a un plan (opcional)")} value={plan || "none"} onChange={k => setPlan(k === "none" ? "" : k)}
                    options={[{ id: "none", label: t("Sin plan") }, ...plans.map(p => ({ id: p.id, label: p.objective }))]} />}
                  <Button size="sm" loading={pending} disabled={pending || !due} onClick={() => assign(r)}>{r.already_assigned ? t("Actualizar asignación") : t("Asignar")}</Button>
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(null)}>{t("Cancelar")}</Button>
                </div>
              : <Button size="sm" variant="secondary" disabled={pending} onClick={() => { setOpen(key); setDue(""); }}>{r.already_assigned ? t("Cambiar fecha") : t("Asignar formación")}</Button>)}
          </li>; })}</ul>}
    </article>)}
  </div>;
}
