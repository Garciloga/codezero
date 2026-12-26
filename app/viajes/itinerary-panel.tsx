"use client";
import LocalizedClient from "../components/localization/client";
import {useLanguage} from "../components/localization/provider";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {CURRENCIES} from "../../lib/expenses/policy";
import {ITEM_KINDS, KIND_LABEL, TIME_LABEL, type ItemKind} from "../../lib/trips/policy";
import {Button, ComboBox, DatePicker, Select, TextArea, TextField} from "../ui";
import {FilePicker, NoticeLine, say, send, uploadFile, type Notice} from "../gastos/client-tools";
import s from "../documentos/documentos.module.css";
import g from "../gastos/gastos.module.css";

/** Todo lo que se muestra ya viene con formato del servidor; `form` son los valores para editar. */
export type ItemForm = {kind: ItemKind; provider: string; code: string; startsAt: string; startsTz: string; endsAt: string; endsTz: string; cost: string; currency: string; note: string};
export type ItemView = {id: string; version: number; starts: string; ends: string | null; cost: string | null; filename: string | null; form: ItemForm};
type Props = {org: string; tripId: string; items: ItemView[]; editable: boolean; zones: string[]; blank: ItemForm};
const zoneLabel = (z: string) => z.split("/").slice(1).reverse().join(", ").replaceAll("_", " ") + " · " + z.split("/")[0];

export function ItineraryPanel({org, tripId, items, editable, zones, blank}: Props) {
  const {t} = useLanguage(), router = useRouter(), files = "/api/v1/trips/files";
  const [open, setOpen] = useState<string | null>(null), [busy, setBusy] = useState(false), [notice, setNotice] = useState<Notice | null>(null);
  async function run(work: () => Promise<{ok: boolean; error?: string}>, done: string) {
    setBusy(true); setNotice(null);
    const r = await work();
    setBusy(false); setNotice(r.ok ? {ok: true, text: done} : {ok: false, text: r.error ?? say(null)}); router.refresh();
    return r.ok;
  }
  const post = async (url: string, body: Record<string, unknown>) => { const r = await send(url, org, body); return {ok: r.ok, error: r.ok ? undefined : say(r.data.error)}; };
  const attach = (id: string, file: File | undefined) => file && run(async () => { const r = await uploadFile(files, org, {itemId: id}, file); return "error" in r ? {ok: false, error: r.error} : {ok: true}; }, "Archivo agregado.");
  return <LocalizedClient><section className={s.panel} aria-busy={busy}>
    <h2>Itinerario</h2>
    <p className={s.muted}>Anota aquí las reservaciones que ya hiciste por tu cuenta. Garciloga solo las registra.</p>
    <NoticeLine notice={notice}/>
    {items.length ? <ul className={s.sigList}>{items.map(i => <li key={i.id} className={s.sigItem}>
      {open === i.id ? <ItemEditor zones={zones} initial={i.form} busy={busy} onCancel={() => setOpen(null)} onSave={async v => { if (await run(() => post("/api/v1/trips", {...v, action: "item_save", tripId, itemId: i.id, version: i.version}), "Reservación guardada.")) setOpen(null); }}/> : <>
        <div className={s.sigHead}>
          <span className={s.sigTitle}><span>{KIND_LABEL[i.form.kind]} · <span translate="no">{i.form.provider}</span></span>{i.form.code && <small>Clave: <span translate="no">{i.form.code}</span></small>}</span>
          {i.cost && <span className={g.amount} translate="no">{i.cost}</span>}
        </div>
        <dl className={g.facts}>
          <div><dt>{TIME_LABEL[i.form.kind][0]}</dt><dd translate="no">{i.starts}</dd></div>
          {i.ends && <div><dt>{TIME_LABEL[i.form.kind][1]}</dt><dd translate="no">{i.ends}</dd></div>}
          {i.form.note && <div><dt>Nota</dt><dd translate="no">{i.form.note}</dd></div>}
          {i.filename && <div><dt>Archivo</dt><dd translate="no">{i.filename}</dd></div>}
        </dl>
        <div className={g.actions}>
          {i.filename && <a className={g.tab} href={files + "/" + i.id + "?organizationId=" + encodeURIComponent(org)} rel="noreferrer">Descargar</a>}
          {editable && <>
            <Button variant="secondary" disabled={busy} onClick={() => setOpen(i.id)}>Editar</Button>
            {i.filename && <Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm(t("¿Quitar el archivo de esta reservación?"))) void run(() => post(files, {action: "remove", itemId: i.id}), "Archivo quitado."); }}>Quitar archivo</Button>}
            <Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm(t("¿Quitar esta reservación del itinerario? No cancela nada con el proveedor."))) void run(() => post("/api/v1/trips", {action: "item_remove", itemId: i.id}), "Reservación quitada."); }}>Quitar reservación</Button>
          </>}
        </div>
        {editable && !i.filename && <details className={g.filters}><summary>Agregar archivo</summary><FilePicker label="Archivo de la reservación" multiple={false} disabled={busy} onFiles={f => void attach(i.id, f[0])}/></details>}
      </>}
    </li>)}</ul> : <p className={s.muted}>Todavía no hay reservaciones registradas.</p>}
    {editable && items.length < 50 && (open === "new"
      ? <ItemEditor zones={zones} initial={blank} busy={busy} onCancel={() => setOpen(null)} onSave={async (v, key) => { if (await run(() => post("/api/v1/trips", {...v, action: "item_save", tripId, clientKey: key}), "Reservación guardada.")) setOpen(null); }}/>
      : <div className={g.actions}><Button variant="secondary" disabled={busy} onClick={() => setOpen("new")}>Registrar reservación</Button></div>)}
  </section></LocalizedClient>;
}

