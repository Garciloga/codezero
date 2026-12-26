"use client";
import LocalizedClient from "../components/localization/client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {OFFBOARDING_ERRORS} from "../../lib/offboarding/policy";
import s from "../documentos/documentos.module.css";
import { Button, Checkbox, DatePicker, Select } from "../ui";

type Person = {userId: string; displayName: string};
const say = (code: unknown) => OFFBOARDING_ERRORS[typeof code === "string" ? code : ""] ?? "No pudimos completar la acción. Inténtalo de nuevo.";

/** Inicia el checklist de salida de una persona con las tareas sugeridas. Puede quedar en preparación (sin que la persona lo vea). */
export function StartForm({org, people}: {org: string; people: Person[]}) {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [lastDay, setLastDay] = useState("");
  const [share, setShare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/v1/offboarding", {method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({organizationId: org, userId, lastDay, shareWithPerson: share})});
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(say(data.error)); return; }
      router.push("/offboarding/" + encodeURIComponent(data.id) + "?empresa=" + encodeURIComponent(org));
    } catch { setError(say(null)); } finally { setBusy(false); }
  }

  return <LocalizedClient><form className={s.sigForm} onSubmit={e => { e.preventDefault(); submit(); }} aria-label="Iniciar checklist de salida">
    <b>Iniciar una salida</b>
    {!people.length ? <p className={s.muted}>No hay personas activas que puedas gestionar.</p> : <>
      <div className={s.formGrid}>
        <Select label="Persona" className={s.field} value={userId} onChange={e => setUserId(e)} mark="required" options={[{ id: "", label: "Elige a la persona" }, ...people.map((p) => ({ id: String(p.userId), label: String(p.displayName || p.userId.slice(0, 8)) }))]} />
        <DatePicker label="Último día de trabajo" className={s.field} valueText={lastDay} onTextChange={e => setLastDay(e)} mark="required" />
      </div>
      <Checkbox className={s.sigConsent} isSelected={share} onChange={setShare}>
        <span>Compartir el checklist con la persona ahora. Si lo dejas sin marcar, queda en preparación y ella no lo ve hasta que tú lo compartas.</span></Checkbox>
      {error && <p role="alert" className={s.bad}>{error}</p>}
      <div><Button type="submit" disabled={busy || !userId || !lastDay}>{busy ? "Creando…" : "Crear checklist con tareas sugeridas"}</Button></div>
    </>}
  </form></LocalizedClient>;
}
