"use client";

import LocalizedClient from "../../app/components/localization/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { InventoryRpc } from "../../lib/inventory/workspace.mjs";

const kinds = {
  photo: "Fotografía",
  condition_photo: "Foto de condición",
  invoice: "Factura",
  warranty: "Garantía",
  repair_report: "Informe de reparación",
} as const;
type Kind = keyof typeof kinds;
type Evidence = { id: string; kind: Kind; filename: string; recorded_at: string };
const endpoint = "/api/v1/inventory/evidence";
const field = "block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";

export function InventoryAssetEvidence({ rpc, organizationId, assetId }: {
  rpc: InventoryRpc;
  organizationId: string;
  assetId: string;
}) {
  const [files, setFiles] = useState<Evidence[] | null>(null);
  const [error, setError] = useState(false);
  const [upload, setUpload] = useState({ allowed: false, can_view_cost: false });
  const [retry, setRetry] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<Kind>("photo");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const request = useRef<string | null>(null);
  const inFlight = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setError(false);
    if (!cursor) setFiles(null);
    const args = { p_org: organizationId, p_asset: assetId };
    Promise.all([
      rpc("inventory_evidence_access", { ...args, p_kind: "list", p_before: cursor }),
      rpc("inventory_evidence_access", { ...args, p_kind: "upload" }),
    ]).then(([list, access]) => {
      if (!active) return;
      if (list.error || !Array.isArray(list.data)) throw Error("Evidence unavailable");
      const batch = list.data as Evidence[];
      setFiles(previous => cursor ? [...(previous ?? []), ...batch] : batch);
      setUpload(access.error ? { allowed: false, can_view_cost: false } : access.data as typeof upload);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [rpc, organizationId, assetId, cursor, retry]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !file) return;
    if (file.size < 1 || file.size > 4 * 1024 * 1024) {
      setNotice({ ok: false, text: "El archivo debe ocupar entre 1 byte y 4 MB." });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    request.current ??= crypto.randomUUID();
    try {
      const params = new URLSearchParams({ empresa: organizationId, assetId, kind, filename: file.name, requestId: request.current });
      const response = await fetch(`${endpoint}?${params}`, { method: "POST", body: file });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw Error(body?.error === "INVALID_EVIDENCE_FORMAT"
          ? "Usa un archivo JPEG, PNG o PDF válido. Para fotografías usa JPEG o PNG."
          : "No se pudo confirmar la evidencia. Reintenta con el mismo archivo.");
      }
      request.current = null;
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setCursor(null);
      setRetry(n => n + 1);
      setNotice({ ok: true, text: "Evidencia guardada." });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : "No se pudo guardar la evidencia." });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <LocalizedClient><section className="min-w-0 space-y-3 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700" aria-label="Fotografías y evidencias">
    <h3 className="font-semibold">Fotografías y evidencias</h3>
    {error ? <p role="alert">No se pudieron consultar las evidencias. <button type="button" className="underline" onClick={() => { setCursor(null); setRetry(n => n + 1); }}>Reintentar</button></p>
      : !files ? <p role="status">Consultando evidencias…</p>
      : files.length === 0 ? <p className="text-sm">Sin evidencias registradas.</p>
      : <ul className="space-y-2">{files.map(item => <li key={item.id} className="text-sm">
        <a translate="no" className="font-medium underline" href={`${endpoint}?${new URLSearchParams({ empresa: organizationId, assetId, fileId: item.id })}`} referrerPolicy="no-referrer">{item.filename}</a>
        <span className="block text-xs opacity-80">{kinds[item.kind]} · {new Date(item.recorded_at).toLocaleDateString("es-MX")}</span>
      </li>)}</ul>}
    {files?.length && files.length % 50 === 0 && files.at(-1)?.id !== cursor ? <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={() => setCursor(files.at(-1)?.id ?? null)}>Cargar más evidencias</button> : null}
    {upload.allowed ? <form onSubmit={submit} className="space-y-3">
      <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="text-sm">Tipo de evidencia<select className={field} value={kind} onChange={event => { request.current = null; setKind(event.target.value as Kind); }}>
          {Object.entries(kinds).filter(([id]) => id !== "invoice" || upload.can_view_cost).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="text-sm">Archivo (máx. 4 MB)<input ref={fileInput} type="file" className={field} accept={kind === "photo" || kind === "condition_photo" ? "image/jpeg,image/png" : "image/jpeg,image/png,application/pdf"} required onChange={event => { request.current = null; setFile(event.target.files?.[0] ?? null); }} /></label>
      </fieldset>
      <button type="submit" disabled={busy} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Subiendo…" : "Guardar evidencia"}</button>
      {notice ? <p className="text-sm" role={notice.ok ? "status" : "alert"}>{notice.text}</p> : null}
    </form> : null}
  </section></LocalizedClient>;
}
