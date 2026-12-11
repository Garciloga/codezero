"use client";
import { useLanguage } from "../../components/localization/provider";
import { performanceText } from "../../../lib/perf/i18n";


import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { upsertPlan } from "../actions";
import { label } from "../../../lib/perf/competencies";
import type { GapRow, KeyResultInput } from "../../../lib/perf/types";
import type { PlanType } from "../actions";
import s from "../desempeno.module.css";
import { Button, DatePicker, Select, TextArea, TextField } from "../../ui";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

/** Plan de desarrollo tipo OKR. Pre-llena resultados clave con las brechas más grandes. */
type Initial = { id: string; objective: string; description: string | null; dueOn: string | null; planType: PlanType; ownerId: string | null;
  targetPositionKey: string | null; cycleId: string | null; keyResults: KeyResultInput[] };
export function PlanEditor(props: { organizationId: string; subjectId: string; cycleId?: string | null; gaps: GapRow[];
  canManage: boolean; members: { id: string; label: string }[]; initial?: Initial | null; defaultType?: PlanType; targetPositionKey?: string | null }) {
  const {locale}=useLanguage();
  const t=(value:string)=>performanceText(locale,value);
  const router = useRouter();
  const init = props.initial;
  const top = init ? [] : props.gaps.filter((g) => (g.gap ?? 0) > 0).slice(0, 3);
  const [objective, setObjective] = useState(init?.objective ?? (top.length ? `${t("Cerrar mis brechas en")} ${top.map((g) => t(label(g.competency_key))).join(", ")}` : ""));
  const [dueOn, setDueOn] = useState(init?.dueOn ?? "");
  const [planType, setPlanType] = useState<PlanType>(init?.planType ?? props.defaultType ?? (top.length ? "improvement" : "development"));
  const [description, setDescription] = useState(init?.description ?? "");
  const [ownerId, setOwnerId] = useState(init?.ownerId ?? props.subjectId);
  const [krs, setKrs] = useState<KeyResultInput[]>(
    init ? init.keyResults : top.length
      ? top.map((g) => ({
          competency_key: g.competency_key,
          description: `${t("Subir")} ${t(label(g.competency_key))} ${t("de")} ${g.current_level?.toFixed(1)} a ${g.required_level}`,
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
      if (pending) return;
      setError(null);
      const r = await upsertPlan({ id: init?.id, organizationId: props.organizationId, subjectId: props.subjectId,
        cycleId: init?.cycleId ?? props.cycleId ?? null, objective, dueOn: dueOn || null,
        state: state === "active" && !props.canManage ? "pending_approval" : state, planType, ownerId, description,
        targetPositionKey: init?.targetPositionKey ?? props.targetPositionKey ?? null, keyResults: krs });
      if (!r.ok) return setError(r.error);
      router.push(`/desempeno/planes/${props.subjectId}`);
    });

  return (
    <>
      <section className={s.panel}>
        <TextField label={t("Objetivo")} value={objective} onChange={setObjective} maxLength={300} />
        <TextArea label={t("Descripción (opcional)")} value={description} onChange={setDescription} maxLength={2000} rows={2} />
        <div className={s.inline}>
          <Select label={t("Tipo de plan")} value={planType} onChange={(v) => setPlanType(v as PlanType)} options={[
            { id: "development", label: t("Desarrollo") }, { id: "improvement", label: t("Plan de mejora") },
            { id: "career", label: t("Plan de carrera") }, { id: "okr", label: t("OKR") }]} />
          <Select label={t("Responsable")} value={ownerId} onChange={setOwnerId} options={props.members} />
          <DatePicker label={t("Fecha límite")} valueText={dueOn} onTextChange={setDueOn} />
        </div>
      </section>

      <section className={s.panel}>
        <h2>{t("Resultados clave")} ({krs.length}/8)</h2>
        <ul className={s.krs}>
          {krs.map((k, i) => (
            <li key={i} className={s.krGrid}>
              <TextField className={s.col12} labelHidden label={t("Descripción")} placeholder={t("Descripción medible")} value={k.description} onChange={(v) => upd(i, { description: v })} />
              <Select className={s.col4} labelHidden label={t("Competencia")} value={k.competency_key ?? ""} onChange={(v) => upd(i, { competency_key: v || null })}
                options={[{ id: "", label: t("Sin competencia") }, ...props.gaps.map((g) => ({ id: g.competency_key, label: t(label(g.competency_key)) }))]} />
              <input type="number" step="0.1" className={cx(s.input, s.col2)} aria-label={t("Valor inicial")} placeholder="Inicio" value={k.start_value ?? 0} onChange={(e) => upd(i, { start_value: Number(e.target.value) })} />
              <input type="number" step="0.1" className={cx(s.input, s.col2)} aria-label={t("Meta")} placeholder={t("Meta")} value={k.target_value} onChange={(e) => upd(i, { target_value: Number(e.target.value) })} />
              <TextField className={s.col2} labelHidden label={t("Unidad")} placeholder={t("Unidad")} value={k.unit ?? ""} onChange={(v) => upd(i, { unit: v })} />
              <div className={s.col4}><DatePicker label={t("Fecha del resultado")} valueText={k.due_on ?? ""} onTextChange={(v) => upd(i, { due_on: v || null })} /></div>
              <Select className={s.col4} label={t("Responsable del resultado")} value={k.owner_id ?? ""} onChange={(v) => upd(i, { owner_id: v || null })}
                options={[{ id: "", label: t("Mismo responsable") }, ...props.members]} />
              <Button variant="danger" className={s.col2} onClick={() => setKrs((a) => a.filter((_, j) => j !== i))} disabled={krs.length === 1}>{t("Quitar")}</Button>
            </li>
          ))}
        </ul>
        {krs.length < 8 && (
          <Button onClick={() => setKrs((a) => [...a, { description: "", target_value: 100, unit: "%" }])}>{t("+ Agregar resultado clave")}</Button>
        )}
      </section>

      {error && <p role="alert" className={cx(s.status, s.err)}>{error}</p>}
      <div className={s.actions}>
        <Button variant="secondary" onClick={() => save("draft")} disabled={pending}>{t("Guardar borrador")}</Button>
        <Button onClick={() => save("active")} disabled={pending}>{props.canManage ? t("Aprobar y activar") : t("Enviar a aprobación")}</Button>
      </div>
    </>
  );
}
