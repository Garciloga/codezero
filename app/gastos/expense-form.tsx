"use client";
import LocalizedClient from "../components/localization/client";
import {useLanguage} from "../components/localization/provider";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {CURRENCIES, type Currency} from "../../lib/expenses/policy";
import {Button, DatePicker, Select, TextArea, TextField} from "../ui";
import {FilePicker, NoticeLine, say, send, uploadFile, type Notice} from "./client-tools";
import s from "../documentos/documentos.module.css";
import g from "./gastos.module.css";

export type ExpenseValues = {concept: string; categoryId: string; spentOn: string; amount: string; currency: Currency; merchant: string; note: string; tripId: string};
type Props = {
  org: string; categories: {id: string; name: string}[]; receiptRequired: boolean; initial: ExpenseValues;
  /** Solo al editar: el gasto que ya existe. Los recibos se manejan en su propio panel. */
  existing?: {id: string; version: number; isDraft: boolean};
  /** Viajes propios aprobados que se pueden ligar. */
  trips: {id: string; label: string}[];
};
export function ExpenseForm({org, categories, receiptRequired, initial, existing, trips}: Props) {
  const {t} = useLanguage(), router = useRouter();
  const [v, setV] = useState(initial), [files, setFiles] = useState<File[]>([]), [busy, setBusy] = useState<string | null>(null), [notice, setNotice] = useState<Notice | null>(null);
  // Una sola clave por formulario: si el envío se repite, el servidor devuelve el mismo gasto.
  const [clientKey] = useState(() => crypto.randomUUID()), [saved, setSaved] = useState(existing ?? null);
  const set = <K extends keyof ExpenseValues>(k: K) => (value: ExpenseValues[K]) => setV(o => ({...o, [k]: value}));

  async function save(submit: boolean) {
    setBusy(submit ? "submit" : "save"); setNotice(null);
    try {
      const r = await send("/api/v1/expenses", org, {action: "save", ...v, ...(saved ? {id: saved.id, version: saved.version} : {clientKey})});
      if (!r.ok) { setNotice({ok: false, text: say(r.data.error)}); return; }
      const now = {id: String(r.data.id), version: Number(r.data.version), isDraft: saved?.isDraft ?? true};
      setSaved(now);
      let left = files;
      for (const file of files) {
        const up = await uploadFile("/api/v1/expenses/receipts", org, {expenseId: now.id}, file);
        if ("error" in up) { setNotice({ok: false, text: up.error}); return; }
        left = left.filter(f => f !== file); setFiles(left);
      }
      if (submit) {
        const sent = await send("/api/v1/expenses", org, {action: "submit", id: now.id, version: now.version});
        if (!sent.ok) { setNotice({ok: false, text: say(sent.data.error)}); return; }
      }
      if (existing) { setNotice({ok: true, text: submit ? "Gasto enviado a aprobación." : "Cambios guardados."}); router.refresh(); }
      else router.push("/gastos/" + now.id + "?empresa=" + encodeURIComponent(org));
    } finally { setBusy(null); }
  }
  async function remove() {
    if (!saved || !window.confirm(t("¿Borrar este borrador y sus recibos? No se puede deshacer."))) return;
    setBusy("delete"); setNotice(null);
    const r = await send("/api/v1/expenses", org, {action: "delete", id: saved.id});
    if (r.ok) router.push("/gastos?empresa=" + encodeURIComponent(org)); else { setBusy(null); setNotice({ok: false, text: say(r.data.error)}); }
  }
  return <LocalizedClient><section className={s.panel}>
    <h2>{existing ? "Editar gasto" : "Datos del gasto"}</h2>
    <form className={g.form} onSubmit={e => { e.preventDefault(); void save(((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "submit"); }}>
      <TextField label="Concepto" value={v.concept} onChange={set("concept")} mark="required" minLength={3} maxLength={120} placeholder="Comida con cliente"/>
      <div className={g.pair}>
        <TextField label="Monto" value={v.amount} onChange={set("amount")} mark="required" inputMode="decimal" maxLength={20} placeholder="1,234.50" hint="Usa punto para los centavos."/>
        <Select label="Moneda" value={v.currency} onChange={x => set("currency")(x as Currency)} options={Object.keys(CURRENCIES).map(c => ({id: c, label: c}))}/>
      </div>
      <div className={g.pair}>
        <DatePicker label="Fecha del gasto" valueText={v.spentOn} onTextChange={set("spentOn")} isRequired/>
        <Select label="Categoría" name="categoryId" value={v.categoryId} onChange={set("categoryId")} mark="required" placeholder="Elige una categoría" options={categories.map(c => ({id: c.id, label: c.name}))}/>
      </div>
      <TextField label="Comercio" value={v.merchant} onChange={set("merchant")} mark="optional" maxLength={120}/>
      {trips.length > 0 && <Select label="Viaje" value={v.tripId} onChange={set("tripId")} options={[{id: "", label: t("Sin viaje")}, ...trips]} hint="Solo aparecen tus viajes aprobados."/>}
      <TextArea label="Nota" value={v.note} onChange={set("note")} maxLength={500} rows={3}/>
      {!existing && <>
        <FilePicker onFiles={list => setFiles(o => [...o, ...list].slice(0, 10))} disabled={busy !== null}/>
        {receiptRequired && !files.length && <p className={s.muted}>Tu empresa pide al menos un recibo para enviar el gasto.</p>}
        {files.length > 0 && <ul className={s.sigList}>{files.map((f, i) => <li key={i + f.name} className={g.bar}><span translate="no">{f.name}</span><Button variant="ghost" type="button" disabled={busy !== null} onClick={() => setFiles(o => o.filter(x => x !== f))}>Quitar</Button></li>)}</ul>}
      </>}
      <NoticeLine notice={notice}/>
      <div className={g.actions}>
        <Button type="submit" value="submit" name="intent" loading={busy === "submit"} disabled={busy !== null}>{existing ? "Guardar y enviar a aprobación" : "Enviar a aprobación"}</Button>
        <Button type="submit" value="save" name="intent" variant="secondary" loading={busy === "save"} disabled={busy !== null}>{existing ? "Guardar cambios" : "Guardar borrador"}</Button>
        {existing?.isDraft && <Button variant="danger" type="button" loading={busy === "delete"} disabled={busy !== null} onClick={() => void remove()}>Borrar borrador</Button>}
      </div>
    </form>
  </section></LocalizedClient>;
}
