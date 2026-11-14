"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {CheckCircle2, ClipboardCheck, FileSignature, XCircle} from "lucide-react";
import type {SignatureRow} from "../../lib/employee-documents/signatures-server";
import {SIGNATURE_ERRORS, TYPED_NAME_MAX} from "../../lib/employee-documents/signatures-policy";
import s from "./documentos.module.css";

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
  const router = useRouter();
  const management = scope !== "SELF";
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{kind: "ok" | "error"; text: string} | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [typedName, setTypedName] = useState("");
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
  async function cancel(row: SignatureRow) {
    if (!window.confirm("¿Cancelar la solicitud de «" + row.title + "»?")) return;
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

  return <section className={s.panel} aria-label="Firmas y acuses">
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
              {row.status === "CANCELLED" && <span className={s.pillHidden}><XCircle size={13}/> Cancelada</span>}
            </span>
          </div>
          {row.message && <p className={s.muted}>{row.message}</p>}
          <div className={s.heroActions} style={{marginTop: 0}}>
            <a className={s.btnGhost} href={"/api/v1/documents/" + row.fileId + "?organizationId=" + encodeURIComponent(org) + "&userId=" + encodeURIComponent(ownerUserId)}>Abrir documento</a>
            {mine && <button type="button" className={s.btn} onClick={() => { setOpen(open === row.id ? null : row.id); setConsent(false); setTypedName(""); }} aria-expanded={open === row.id}>
              {row.kind === "SIGN" ? "Firmar" : "Confirmar recibo"}</button>}
            {row.status === "COMPLETED" && <a className={s.btnGhost} href={receiptHref(row.id)}><ClipboardCheck size={16}/> Comprobante</a>}
            {management && row.status === "PENDING" && <button type="button" className={s.linkBtn} onClick={() => cancel(row)} disabled={busy}>Cancelar solicitud</button>}
          </div>
          {mine && open === row.id && <form className={s.sigForm} onSubmit={e => { e.preventDefault(); sign(row); }}>
            {row.kind === "SIGN" && <label className={s.field}>Escribe tu nombre completo
              <input value={typedName} maxLength={TYPED_NAME_MAX} onChange={e => setTypedName(e.target.value)} autoComplete="name" required/></label>}
            <label className={s.sigConsent}><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} required/>
              <span>{row.kind === "SIGN"
                ? "Acepto firmar electrónicamente «" + row.fileName + "». Entiendo que escribir mi nombre y confirmar desde mi sesión equivale a mi firma electrónica simple sobre esta versión del documento."
                : "Confirmo que recibí y leí «" + row.fileName + "» y que entiendo su contenido."}</span></label>
            <div><button type="submit" className={s.btn} disabled={busy || !consent || (row.kind === "SIGN" && typedName.trim().length < 2)}>{busy ? "Guardando…" : row.kind === "SIGN" ? "Firmar documento" : "Registrar acuse"}</button></div>
          </form>}
        </li>;
      })}
    </ul>}
    {management && !rows.length && <p className={s.muted}>Aún no hay solicitudes para {ownerName}.</p>}

    {management && <form className={s.sigForm} onSubmit={e => { e.preventDefault(); request(); }} aria-label="Pedir acuse o firma">
      <b>Pedir acuse o firma a {ownerName}</b>
      {!files.length ? <p className={s.muted}>Sube primero el documento al archivero y luego pídele el acuse o la firma.</p> : <>
        <div className={s.formGrid}>
          <label className={s.field}>Documento
            <select value={form.fileId} onChange={e => setForm({...form, fileId: e.target.value})} required>
              <option value="">Elige un documento</option>{files.map(f => <option key={f.id} value={f.id}>{f.filename}</option>)}</select></label>
          <label className={s.field}>Qué necesitas
            <select value={form.kind} onChange={e => setForm({...form, kind: e.target.value})}>
              <option value="ACKNOWLEDGE">Acuse de recibo (leí y acepto)</option><option value="SIGN">Firma electrónica simple</option></select></label>
          <label className={s.field}>Fecha límite (opcional)
            <input type="date" value={form.dueOn} onChange={e => setForm({...form, dueOn: e.target.value})}/></label>
        </div>
        <label className={s.field}>Título (opcional)
          <input value={form.title} maxLength={160} onChange={e => setForm({...form, title: e.target.value})} placeholder="Por ejemplo: Reglamento interno 2027"/></label>
        <label className={s.field}>Mensaje para la persona (opcional)
          <textarea value={form.message} maxLength={500} onChange={e => setForm({...form, message: e.target.value})}/></label>
        <p className={s.muted}>Al pedirlo, el documento queda visible para la persona y bloqueado: nadie puede borrarlo mientras exista la solicitud. Lo que se firma es esta versión exacta.</p>
        <div><button type="submit" className={s.btn} disabled={busy || !form.fileId}>{busy ? "Enviando…" : "Enviar solicitud"}</button></div>
      </>}
    </form>}
  </section>;
}
