"use client";

import { useState } from "react";
import { buildCsvTemplate, CSV_IMPORT_TEMPLATES, type CsvImportTemplate } from "../../lib/inventory/csv-import.mjs";
import { createCsvImportTransport, newRequestId } from "../../lib/inventory/csv-transport.mjs";
import type { InventoryRpc } from "../../lib/inventory/workspace.mjs";
import styles from "./inventory.module.css";

type RowError = { row: number; column: string | null; code: string; message: string };

const button = "rounded-xl border px-3 py-2 text-sm disabled:opacity-50";
const primary = "rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50";

function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export function InventoryCsvImport({ rpc, organizationId }: { rpc: InventoryRpc; organizationId: string }) {
  const [template, setTemplate] = useState<CsvImportTemplate>("products");
  const [fileName, setFileName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [requestId, setRequestId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [simulation, setSimulation] = useState<{
    batchId: string | null; totalRows: number; validRows: unknown[];
    errors: RowError[]; errorCount: number; canApply: boolean;
  } | null>(null);
  const [applied, setApplied] = useState<number | null>(null);

  const transport = createCsvImportTransport(rpc, organizationId);
  const spec = CSV_IMPORT_TEMPLATES[template];

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(""); setSimulation(null); setApplied(null);
    setFileName(file.name);
    setCsvText(await file.text());
    setRequestId("");
  }

  async function onSimulate() {
    if (!csvText) { setError("Elige primero un archivo CSV."); return; }
    setBusy(true); setError("");
    try {
      const id = newRequestId();
      setRequestId(id);
      const result = await transport.simulate({ template, csvText, requestId: id });
      if (!result.ok) { setError(result.message ?? "No se pudo simular la importación."); return; }
      setSimulation({
        batchId: result.batchId ?? null,
        totalRows: result.totalRows ?? 0,
        validRows: [...(result.validRows ?? [])],
        errors: [...(result.errors ?? [])],
        errorCount: result.errorCount ?? 0,
        canApply: result.canApply ?? false,
      });
    } catch {
      setError("No se pudo simular la importación. Reintenta sin cambiar el archivo.");
    } finally { setBusy(false); }
  }

  async function onApply() {
    if (!simulation?.canApply || !requestId) return;
    setBusy(true); setError("");
    try {
      const result = await transport.apply({ requestId });
      if (!result.ok) { setError(result.message ?? "No se pudo aplicar la importación."); return; }
      setApplied(result.appliedRows ?? 0);
    } catch {
      setError("No se pudo aplicar la importación. Reintenta con el mismo archivo: el lote no se duplica.");
    } finally { setBusy(false); }
  }

  return <section className="min-w-0 space-y-4" aria-label="Importación CSV">
    <header>
      <h3 className="text-lg font-semibold">Importación CSV</h3>
      <p className="text-sm">Simula primero: la importación solo se aplica si todas las filas son válidas. Se aplica completa o no se aplica nada.</p>
    </header>

    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">Plantilla
        <select className={button} value={template} onChange={(e) => { setTemplate(e.target.value as CsvImportTemplate); setSimulation(null); setApplied(null); }}>
          <option value="products">Alta de productos</option>
          <option value="stock">Movimientos de existencias</option>
        </select>
      </label>
      <button type="button" className={button} onClick={() => downloadText(`plantilla-${template}.csv`, buildCsvTemplate(template))}>
        Descargar plantilla
      </button>
      <span className="text-xs">Columnas: {spec.columns.join(", ")}</span>
    </div>

    <label className="grid gap-1 text-sm">Archivo CSV (máx. 1 MB, 1.000 filas)
      <input type="file" accept=".csv,text/csv" onChange={(e) => void onFile(e.target.files?.[0])} />
    </label>
    {fileName ? <p className="text-sm">Archivo: {fileName}</p> : null}

    <div className="flex flex-wrap gap-3">
      <button type="button" className={primary} disabled={busy || !csvText} onClick={() => void onSimulate()}>
        {busy ? "Simulando…" : "Simular importación"}
      </button>
      <button type="button" className={primary} disabled={busy || !simulation?.canApply || applied !== null} onClick={() => void onApply()}>
        {busy ? "Aplicando…" : "Confirmar y aplicar lote"}
      </button>
    </div>

    {error ? <div role="alert">{error} <button type="button" className="underline" onClick={() => void onSimulate()}>Reintentar simulación</button></div> : null}

    {applied !== null ? <p role="status" className="rounded-xl border border-emerald-700 px-3 py-2 text-sm">
      Importación aplicada: {applied} filas registradas en el libro mayor.
    </p> : null}

    {simulation ? <div className="space-y-3">
      <p role="status" className="text-sm">
        Simulación: {simulation.totalRows} filas · {simulation.validRows.length} válidas · {simulation.errorCount} errores.
        {simulation.canApply ? " El lote está listo para aplicar." : " Corrige el archivo y vuelve a simular: con errores no se aplica nada."}
      </p>
      {simulation.errors.length > 0 ? <div className={styles.table} tabIndex={0} role="region" aria-label="Errores por fila">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead><tr><th>Fila</th><th>Columna</th><th>Error</th></tr></thead>
          <tbody>{simulation.errors.map((e, i) => <tr key={`${e.row}-${e.column}-${i}`}>
            <td>{e.row}</td><td>{e.column ?? "—"}</td><td>{e.message}</td>
          </tr>)}</tbody>
        </table>
        {simulation.errorCount > simulation.errors.length ? <p className="text-sm">Se muestran los primeros {simulation.errors.length} de {simulation.errorCount} errores.</p> : null}
      </div> : null}
      {simulation.validRows.length > 0 ? <details>
        <summary className="cursor-pointer text-sm">Vista previa (primeras 10 filas válidas)</summary>
        <pre className="overflow-auto text-xs">{JSON.stringify(simulation.validRows.slice(0, 10), null, 2)}</pre>
      </details> : null}
    </div> : null}
  </section>;
}
