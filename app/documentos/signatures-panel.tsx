"use client";
import LocalizedClient from "../components/localization/client";
import {useLanguage} from "../components/localization/provider";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {CheckCircle2, ClipboardCheck, FileSignature, XCircle} from "lucide-react";
import type {SignatureRow} from "../../lib/employee-documents/signatures-server";
import {DECLINE_REASON_MAX, DECLINE_REASON_MIN, SIGNATURE_ERRORS, TYPED_NAME_MAX} from "../../lib/employee-documents/signatures-policy";
import s from "./documentos.module.css";
import { Button, Checkbox, DatePicker, Select, TextArea, TextField } from "../ui";

type FileOption = {id: string; filename: string};
type Props = {org: string; ownerUserId: string; ownerName: string; rows: SignatureRow[]; files: FileOption[]; scope: "SELF" | "MANAGER" | "ADMIN"; empresa: string};

const ERRORS: Record<string, string> = {
  ...SIGNATURE_ERRORS, FORBIDDEN: "No tienes permiso para esta acción.", NOT_FOUND: "No encontramos ese elemento.",
  RATE_LIMITED: "Demasiadas acciones seguidas. Espera un momento.", INVALID_ORIGIN: "Recarga la página e inténtalo de nuevo.",
};
const say = (code: unknown) => ERRORS[typeof code === "string" ? code : ""] ?? "No pudimos completar la acción. Inténtalo de nuevo.";
const fmt = (iso: string) => new Date(iso).toLocaleDateString("es-MX", {day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City"});
const fmtDay = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString("es-MX", {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
const KIND = {ACKNOWLEDGE: "Acuse de recibo", SIGN: "Firma"} as const;

/**
 * Acuses y firmas simples de una persona. La persona firma lo suyo; gestión pide, ve el estado y cancela pendientes.
 * El texto de consentimiento que se muestra es el mismo que el servidor guarda con la evidencia.
 */
export function SignaturesPanel({org, ownerUserId, ownerName, rows, files, scope, empresa}: Props) {
  const {t: translated} = useLanguage();
  const router = useRouter();
  const management = scope !== "SELF";
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{kind: "ok" | "error"; text: string} | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [typedName, setTypedName] = useState("");
  const [declining, setDeclining] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [form, setForm] = useState({fileId: "", kind: "ACKNOWLEDGE", title: "", message: "", dueOn: ""});

  async function post(url: string, body: Record<string, unknown>) {
    setBusy(true); setStatus(null);
    try {
      const res = await fetch(url, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({organizationId: org, userId: ownerUserId, ...body})});
      const data = await res.json().catch(() => ({}));
      return {ok: res.ok, data};
    } catch { return {ok: false, data: {}}; } finally { setBusy(false); }
  }
  async function sign(row: SignatureRow) {
    const r = await post("/api/v1/documents/signatures/" + row.id, {action: "sign", consent, typedName: row.kind === "SIGN" ? typedName : undefined});
    if (!r.ok) { setStatus({kind: "error", text: say(r.data.error)}); return; }
    setOpen(null); setConsent(false); setTypedName("");
    setStatus({kind: "ok", text: row.kind === "SIGN" ? "Documento firmado." : "Acuse registrado."});
    router.refresh();
  }
  async function decline(row: SignatureRow) {
    const r = await post("/api/v1/documents/signatures/" + row.id, {action: "decline", reason});
    if (!r.ok) { setStatus({kind: "error", text: say(r.data.error)}); if (r.data.error === "SIGNATURE_NOT_PENDING") router.refresh(); return; }
    setDeclining(null); setReason("");
    setStatus({kind: "ok", text: "Rechazo registrado. Avisamos a quien te lo pidió."}); router.refresh();
  }
  /** Deja listo el formulario con el mismo documento: la solicitud rechazada se conserva y se crea una nueva. */
  function askAgain(row: SignatureRow) {
    setForm({fileId: files.some(f => f.id === row.fileId) ? row.fileId : "", kind: row.kind, title: row.title, message: "", dueOn: ""});
    document.getElementById("pedir-firma")?.scrollIntoView({block: "center"});
  }
  async function cancel(row: SignatureRow) {
    if (!window.confirm(translated("¿Cancelar la solicitud de «" + row.title + "»?"))) return;
    const r = await post("/api/v1/documents/signatures/" + row.id, {action: "cancel"});
    if (!r.ok) { setStatus({kind: "error", text: say(r.data.error)}); return; }
    setStatus({kind: "ok", text: "Solicitud cancelada."}); router.refresh();
  }
  async function request() {
    const r = await post("/api/v1/documents/signatures", {fileId: form.fileId, kind: form.kind, title: form.title || undefined, message: form.message || undefined, dueOn: form.dueOn || undefined});
    if (!r.ok) { setStatus({kind: "error", text: say(r.data.error)}); return; }
    setForm({fileId: "", kind: "ACKNOWLEDGE", title: "", message: "", dueOn: ""});
    setStatus({kind: "ok", text: "Solicitud enviada. El documento quedó visible para " + ownerName + " y bloqueado."}); router.refresh();
  }

  const pending = rows.filter(r => r.status === "PENDING");
  if (!management && !rows.length) return null;
  const receiptHref = (id: string) => "/documentos/comprobante/" + encodeURIComponent(id) + "?empresa=" + encodeURIComponent(empresa);

  return <LocalizedClient><section className={s.panel} aria-label="Firmas y acuses">
    <h2><FileSignature size={20} aria-hidden="true" style={{verticalAlign: "-3px"}}/> {management ? "Firmas y acuses" : pending.length ? "Documentos por firmar" : "Mis firmas y acuses"}</h2>
    {!management && pending.length > 0 && <p className={s.muted}>Tu equipo te pidió confirmar {pending.length === 1 ? "un documento" : pending.length + " documentos"}. Léelo completo antes de firmar.</p>}
    {status && <p role={status.kind === "error" ? "alert" : "status"} className={status.kind === "error" ? s.bad : s.ok}>{status.text}</p>}

    {rows.length > 0 && <ul className={s.sigList}>
      {rows.map(row => {
        const mine = !management && row.status === "PENDING";
        return <li key={row.id} className={s.sigItem} data-pending={mine ? "true" : "false"}>
          <div className={s.sigHead}>
            <span className={s.sigTitle}>{row.title}<small>{KIND[row.kind]} · {row.fileName} · pedido por {row.requestedByName} el {fmt(row.requestedAt)}</small></span>
            <span>
              {row.status === "PENDING" && <span className={row.overdue ? s.pillWarn : s.pillHidden}>{row.overdue ? "Vencida" : "Pendiente"}{row.dueOn ? " · " + fmtDay(row.dueOn) : ""}</span>}
              {row.status === "COMPLETED" && <span className={s.pillDone}><CheckCircle2 size={13}/> {row.kind === "SIGN" ? "Firmado" : "Recibido"}{row.completedAt ? " · " + fmt(row.completedAt) : ""}</span>}
              {row.status === "DECLINED" && <span className={s.pillWarn}><XCircle size={13}/> Rechazada{row.declinedAt ? " · " + fmt(row.declinedAt) : ""}</span>}
              {row.status === "CANCELLED" && <span className={s.pillHidden}><XCircle size={13}/> Cancelada</span>}
            </span>
          </div>
          {row.message && <p className={s.muted}>{row.message}</p>}
          {row.status === "DECLINED" && row.declineReason && <p className={s.quote}><b>Motivo del rechazo</b> <span translate="no">{row.declineReason}</span></p>}
          <div className={s.heroActions} style={{marginTop: 0}}>
            <a className={s.btnGhost} href={"/api/v1/documents/" + row.fileId + "?organizationId=" + encodeURIComponent(org) + "&userId=" + encodeURIComponent(ownerUserId)}>Abrir documento</a>
            {mine && <Button onClick={() => { setOpen(open === row.id ? null : row.id); setDeclining(null); setConsent(false); setTypedName(""); }} aria-expanded={open === row.id}>
              {row.kind === "SIGN" ? "Firmar" : "Confirmar recibo"}</Button>}
            {mine && <Button variant="ghost" onClick={() => { setDeclining(declining === row.id ? null : row.id); setOpen(null); setReason(""); }} aria-expanded={declining === row.id}>Rechazar</Button>}
            {management && row.status === "DECLINED" && files.length > 0 && <Button variant="secondary" onClick={() => askAgain(row)}>Pedir de nuevo</Button>}
            {row.status === "COMPLETED" && <a className={s.btnGhost} href={receiptHref(row.id)}><ClipboardCheck size={16}/> Comprobante</a>}
            {management && row.status === "PENDING" && <Button variant="secondary" className={s.linkBtn} onClick={() => cancel(row)} disabled={busy}>Cancelar solicitud</Button>}
          </div>
          {mine && declining === row.id && <form className={s.sigForm} aria-label="Confirmar rechazo" onSubmit={e => { e.preventDefault(); decline(row); }}>
            <b>{row.kind === "SIGN" ? "¿Rechazar la firma de este documento?" : "¿Rechazar el acuse de este documento?"}</b>
            <p className={s.muted}>Es definitivo: no podrás firmarlo después con esta misma solicitud. {row.requestedByName} verá tu motivo y podrá enviarte una solicitud nueva.</p>
            <TextArea label="Motivo del rechazo" className={s.field} maxLength={DECLINE_REASON_MAX} minLength={DECLINE_REASON_MIN} value={reason} onChange={e => setReason(e)} isRequired hint="De 5 a 500 caracteres." />
            <div className={s.heroActions} style={{marginTop: 0}}>
              <Button type="submit" variant="danger" loading={busy} loadingText="Guardando…" disabled={reason.trim().length < DECLINE_REASON_MIN}>Confirmar rechazo</Button>
              <Button variant="secondary" onClick={() => { setDeclining(null); setReason(""); }} disabled={busy}>Volver</Button>
            </div>
          </form>}
          {mine && open === row.id && <form className={s.sigForm} onSubmit={e => { e.preventDefault(); sign(row); }}>
            {row.kind === "SIGN" && <TextField label="Escribe tu nombre completo" className={s.field} maxLength={TYPED_NAME_MAX} value={typedName} onChange={e => setTypedName(e)} isRequired />}
            <Checkbox className={s.sigConsent} isSelected={consent} onChange={setConsent}>
              <span>{row.kind === "SIGN"
                ? "Acepto firmar electrónicamente «" + row.fileName + "». Entiendo que escribir mi nombre y confirmar desde mi sesión equivale a mi firma electrónica simple sobre esta versión del documento."
                : "Confirmo que recibí y leí «" + row.fileName + "» y que entiendo su contenido."}</span></Checkbox>
            <div><Button type="submit" disabled={busy || !consent || (row.kind === "SIGN" && typedName.trim().length < 2)}>{busy ? "Guardando…" : row.kind === "SIGN" ? "Firmar documento" : "Registrar acuse"}</Button></div>
          </form>}
        </li>;
      })}
    </ul>}
    {management && !rows.length && <p className={s.muted}>Aún no hay solicitudes para {ownerName}.</p>}

    {management && <form className={s.sigForm} id="pedir-firma" onSubmit={e => { e.preventDefault(); request(); }} aria-label="Pedir acuse o firma">
      <b>Pedir acuse o firma a {ownerName}</b>
      {!files.length ? <p className={s.muted}>Sube primero el documento al archivero y luego pídele el acuse o la firma.</p> : <>
        <div className={s.formGrid}>
          <Select label="Documento" className={s.field} value={form.fileId} onChange={e => setForm({...form, fileId: e})} mark="required" options={[{ id: "", label: "Elige un documento" }, ...files.map((f) => ({ id: String(f.id), label: String(f.filename) }))]} />
          <Select label="Qué necesitas" className={s.field} value={form.kind} onChange={e => setForm({...form, kind: e})} options={[{ id: "ACKNOWLEDGE", label: "Acuse de recibo (leí y acepto)" }, { id: "SIGN", label: "Firma electrónica simple" }]} />
          <DatePicker label="Fecha límite (opcional)" className={s.field} valueText={form.dueOn} onTextChange={e => setForm({...form, dueOn: e})} />
        </div>
        <TextField label="Título (opcional)" className={s.field} maxLength={160} placeholder="Por ejemplo: Reglamento interno 2027" value={form.title} onChange={e => setForm({...form, title: e})} />
        <TextArea label="Mensaje para la persona (opcional)" className={s.field} maxLength={500} value={form.message} onChange={e => setForm({...form, message: e})} />
        <p className={s.muted}>Al pedirlo, el documento queda visible para la persona y bloqueado: nadie puede borrarlo mientras exista la solicitud. Lo que se firma es esta versión exacta.</p>
        <div><Button type="submit" disabled={busy || !form.fileId}>{busy ? "Enviando…" : "Enviar solicitud"}</Button></div>
      </>}
    </form>}
  </section></LocalizedClient>;
}
