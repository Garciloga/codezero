"use client";

import { useEffect, useState } from "react";
import { createCsvExportTransport } from "../../lib/inventory/csv-transport.mjs";
import { exportFileName, type ExportKind, type ExportRow } from "../../lib/inventory/csv-export.mjs";
import { buildPdf } from "../../lib/inventory/pdf.mjs";
import { inventoryExportPdfBlocks } from "../../lib/inventory/csv-export.mjs";
import type { InventoryRpc } from "../../lib/inventory/workspace.mjs";
import styles from "./inventory.module.css";

type Option = { id: string; name: string };
type AuditRow = {
  id: string; kind: string; actor_name: string; filters: Record<string, unknown>;
  row_count: number; file_hash: string; file_name: string; include_costs: boolean; created_at: string;
};

const button = "rounded-xl border px-3 py-2 text-sm disabled:opacity-50";
const primary = "rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50";
const dateFmt = new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" });

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// Las filas llegan del servidor como JSON sin validar: solo escalares llegan al PDF.
function toExportRow(row: Record<string, unknown>): ExportRow {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k,
    typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v : v == null ? null : String(v)]));
}

export function InventoryExportPanel({ rpc, organizationId, locations, categories }: {
  rpc: InventoryRpc;
  organizationId: string;
  locations: Option[];
  categories: Option[];
}) {
  const [kind, setKind] = useState<ExportKind>("movements");
  const [locationId, setLocationId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [auditError, setAuditError] = useState(false);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  const transport = createCsvExportTransport(rpc, organizationId);
  const cursor = cursors.at(-1) ?? null;
  const needsPeriod = kind === "movements" || kind === "purchases";

  useEffect(() => {
    let active = true;
    setAudit(null); setAuditError(false);
    transport.readExportAudit(cursor, 50).then(({ items, nextCursor: next }) => {
      if (!active) return;
      setAudit(items as AuditRow[]);
      setNextCursor(next);
    }).catch(() => { if (active) setAuditError(true); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, retry]);

  async function onExport() {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await transport.requestExport({
        kind, scope: "operations",
        locationId: locationId || null, categoryId: categoryId || null,
        from: from || null, to: to || null,
      });
      if (!result.ok) { setError(result.message ?? "No se pudo generar la exportación."); return; }
      downloadBlob(result.fileName ?? exportFileName(kind), new Blob([result.csvText ?? ""], { type: "text/csv;charset=utf-8" }));
      setNotice(result.includeCosts
        ? `Exportación lista: ${result.rowCount} filas. La descarga incluye costos porque tienes permiso para verlos.`
        : `Exportación lista: ${result.rowCount} filas. Sin columnas de costo: tu permiso no incluye ver costos.`);
      setRetry((n) => n + 1);
    } catch {
      setError("No se pudo generar la exportación. Reintenta.");
    } finally { setBusy(false); }
  }

  async function onExportPdf() {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await transport.requestExport({
        kind, scope: "operations",
        locationId: locationId || null, categoryId: categoryId || null,
        from: from || null, to: to || null,
      });
      if (!result.ok) { setError(result.message ?? "No se pudo generar la exportación."); return; }
      const blocks = inventoryExportPdfBlocks(
        { kind, file_name: (result.fileName ?? "").replace(/\.csv$/, ".pdf"), file_hash: result.fileHash,
          generated_at: result.generatedAt ?? "", filters: { from: from || null, to: to || null, locationId: locationId || null, categoryId: categoryId || null } },
        (result.rows ?? []).map(toExportRow), { includeCosts: result.includeCosts });
      const pdf = buildPdf(blocks, { title: "Exportación de inventario" });
      downloadBlob((result.fileName ?? exportFileName(kind)).replace(/\.csv$/, ".pdf"),
        new Blob([pdf.buffer as ArrayBuffer], { type: "application/pdf" }));
      setNotice(`Resumen en PDF listo: ${result.rowCount} filas.`);
    } catch {
      setError("No se pudo generar el PDF. Reintenta.");
    } finally { setBusy(false); }
  }

  return <section className="min-w-0 space-y-4" aria-label="Exportaciones auditadas">
    <header>
      <h3 className="text-lg font-semibold">Exportaciones auditadas</h3>
      <p className="text-sm">Cada exportación queda registrada con quién la pidió, cuándo, con qué filtros, cuántas filas y el hash del archivo. Máx. 500 filas por exportación.</p>
    </header>

    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">Tipo
        <select className={button} value={kind} onChange={(e) => setKind(e.target.value as ExportKind)}>
          <option value="products">Catálogo de productos</option>
          <option value="movements">Movimientos de existencias</option>
          <option value="purchases">Órdenes de compra</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm">Ubicación
        <select className={button} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
          <option value="">Todas (con permiso de lectura)</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Categoría
        <select className={button} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Todas</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {needsPeriod ? <>
        <label className="grid gap-1 text-sm">Desde
          <input type="date" className={button} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">Hasta
          <input type="date" className={button} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </> : null}
    </div>

    <div className="flex flex-wrap gap-3">
      <button type="button" className={primary} disabled={busy} onClick={() => void onExport()}>
        {busy ? "Generando…" : "Exportar CSV"}
      </button>
      <button type="button" className={button} disabled={busy} onClick={() => void onExportPdf()}>
        Exportar resumen en PDF
      </button>
    </div>

    {error ? <div role="alert">{error} <button type="button" className="underline" onClick={() => void onExport()}>Reintentar</button></div> : null}
    {notice ? <p role="status" className="text-sm">{notice}</p> : null}

    <div className="space-y-3">
      <h4 className="font-semibold">Historial de exportaciones</h4>
      {auditError ? <div role="alert">No se pudo consultar el historial. <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>Reintentar</button></div>
        : !audit ? <p role="status">Consultando historial…</p>
        : audit.length === 0 ? <p>No hay exportaciones registradas.</p>
        : <div className={styles.table} tabIndex={0} role="region" aria-label="Historial de exportaciones">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Quién</th><th>Filas</th><th>Costos</th><th>Archivo</th></tr></thead>
            <tbody>{audit.map((row) => <tr key={row.id}>
              <td>{dateFmt.format(new Date(row.created_at))}</td>
              <td>{row.kind}</td>
              <td>{row.actor_name}</td>
              <td>{row.row_count}</td>
              <td>{row.include_costs ? "Sí" : "No"}</td>
              <td><span title={`SHA-256: ${row.file_hash}`}>{row.file_name}</span></td>
            </tr>)}</tbody>
          </table>
        </div>}
      {nextCursor ? <button type="button" className={button} onClick={() => setCursors((prev) => [...prev, nextCursor])}>Cargar más</button> : null}
    </div>
  </section>;
}
