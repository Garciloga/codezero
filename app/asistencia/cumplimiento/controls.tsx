"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import s from "../asistencia.module.css";

type Mode = "accept" | "publish" | "export" | "retrieve";
type ExportResponse = { csv?: string; filename?: string; pdfBase64?: string; pdfFilename?: string; sha256?: string; rowCount?: number; integrity?: { sessionCount: number; flaggedSessionCount: number; issueCounts: Record<string, number>; uncoveredShiftCount: number } };
type Result = ExportResponse & { error?: string; notice?: {id:string}; acknowledgement?: {id:string} };

function downloadBlob(bytes: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function ComplianceControls({ organizationId, mode, noticeId, accepted, exportId }: {
  organizationId: string; mode: Mode; noticeId?: string; accepted?: boolean; exportId?: string
}) {
  const router = useRouter();
  const [noticeText, setNoticeText] = useState("");
  const [affirmed, setAffirmed] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [file, setFile] = useState<ExportResponse | null>(null);

  async function submit() {
    if (busy) return;
    setBusy(true); setStatus(""); setFile(null);
    try {
      const payload = { organizationId, action: mode, ...(mode === "accept" ? { noticeId, affirmed } : {}),
        ...(mode === "publish" ? { noticeText } : {}), ...(mode === "export" ? { from, to } : {}),
        ...(mode === "retrieve" ? { exportId } : {}) };
      const response = await fetch("/api/v1/attendance-compliance", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify(payload)
      });
      const data = await response.json() as Result;
      if (!response.ok) { setStatus("No se completó: " + (data.error ?? "ERROR_DESCONOCIDO")); return; }
      if (mode === "export" || mode === "retrieve") {
        setFile(data);
        const review = data.integrity
          ? " Sesiones con alertas de integridad: " + data.integrity.flaggedSessionCount + "/" + data.integrity.sessionCount +
            "; turnos sin sesión identificable: " + data.integrity.uncoveredShiftCount +
            ". Verifica los hallazgos del CSV; cero alertas no equivale a certificación."
          : " Examina el CSV y PDF conservados; no equivalen a certificación.";
        setStatus("Expediente disponible: " + String(data.rowCount ?? "") + " filas. SHA-256: " + (data.sha256 ?? "") + review);
      } else {
        setStatus(mode === "publish" ? "Aviso publicado. Los empleados deben aceptarlo individualmente." : "Tu aceptación quedó registrada.");
        router.refresh();
      }
    } catch {
      setStatus("No se pudo conectar. Reintenta sin asumir que se guardó la operación.");
    } finally {
      setBusy(false);
    }
  }

  if (mode === "accept") return (
    <div className={s.form} style={{marginTop:14}}>
      {accepted ? <p className={s.badge}>Aceptación individual registrada para este aviso</p> : <>
        <label className={s.muted}><input type="checkbox" checked={affirmed} onChange={e => setAffirmed(e.target.checked)}/>
          {" "}Leí el aviso y acepto expresamente el uso de este mecanismo de registro electrónico de jornada.</label>
        <button type="button" className={s.btn} onClick={submit} disabled={!affirmed || !noticeId || busy}>{busy ? "Registrando…" : "Registrar mi aceptación"}</button>
      </>}
      {status && <p className={s.muted} role="status">{status}</p>}
    </div>
  );
  if (mode === "publish") return (
    <div className={s.form} style={{marginTop:14}}>
      <h3>Publicar nueva versión del aviso</h3>
      <p className={s.muted}>El texto debe revisarse con el área laboral de la empresa. Una versión nueva no hereda aceptaciones anteriores.</p>
      <textarea className={s.input} rows={6} maxLength={8000} value={noticeText}
        onChange={e=>setNoticeText(e.target.value)} placeholder="Escribe el acuerdo sobre el mecanismo, alcance, derechos, revisión de registros y medio de aclaración de jornada…" />
      <button type="button" className={s.btn} onClick={submit} disabled={busy || noticeText.trim().length < 50}>{busy ? "Publicando…" : "Publicar aviso versionado"}</button>
      {status && <p className={s.muted} role="status">{status}</p>}
    </div>
  );

  return (
    <div className={s.form} style={{marginTop:12}}>
      {mode === "export" && <div className={s.row}>
        <label className={s.muted}>Desde <input className={s.input} type="date" value={from} onChange={e=>setFrom(e.target.value)} required /></label>
        <label className={s.muted}>Hasta <input className={s.input} type="date" value={to} onChange={e=>setTo(e.target.value)} required /></label>
      </div>}
      <div className={s.row}>
        <button type="button" className={s.btn} onClick={submit}
          disabled={busy || (mode === "export" && (!from || !to || to < from))}>
          {busy ? "Preparando…" : mode === "export" ? "Generar expediente PDF + CSV" : "Recuperar expediente"}
        </button>
        {file?.csv && <button type="button" className={s.btnGhost} onClick={() => downloadBlob(file.csv!, file.filename ?? "registros.csv", "text/csv;charset=utf-8")}>Descargar CSV completo</button>}
        {file?.pdfBase64 && <button type="button" className={s.btnGhost} onClick={() => {
          const bin = atob(file.pdfBase64!);
          const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
          downloadBlob(bytes, file.pdfFilename ?? "resumen.pdf", "application/pdf");
        }}>Descargar PDF resumen</button>}
      </div>
      {status && <p className={s.muted} role="status">{status}</p>}
    </div>
  );
}
