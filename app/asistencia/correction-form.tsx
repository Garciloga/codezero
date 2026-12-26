"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { explain, postJson } from "./api";
import s from "./asistencia.module.css";
import { useLanguage } from "../components/localization/provider";
import { attendanceText } from "../../lib/horizonte/attendance-page";
import { parseDateTime, type CalendarDateTime } from "@internationalized/date";
import { Button, DatePicker, Select, TextArea } from "../ui";

const TYPES = [["CLOCK_IN", "Entrada"], ["BREAK_START", "Inicio de comida"], ["BREAK_END", "Fin de descanso"], ["CLOCK_OUT", "Salida"]] as const;
const REASONS = [["FORGOT_PUNCH", "Olvidé registrar"], ["DEVICE_FAILURE", "Falla del dispositivo"], ["NO_CONNECTIVITY", "Sin conexión"], ["WRONG_PROJECT", "Proyecto equivocado"], ["OTHER", "Otro"]] as const;

export function CorrectionForm({ organizationId, sessions }: { organizationId: string; sessions: { id: string; label: string }[] }) {
  const router = useRouter();
  const t = attendanceText(useLanguage().locale);
  const [f, setF] = useState({ type: "CLOCK_OUT", session: sessions[0]?.id ?? "", at: "", reason: "FORGOT_PUNCH", comment: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (!f.at) return setMsg({ ok: false, text: t("Elige la fecha y hora real de la marca.") });
    setBusy(true);
    const r = await postJson<{ remainingThisMonth: number }>("/api/v1/punches/correction-request", {
      organizationId, type: f.type, workSessionId: f.type === "CLOCK_IN" ? undefined : f.session || undefined,
      breakKind: f.type === "BREAK_START" ? "UNPAID_MEAL" : undefined, requestedAtUtc: f.at ? new Date(f.at).toISOString() : "", reasonCode: f.reason, comment: f.comment || undefined,
    });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: t(explain(r.code)) });
    setMsg({ ok: true, text: t("Solicitud enviada a tu supervisor. Te quedan {x} este mes.", { x: r.data.remainingThisMonth }) });
    setF({ ...f, at: "", comment: "" }); router.refresh();
  }
  const at = (() => { try { return f.at ? parseDateTime(f.at) : null; } catch { return null; } })();
  return (
    <form className={s.form + " gui-form"} onSubmit={submit}>
      <Select label={t("Marca que faltó")} options={TYPES.map(([id, label]) => ({ id, label: t(label) }))} value={f.type} onChange={type => setF({ ...f, type })} isDisabled={busy} />
      {f.type !== "CLOCK_IN" && <Select label={t("Jornada")} mark="required" options={sessions.length ? sessions.map(x => ({ id: x.id, label: x.label })) : [{ id: "", label: t("Sin jornadas"), disabled: true }]} value={f.session || null} onChange={session => setF({ ...f, session })} isDisabled={busy} />}
      <DatePicker withTime label={t("Fecha y hora real")} mark="required" value={at} onChange={value => setF({ ...f, at: value ? (value as CalendarDateTime).toString().slice(0, 16) : "" })} isDisabled={busy} />
      <Select label={t("Motivo")} options={REASONS.map(([id, label]) => ({ id, label: t(label) }))} value={f.reason} onChange={reason => setF({ ...f, reason })} isDisabled={busy} />
      <TextArea label={t("Comentario")} mark="optional" maxLength={1000} value={f.comment} onChange={comment => setF({ ...f, comment })} isDisabled={busy} />
      <Button type="submit" loading={busy} loadingText={t("Enviando…")}>{t("Solicitar corrección")}</Button>
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </form>
  );
}
