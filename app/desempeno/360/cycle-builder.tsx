"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { performanceText } from "../../../lib/perf/i18n";
import { Button, Checkbox, DatePicker, TextArea, TextField } from "../../ui";
import { DEFAULT_WEIGHTS, MODE_COPY, MODE_KINDS, REVIEW_MODES, WEIGHT_LABEL, type CycleWeights, type ReviewMode, type WeightKey } from "../../../lib/perf/modes";
import { saveCycle } from "./actions";
import s from "../desempeno.module.css";

export type CycleDraft = {
  id?: string; name: string; mode: ReviewMode; startsOn: string; endsOn: string; weights: CycleWeights;
  externalEnabled: boolean; reminderEveryDays: number; description: string; state?: string;
};

export function CycleBuilder({ organizationId, allowedModes, initial }: {
  organizationId: string; allowedModes: ReviewMode[] | null; initial?: CycleDraft;
}) {
  const { locale } = useLanguage();
  const t = (v: string) => performanceText(locale, v);
  const router = useRouter();
  const locked = initial?.state === "open";
  const [d, setD] = useState<CycleDraft>(initial ?? {
    name: "", mode: allowedModes?.includes("360") ? "360" : allowedModes?.[0] ?? "180", startsOn: "", endsOn: "",
    weights: DEFAULT_WEIGHTS[allowedModes?.includes("360") ? "360" : allowedModes?.[0] ?? "180"],
    externalEnabled: false, reminderEveryDays: 3, description: "",
  });
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const total = useMemo(() => MODE_KINDS[d.mode].reduce((a, k) => a + (k === "external" && !d.externalEnabled ? 0 : Number(d.weights[k] || 0)), 0), [d]);
  const kinds = MODE_KINDS[d.mode].filter(k => k !== "external" || d.externalEnabled);
  const pickMode = (mode: ReviewMode) => { if (!locked) setD(x => ({ ...x, mode, weights: DEFAULT_WEIGHTS[mode], externalEnabled: mode === "360" && x.externalEnabled })); };

  return <form className={s.cycleForm} onSubmit={e => {
    e.preventDefault(); setError("");
    const weights = { ...d.weights, external: d.externalEnabled ? d.weights.external : 0 };
    start(async () => {
      const r = await saveCycle({ ...d, weights, organizationId });
      if (!r.ok) { setError(r.error); return; }
      router.push(`/desempeno/360/${r.data.cycleId}`); router.refresh();
    });
  }}>
    <fieldset className={s.modeGrid} disabled={locked}>
      <legend className={s.label}>{t("Modalidad de evaluación")}</legend>
      {REVIEW_MODES.map(mode => {
        const available = !allowedModes || allowedModes.includes(mode);
        return <label key={mode} className={`${s.modeCard} ${d.mode === mode ? s.modeCardActive : ""} ${available ? "" : s.modeCardOff}`}>
          <input type="radio" name="mode" value={mode} checked={d.mode === mode} disabled={!available || locked} onChange={() => pickMode(mode)} />
          <strong>{MODE_COPY[mode].title}</strong>
          <span>{t(MODE_COPY[mode].summary)}</span>
          {!available && <small>{t("No incluida en tu plan")}</small>}
        </label>;
      })}
    </fieldset>
    <TextField label={t("Nombre del ciclo")} maxLength={120} minLength={2} value={d.name} onChange={v => setD(x => ({ ...x, name: v }))} isRequired />
    <div className={s.grid2}>
      <DatePicker label={t("Inicio")} valueText={d.startsOn} onTextChange={v => setD(x => ({ ...x, startsOn: v }))} mark="required" />
      <DatePicker label={t("Cierre")} valueText={d.endsOn} onTextChange={v => setD(x => ({ ...x, endsOn: v }))} mark="required" />
    </div>
    <TextArea label={t("Descripción para participantes (opcional)")} maxLength={1000} value={d.description} onChange={v => setD(x => ({ ...x, description: v }))} />
    {d.mode === "360" && <Checkbox isDisabled={locked} isSelected={d.externalEnabled}
      onChange={v => setD(x => {
        // Mantiene la suma en 100: los puntos de externos salen del líder y regresan a él al desactivarlos.
        const ext = v ? Math.min(10, x.weights.manager) : 0;
        const manager = v ? x.weights.manager - ext : x.weights.manager + x.weights.external;
        return { ...x, externalEnabled: v, weights: { ...x.weights, manager, external: ext } };
      })}>
      {t("Incluir evaluadores externos (clientes, proveedores, consultores)")}</Checkbox>}
    <fieldset className={s.weights} disabled={locked}>
      <legend className={s.label}>{t("Ponderaciones")} · <span className={total === 100 ? s.okText : s.bad}>{total}/100</span></legend>
      {kinds.map((k: WeightKey) => <TextField key={k} label={t(WEIGHT_LABEL[k])} inputMode="numeric" compact
        value={String(d.weights[k] ?? 0)} onChange={v => setD(x => ({ ...x, weights: { ...x.weights, [k]: Math.max(0, Math.min(100, Number(v.replace(/\D/g, "")) || 0)) } }))} />)}
    </fieldset>
    <TextField label={t("Recordatorio cada (días)")} inputMode="numeric" value={String(d.reminderEveryDays)}
      onChange={v => setD(x => ({ ...x, reminderEveryDays: Math.max(1, Math.min(14, Number(v.replace(/\D/g, "")) || 1)) }))} />
    {error && <p role="alert" className={s.bad}>{error}</p>}
    <Button type="submit" disabled={pending || !d.name.trim() || !d.startsOn || !d.endsOn || total !== 100}>
      {pending ? t("Guardando...") : d.id ? t("Guardar cambios") : t("Crear borrador")}</Button>
  </form>;
}
