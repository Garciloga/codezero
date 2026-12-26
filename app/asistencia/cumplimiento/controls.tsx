"use client";

import LocalizedClient from "../../components/localization/client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import s from "../asistencia.module.css";
import { Button, Checkbox, DatePicker, TextArea } from "../../ui";

type Mode = "accept" | "publish" | "export" | "retrieve";
type ExportResponse = { csv?: string; filename?: string; pdfBase64?: string; pdfFilename?: string; sha256?: string; rowCount?: number };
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
        setFile(data); setStatus("Expediente disponible: " + String(data.rowCount ?? "") + " filas. SHA-256: " + (data.sha256 ?? ""));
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
    <LocalizedClient><div className={s.form} style={{marginTop:14}}>
      {accepted ? <p className={s.badge}>Aceptación individual registrada para este aviso</p> : <>
        <Checkbox isSelected={affirmed} onChange={setAffirmed}>Leí el aviso y acepto expresamente el uso de este mecanismo de registro electrónico de jornada.</Checkbox>
        <Button onClick={submit} disabled={!affirmed || !noticeId || busy}>{busy ? "Registrando…" : "Registrar mi aceptación"}</Button>
      </>}
      {status && <p className={s.muted} role="status">{status}</p>}
    </div></LocalizedClient>
  );
  if (mode === "publish") return (
    <LocalizedClient><div className={s.form} style={{marginTop:14}}>
      <h3>Publicar nueva versión del aviso</h3>
      <p className={s.muted}>El texto debe revisarse con el área laboral de la empresa. Una versión nueva no hereda aceptaciones anteriores.</p>
      <TextArea label="Texto del aviso" rows={6} maxLength={8000} value={noticeText} onChange={setNoticeText} placeholder="Escribe el acuerdo sobre el mecanismo, alcance, derechos, revisión de registros y medio de aclaración de jornada…" hint="Mínimo 50 caracteres." />
      <Button onClick={submit} disabled={busy || noticeText.trim().length < 50}>{busy ? "Publicando…" : "Publicar aviso versionado"}</Button>
      {status && <p className={s.muted} role="status">{status}</p>}
    </div></LocalizedClient>
  );

  return (
    <LocalizedClient><div className={s.form} style={{marginTop:12}}>
      {mode === "export" && <div className={s.row}>
        <DatePicker label="Desde" className={s.muted} valueText={from} onTextChange={e=>setFrom(e)} mark="required" />
        <DatePicker label="Hasta" className={s.muted} valueText={to} onTextChange={e=>setTo(e)} mark="required" />
      </div>}
      <div className={s.row}>
        <Button onClick={submit} disabled={busy || (mode === "export" && (!from || !to || to < from))}>
          {busy ? "Preparando…" : mode === "export" ? "Generar expediente PDF + CSV" : "Recuperar expediente"}
        </Button>
        {file?.csv && <Button variant="secondary" onClick={() => downloadBlob(file.csv!, file.filename ?? "registros.csv", "text/csv;charset=utf-8")}>Descargar CSV completo</Button>}
        {file?.pdfBase64 && <Button variant="secondary" onClick={() => {
          const bin = atob(file.pdfBase64!);
          const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
          downloadBlob(bytes, file.pdfFilename ?? "resumen.pdf", "application/pdf");
        }}>Descargar PDF resumen</Button>}
      </div>
      {status && <p className={s.muted} role="status">{status}</p>}
    </div></LocalizedClient>
  );
}
