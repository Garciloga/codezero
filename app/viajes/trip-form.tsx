"use client";
import LocalizedClient from "../components/localization/client";
import {useLanguage} from "../components/localization/provider";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {CURRENCIES, type Currency} from "../../lib/expenses/policy";
import {Button, DatePicker, Select, TextArea, TextField} from "../ui";
import {NoticeLine, say, send, type Notice} from "../gastos/client-tools";
import s from "../documentos/documentos.module.css";
import g from "../gastos/gastos.module.css";

export type TripValues = {destination: string; purpose: string; startsOn: string; endsOn: string; budget: string; currency: Currency};
/** Solicitud de viaje. Si ya estaba aprobada, los cambios importantes la regresan a aprobación. */
export function TripForm({org, initial, existing}: {org: string; initial: TripValues; existing?: {id: string; version: number; status: "DRAFT" | "RETURNED" | "APPROVED"}}) {
  const {t} = useLanguage(), router = useRouter();
  const [v, setV] = useState(initial), [busy, setBusy] = useState<string | null>(null), [notice, setNotice] = useState<Notice | null>(null);
  const [clientKey] = useState(() => crypto.randomUUID()), [saved, setSaved] = useState(existing ?? null);
  const set = <K extends keyof TripValues>(k: K) => (value: TripValues[K]) => setV(o => ({...o, [k]: value}));
  const approved = existing?.status === "APPROVED";
  const reopens = approved && (["destination", "startsOn", "endsOn", "budget", "currency"] as const).some(k => v[k].trim() !== initial[k].trim());

  async function save(submit: boolean) {
    if (reopens && !window.confirm(t("Este cambio regresa el viaje a aprobación. ¿Continuar?"))) return;
    setBusy(submit ? "submit" : "save"); setNotice(null);
    try {
      const r = await send("/api/v1/trips", org, {action: "save", ...v, ...(saved ? {id: saved.id, version: saved.version} : {clientKey})});
      if (!r.ok) { setNotice({ok: false, text: say(r.data.error)}); return; }
      const now = {id: String(r.data.id), version: Number(r.data.version), status: saved?.status ?? "DRAFT" as const};
      setSaved(now);
      if (submit) {
        const sent = await send("/api/v1/trips", org, {action: "submit", id: now.id, version: now.version});
        if (!sent.ok) { setNotice({ok: false, text: say(sent.data.error)}); return; }
      }
      if (existing) { setNotice({ok: true, text: submit ? "Viaje enviado a aprobación." : r.data.reapproval === true ? "El viaje regresó a aprobación." : "Cambios guardados."}); router.refresh(); }
      else router.push("/viajes/" + now.id + "?empresa=" + encodeURIComponent(org));
    } finally { setBusy(null); }
  }
  async function remove() {
    if (!saved || !window.confirm(t("¿Borrar este borrador y su itinerario? No se puede deshacer."))) return;
    setBusy("delete"); setNotice(null);
    const r = await send("/api/v1/trips", org, {action: "delete", id: saved.id});
    if (r.ok) router.push("/viajes?empresa=" + encodeURIComponent(org)); else { setBusy(null); setNotice({ok: false, text: say(r.data.error)}); }
  }
  return <LocalizedClient><section className={s.panel}>
    <h2>{existing ? "Editar viaje" : "Datos del viaje"}</h2>
    {approved && <p className={s.muted}>Si cambias destino, fechas, presupuesto o moneda, el viaje vuelve a aprobación. El motivo se puede ajustar sin volver a enviarlo.</p>}
    <form className={g.form} onSubmit={e => { e.preventDefault(); void save(((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "submit"); }}>
      <TextField label="Destino" value={v.destination} onChange={set("destination")} mark="required" minLength={2} maxLength={120} placeholder="Monterrey, Nuevo León"/>
      <TextArea label="Motivo del viaje" value={v.purpose} onChange={set("purpose")} isRequired minLength={5} maxLength={500} rows={3}/>
      <div className={g.pair}>
        <DatePicker label="Fecha de salida" valueText={v.startsOn} onTextChange={set("startsOn")} isRequired/>
        <DatePicker label="Fecha de regreso" valueText={v.endsOn} onTextChange={set("endsOn")} isRequired/>
      </div>
      <div className={g.pair}>
        <TextField label="Presupuesto estimado" value={v.budget} onChange={set("budget")} mark="required" inputMode="decimal" maxLength={20} placeholder="12,000.00" hint="Usa punto para los centavos."/>
        <Select label="Moneda" value={v.currency} onChange={x => set("currency")(x as Currency)} options={Object.keys(CURRENCIES).map(c => ({id: c, label: c}))}/>
      </div>
      <NoticeLine notice={notice}/>
      <div className={g.actions}>
        {!approved && <Button type="submit" value="submit" name="intent" loading={busy === "submit"} disabled={busy !== null}>{existing ? "Guardar y enviar a aprobación" : "Enviar a aprobación"}</Button>}
        <Button type="submit" value="save" name="intent" variant={approved ? "primary" : "secondary"} loading={busy === "save"} disabled={busy !== null}>{existing ? "Guardar cambios" : "Guardar borrador"}</Button>
        {existing?.status === "DRAFT" && <Button variant="danger" type="button" loading={busy === "delete"} disabled={busy !== null} onClick={() => void remove()}>Borrar borrador</Button>}
      </div>
    </form>
  </section></LocalizedClient>;
}
