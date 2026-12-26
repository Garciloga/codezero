"use client";
import LocalizedClient from "../components/localization/client";
import {useLanguage} from "../components/localization/provider";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {FILE_ACCEPT, MAX_FILE_BYTES, REASON_MAX, REASON_MIN, SPEND_ERROR, type SpendAction} from "../../lib/expenses/policy";
import s from "../documentos/documentos.module.css";
import g from "./gastos.module.css";
import {Button, FileDrop, TextArea} from "../ui";

/** Piezas de navegador compartidas por Gastos y Viajes. */
export type Notice = {ok: boolean; text: string};
export const say = (code: unknown) => (typeof code === "string" ? SPEND_ERROR[code] : undefined) ?? "No pudimos completar la acción. Inténtalo de nuevo.";
export async function send(url: string, org: string, body: Record<string, unknown>): Promise<{ok: boolean; data: Record<string, unknown>}> {
  try {
    const res = await fetch(url, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({...body, organizationId: org})});
    return {ok: res.ok, data: await res.json().catch(() => ({}))};
  } catch { return {ok: false, data: {}}; }
}
/** Dos pasos: enlace firmado → verificación en el servidor. Devuelve null si quedó registrado. */
export async function uploadFile(url: string, org: string, target: Record<string, unknown>, file: File): Promise<{error: string} | {usedElsewhere: boolean}> {
  const prep = await send(url, org, {...target, action: "prepare", filename: file.name, size: file.size});
  if (!prep.ok) return {error: say(prep.data.error)};
  const put = await fetch(String(prep.data.signedUrl), {method: "PUT", headers: {"Content-Type": String(prep.data.contentType), "x-upsert": "false"}, body: file}).catch(() => null);
  if (!put?.ok) return {error: say("UPLOAD_NOT_FOUND")};
  const fin = await send(url, org, {action: "complete", pendingId: prep.data.pendingId});
  return fin.ok ? {usedElsewhere: fin.data.usedElsewhere === true} : {error: say(fin.data.error)};
}
export function NoticeLine({notice}: {notice: Notice | null}) {
  return notice && <LocalizedClient><p role={notice.ok ? "status" : "alert"} className={notice.ok ? s.ok : s.bad}>{notice.text}</p></LocalizedClient>;
}

export function FilePicker({onFiles, disabled, label = "Agregar recibos", multiple = true}: {onFiles: (files: File[]) => void; disabled?: boolean; label?: string; multiple?: boolean}) {
  return <LocalizedClient>
    <FileDrop label={label} accept={FILE_ACCEPT} maxBytes={MAX_FILE_BYTES} multiple={multiple} onFiles={onFiles} isDisabled={disabled} hint="JPG, PNG, HEIC, PDF o XML, hasta 10 MB cada uno."/>
    <div className={g.camera}><FileDrop label="Tomar foto" accept={["image/*"]} capture="environment" maxBytes={MAX_FILE_BYTES} onFiles={onFiles} isDisabled={disabled}/></div>
  </LocalizedClient>;
}

const COPY: Record<"expense" | "trip", {approve: string; approved: string; cancel: string}> = {
  expense: {approve: "Aprobar autoriza el gasto; no registra ni hace ningún pago.", approved: "Gasto aprobado.", cancel: "¿Cancelar este gasto? Ya no podrás editarlo."},
  trip: {approve: "Aprobar autoriza el viaje y su presupuesto; no compra ni aparta nada.", approved: "Viaje aprobado.", cancel: "¿Cancelar esta solicitud de viaje? Ya no podrás editarla."},
};
/** Aprobar, devolver, rechazar o cancelar. La versión evita decidir sobre algo que cambió. */
export function DecisionPanel({kind, org, id, version, actions}: {kind: "expense" | "trip"; org: string; id: string; version: number; actions: SpendAction[]}) {
  const {t} = useLanguage(), router = useRouter();
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState<Notice | null>(null), [open, setOpen] = useState<"return" | "reject" | null>(null), [reason, setReason] = useState("");
  const copy = COPY[kind];
  async function act(action: SpendAction) {
    if (action === "cancel" && !window.confirm(t(copy.cancel))) return;
    setBusy(true); setNotice(null);
    const r = await send(kind === "expense" ? "/api/v1/expenses" : "/api/v1/trips", org, {action, id, version, reason: action === "return" || action === "reject" ? reason : undefined});
    setBusy(false);
    setNotice(r.ok ? {ok: true, text: action === "approve" ? copy.approved : action === "return" ? "Devuelto con tu motivo." : action === "reject" ? "Rechazado con tu motivo." : "Cancelado."} : {ok: false, text: say(r.data.error)});
    if (r.ok) { setOpen(null); setReason(""); }
    router.refresh();
  }
  const decides = actions.includes("approve");
  if (!actions.length && !notice) return null;
  return <LocalizedClient><section className={s.panel}>
    <h2>{decides ? "Tu decisión" : "Solicitud enviada"}</h2>
    <NoticeLine notice={notice}/>
    {decides && <>
      <p className={s.muted}>{copy.approve}</p>
      {open ? <div className={s.sigForm}>
        <TextArea label={open === "return" ? "¿Qué debe corregir?" : "Motivo del rechazo"} value={reason} onChange={setReason} minLength={REASON_MIN} maxLength={REASON_MAX} isRequired hint="La persona solicitante verá este motivo."/>
        <div className={g.actions}>
          <Button variant={open === "reject" ? "danger" : "primary"} loading={busy} disabled={reason.trim().length < REASON_MIN} onClick={() => void act(open)}>{open === "return" ? "Confirmar devolución" : "Confirmar rechazo"}</Button>
          <Button variant="ghost" disabled={busy} onClick={() => setOpen(null)}>Volver</Button>
        </div>
      </div> : <div className={g.actions}>
        <Button loading={busy} onClick={() => void act("approve")}>Aprobar</Button>
        <Button variant="secondary" disabled={busy} onClick={() => setOpen("return")}>Devolver</Button>
        <Button variant="danger" disabled={busy} onClick={() => setOpen("reject")}>Rechazar</Button>
      </div>}
    </>}
    {actions.includes("cancel") && <>
      <p className={s.muted}>Mientras no haya decisión puedes cancelarla.</p>
      <div className={g.actions}><Button variant="secondary" loading={busy} onClick={() => void act("cancel")}>Cancelar solicitud</Button></div>
    </>}
  </section></LocalizedClient>;
}
