"use client";
import LocalizedClient from "../components/localization/client";
import {useLanguage} from "../components/localization/provider";
import {useState} from "react";
import {useRouter} from "next/navigation";
import type {Receipt} from "../../lib/expenses/server";
import {Button} from "../ui";
import {FilePicker, NoticeLine, say, send, uploadFile, type Notice} from "./client-tools";
import s from "../documentos/documentos.module.css";
import g from "./gastos.module.css";

const REUSED = "Este recibo ya se usó en otro gasto de la empresa. Revísalo antes de continuar.";
export const fileSize = (n: number) => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
export function ReceiptsPanel({org, expenseId, receipts, editable, required}: {org: string; expenseId: string; receipts: Receipt[]; editable: boolean; required: boolean}) {
  const {t} = useLanguage(), router = useRouter(), url = "/api/v1/expenses/receipts";
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState<Notice | null>(null);
  async function add(files: File[]) {
    setBusy(true); setNotice(null);
    let last: Notice = {ok: true, text: files.length === 1 ? "Recibo agregado." : "Recibos agregados."};
    for (const f of files) {
      const r = await uploadFile(url, org, {expenseId}, f);
      if ("error" in r) { last = {ok: false, text: r.error}; break; }
    }
    setBusy(false); setNotice(last); router.refresh();
  }
  async function remove(id: string) {
    if (!window.confirm(t("¿Quitar este recibo?"))) return;
    setBusy(true); setNotice(null);
    const r = await send(url, org, {action: "remove", id});
    setBusy(false); setNotice(r.ok ? {ok: true, text: "Recibo quitado."} : {ok: false, text: say(r.data.error)}); router.refresh();
  }
  return <LocalizedClient><section className={s.panel} aria-busy={busy}>
    <h2>Recibos</h2>
    {receipts.length ? <ul className={s.sigList}>{receipts.map(r => <li key={r.id} className={s.sigItem}>
      <div className={s.sigHead}>
        <span className={s.sigTitle}><span translate="no">{r.filename}</span><small>{fileSize(r.bytes)}</small></span>
        <span className={g.side}>
          <a className={g.tab} href={url + "/" + r.id + "?organizationId=" + encodeURIComponent(org)} rel="noreferrer">Descargar</a>
          {editable && <Button variant="ghost" disabled={busy} onClick={() => void remove(r.id)}>Quitar</Button>}
        </span>
      </div>
      {r.usedElsewhere && <p className={g.flag} role="note">{REUSED}</p>}
    </li>)}</ul> : <p className={s.muted}>{required ? "Todavía no hay recibos. Tu empresa pide al menos uno para enviar el gasto." : "Todavía no hay recibos."}</p>}
    <NoticeLine notice={notice}/>
    {busy && <p role="status" className={s.muted}>Verificando el archivo…</p>}
    {editable && receipts.length < 10 && <FilePicker onFiles={f => void add(f)} disabled={busy}/>}
  </section></LocalizedClient>;
}