function ItemEditor({initial, zones, busy, onSave, onCancel}: {initial: ItemForm; zones: string[]; busy: boolean; onSave: (v: ItemForm, key: string) => Promise<void>; onCancel: () => void}) {
  const {t} = useLanguage(), [v, setV] = useState(initial), [key] = useState(() => crypto.randomUUID());
  const set = <K extends keyof ItemForm>(k: K) => (value: ItemForm[K]) => setV(o => ({...o, [k]: value}));
  const [from, to] = TIME_LABEL[v.kind], options = zones.map(z => ({id: z, label: zoneLabel(z)}));
  return <LocalizedClient><form className={s.sigForm + " " + g.form} onSubmit={e => { e.preventDefault(); void onSave(v, key); }}>
    <div className={g.pair}>
      <Select label="Tipo" value={v.kind} onChange={x => set("kind")(x as ItemKind)} options={ITEM_KINDS.map(k => ({id: k, label: t(KIND_LABEL[k])}))}/>
      <TextField label="Proveedor" value={v.provider} onChange={set("provider")} mark="required" minLength={2} maxLength={120}/>
      <TextField label="Clave de reservación" value={v.code} onChange={set("code")} mark="optional" maxLength={60}/>
    </div>
    <div className={g.pair}>
      <DatePicker withTime label={from} valueText={v.startsAt} onTextChange={set("startsAt")} isRequired/>
      <ComboBox label="Zona horaria de inicio" options={options} value={v.startsTz} onChange={z => { if (z) set("startsTz")(z); }}/>
    </div>
    <div className={g.pair}>
      <DatePicker withTime label={to} mark="optional" valueText={v.endsAt} onTextChange={set("endsAt")}/>
      <ComboBox label="Zona horaria final" options={options} value={v.endsTz} onChange={z => { if (z) set("endsTz")(z); }}/>
    </div>
    <div className={g.pair}>
      <TextField label="Costo" value={v.cost} onChange={set("cost")} mark="optional" inputMode="decimal" maxLength={20} placeholder="1,234.50"/>
      <Select label="Moneda" value={v.currency} onChange={set("currency")} options={Object.keys(CURRENCIES).map(c => ({id: c, label: c}))}/>
    </div>
    <TextArea label="Nota" value={v.note} onChange={set("note")} maxLength={500} rows={2}/>
    <div className={g.actions}><Button type="submit" loading={busy}>Guardar reservación</Button><Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Volver</Button></div>
  </form></LocalizedClient>;
}
