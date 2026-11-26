"use client";

import { useState, type FormEvent } from "react";
import s from "../asistencia.module.css";

const endpoint = "/api/v1/timecards/history/export";
const formats = { csv: "CSV", xlsx: "Excel", pdf: "PDF" } as const;
type Format = keyof typeof formats;
type Preview = {
  headers: string[];
  rows: (string | number | null)[][];
  total: number;
  limits: Record<Format, number>;
};
const messages: Record<number, string> = {
  400: "Revisa el periodo. Indica un rango válido de hasta 62 días.",
  401: "Vuelve a iniciar sesión para consultar el reporte.",
  403: "Tu cuenta ya no tiene permiso para consultar el reporte.",
  413: "La consulta supera el límite o está incompleta. Acorta el periodo o filtra por estado.",
  422: "El PDF contiene caracteres no compatibles. Usa Excel o CSV.",
  429: "Se alcanzó el límite de solicitudes. Espera antes de volver a intentar.",
};

type Option = { id: string; name: string };
export function AttendanceReport({ organizationId, branches, departments }: {
  organizationId: string;
  branches: Option[] | null;
  departments: Option[] | null;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const format = submitter instanceof HTMLButtonElement ? submitter.value : "preview";
    const fields = new FormData(event.currentTarget);
    const params = new URLSearchParams({ organizationId, scope: "organization", format });
    for (const field of ["desde", "hasta", "status", "branchId", "departmentId", "verifiedBranchId"]) params.set(field, String(fields.get(field) ?? ""));
    setPending(true);
    setError("");
    setNotice("");
    if (format === "preview") setPreview(null);
    try {
      const response = await fetch(endpoint + "?" + params, { cache: "no-store" });
      if (!response.ok) {
        setError(messages[response.status] ?? "No se pudo consultar el reporte. Vuelve a intentar.");
        return;
      }
      if (format === "preview") {
        if (!response.headers.get("content-type")?.startsWith("application/json")) {
          setError("No se recibió la vista previa. Actualiza la página y vuelve a intentar.");
          return;
        }
        setPreview(await response.json() as Preview);
        return;
      }
      if (!response.headers.get("content-disposition")?.startsWith("attachment;")) {
        setError("No se recibió el archivo esperado. Actualiza la página y vuelve a intentar.");
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "tarjetas-asistencia-" + params.get("desde") + "-" + params.get("hasta") + "." + format;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Se inició la descarga.");
    } catch {
      setError("No se pudo consultar el reporte. Comprueba tu conexión y vuelve a intentar.");
    } finally {
      setPending(false);
    }
  }

  return <section className={s.panel} aria-labelledby="reporte-tarjetas">
    <h2 id="reporte-tarjetas">Reporte de tarjetas de asistencia</h2>
    <p>Consulta los horarios efectivos y minutos calculados de la empresa. Selecciona un periodo de hasta 62 días.</p>
    <p className={s.muted}>La sucursal se toma del turno programado. El departamento corresponde a la asignación actual.</p>
    {(branches === null || departments === null) && <p role="alert">Hay filtros de organización que no se pudieron cargar.</p>}
    <form method="get" action={endpoint} onSubmit={submit} onChange={() => { setPreview(null); setError(""); setNotice(""); }}>
      <fieldset disabled={pending} className={s.row + " " + s.reportFilters}>
        <input type="hidden" name="organizationId" value={organizationId}/>
        <input type="hidden" name="scope" value="organization"/>
        <label>Desde <input type="date" name="desde" required/></label>
        <label>Hasta <input type="date" name="hasta" required/></label>
        <label>Estado <select name="status" defaultValue="">
          <option value="">Todos</option>
          <option value="CALCULATED">Calculada</option>
          <option value="NEEDS_REVIEW">Requiere revisión</option>
          <option value="APPROVED">Aprobada</option>
        </select></label>
        <label>Sucursal del turno <select name="branchId" disabled={branches === null} defaultValue="">
          <option value="">Todas</option>
          {branches?.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select></label>
        <label>Sucursal verificada de entrada <select name="verifiedBranchId" disabled={branches === null} defaultValue="">
          <option value="">Todas</option>
          {branches?.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select></label>
        <label>Departamento actual <select name="departmentId" disabled={departments === null} defaultValue="">
          <option value="">Todos</option>
          {departments?.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select></label>
        <button className={s.btnGhost} name="format" value="preview">Vista previa</button>
        {(Object.keys(formats) as Format[]).map(format =>
          <button className={s.btnGhost} name="format" key={format} value={format}>Exportar {formats[format]}</button>)}
      </fieldset>
    </form>
    {pending && <p role="status">Consultando tarjetas de asistencia…</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {preview && <>
      <p role="status">{preview.total === 0 ? "No hay tarjetas para los filtros seleccionados." :
        "Vista previa de " + preview.rows.length + " de " + preview.total + " tarjetas."}</p>
      {preview.total > preview.limits.pdf && <p className={s.muted}>
        {preview.total > preview.limits.csv
          ? "Acorta el periodo o filtra por estado para exportar hasta " + preview.limits.csv + " tarjetas."
          : "PDF admite hasta " + preview.limits.pdf + " tarjetas. Para este resultado usa CSV o Excel."}
      </p>}
      {preview.rows.length > 0 && <div className={s.tableWrap}><table className={s.table}>
        <caption>Tarjetas de asistencia del periodo seleccionado</caption>
        <thead><tr>{preview.headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
        <tbody>{preview.rows.map((row, index) => <tr key={index}>
          {row.map((cell, column) => <td key={column}>{cell ?? "—"}</td>)}
        </tr>)}</tbody>
      </table></div>}
    </>}
  </section>;
}
