"use client";

import { useRef, useState, type FormEvent } from "react";
import s from "../asistencia.module.css";
import { Button, Checkbox, DatePicker, Select } from "../../ui";

const endpoint = "/api/v1/timecards/history/export";
const formats = { csv: "CSV", xlsx: "Excel", pdf: "PDF" } as const;
type Format = keyof typeof formats;
// Full button labels written out, so the Nara usage guide can quote them word for word.
const EXPORT_LABELS: Record<Format, string> = { csv: "Exportar CSV", xlsx: "Exportar Excel", pdf: "Exportar PDF" };
const REQUEST_LABELS: Record<Format, string> = { csv: "Solicitar CSV", xlsx: "Solicitar Excel", pdf: "Solicitar PDF" };
type Preview = {
  headers: string[];
  rows: (string | number | null)[][];
  total: number;
  limits: Record<Format, number>;
};
const messages: Record<number, string> = {
  400: "Revisa los filtros y el periodo. Indica un rango de hasta 62 días.",
  401: "Vuelve a iniciar sesión para consultar el reporte.",
  403: "Tu cuenta ya no tiene permiso para consultar el reporte.",
  413: "La consulta supera el límite o está incompleta. Acorta el periodo o filtra por estado.",
  422: "El PDF contiene caracteres no compatibles. Usa Excel o CSV.",
  429: "Se alcanzó el límite de solicitudes. Espera antes de volver a intentar.",
};

type Report = { id: string; state: string; from: string; to: string; format: Format; partCount: number | null; retryOf?: string };
const reportStates: Record<string, string> = {
  queued:"En cola", running:"En generación", succeeded:"Listo", failed:"En espera de reintento",
  dead:"Falló", cancelled:"Cancelado",
};

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Option = { id: string; name: string };
export function AttendanceReport({ organizationId, branches, departments, rotationPlans, teams, supervisors, queueEnabled }: {
  organizationId: string;
  queueEnabled: boolean;
  branches: Option[] | null;
  departments: Option[] | null;
  rotationPlans: Option[] | null;
  teams: Option[] | null;
  supervisors: Option[] | null;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [queued, setQueued] = useState(false);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyNotice, setHistoryNotice] = useState("");
  const retryRequest = useRef<{body: string; key: string} | null>(null);
  const organizationQuery = new URLSearchParams({organizationId}).toString();
  const retriedReports = new Set(reports?.map(report => report.retryOf));

  async function refreshReports() {
    setHistoryBusy(true);
    setHistoryError("");
    try {
      const response = await fetch(endpoint+"?"+organizationQuery+"&action=requests",{cache:"no-store"});
      if (!response.ok) {
        setHistoryError(messages[response.status] ?? "No se pudo actualizar el historial de reportes.");
        return;
      }
      const payload = await response.json() as {reports: Report[]};
      setReports(payload.reports);
    } catch {
      setHistoryError("No se pudo actualizar el historial. Comprueba tu conexión.");
    } finally {
      setHistoryBusy(false);
    }
  }

  async function downloadReport(event: FormEvent<HTMLFormElement>, report: Report) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const manifest = submitter instanceof HTMLButtonElement && submitter.value === "manifest";
    const part = manifest ? "" : String(new FormData(event.currentTarget).get("part") ?? "");
    const query = new URLSearchParams({organizationId, action:"download", reportId:report.id});
    if (part) query.set("part",part);
    setHistoryError("");
    setHistoryBusy(true);
    try {
      const response = await fetch(endpoint+"?"+query,{cache:"no-store"});
      if (!response.ok || !response.headers.get("content-disposition")?.startsWith("attachment;")) {
        setHistoryError(messages[response.status] ?? "No se pudo descargar el archivo. Actualiza el historial y vuelve a intentar.");
        return;
      }
      saveFile(await response.blob(),part ? `asistencia-${part.padStart(3,"0")}.${report.format}` : "manifest.json");
    } catch {
      setHistoryError("La descarga se interrumpió. Comprueba tu conexión y vuelve a intentar.");
    } finally {
      setHistoryBusy(false);
    }
  }

  async function retryReport(report: Report) {
    const query = new URLSearchParams({organizationId,action:"retry",reportId:report.id});
    setHistoryBusy(true);
    setHistoryError("");
    setHistoryNotice("");
    try {
      const response = await fetch(endpoint+"?"+query,{method:"POST"});
      if (response.status !== 202) {
        setHistoryError(messages[response.status] ?? "No se pudo reintentar la exportación. Actualiza el historial y vuelve a intentar.");
        return;
      }
      setHistoryNotice("Se solicitó una exportación con el mismo periodo y filtros.");
      await refreshReports();
    } catch {
      setHistoryError("No se pudo confirmar el reintento. Comprueba tu conexión y vuelve a intentar.");
    } finally {
      setHistoryBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const format = submitter instanceof HTMLButtonElement ? submitter.value : "preview";
    const fields = new FormData(event.currentTarget);
    const params = new URLSearchParams({ organizationId, scope: "organization", format });
    for (const field of ["desde", "hasta", "status", "branchId", "departmentId", "verifiedBranchId", "employeeNumber", "rotationPlanId", "teamId", "supervisorId", "incidents", "departmentScope"]) params.set(field, String(fields.get(field) ?? ""));
    setPending(true);
    setError("");
    setNotice("");
    if (format === "preview") setPreview(null);
    try {
      if (queueEnabled && queued && format !== "preview") {
        const body = JSON.stringify({from:params.get("desde"),to:params.get("hasta"),format,
          status:params.get("status") || null,branchId:params.get("branchId") || null,
          departmentId:params.get("departmentId") || null,verifiedBranchId:params.get("verifiedBranchId") || null,
          employeeNumber:params.get("employeeNumber") || null,rotationPlanId:params.get("rotationPlanId") || null,
          teamId:params.get("teamId") || null,supervisorId:params.get("supervisorId") || null,
          incidents:params.get("incidents") || null,departmentScope:params.get("departmentScope") || null});
        if (retryRequest.current?.body !== body) retryRequest.current = {body,key:crypto.randomUUID()};
        const response = await fetch(endpoint+"?"+organizationQuery,{
          method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":retryRequest.current.key},body,
        });
        if (response.status !== 202) {
          setError(messages[response.status] ?? "No se pudo solicitar el reporte. Vuelve a intentar.");
          return;
        }
        retryRequest.current = null;
        setNotice("Reporte solicitado. Consulta el avance en Historial de exportaciones.");
        await refreshReports();
        return;
      }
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
      saveFile(await response.blob(),"tarjetas-asistencia-" + params.get("desde") + "-" + params.get("hasta") + "." + format);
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
    {(branches === null || departments === null || rotationPlans === null || teams === null || supervisors === null) && <p role="alert">Hay filtros de organización que no se pudieron cargar.</p>}
    <form method="get" action={endpoint} onSubmit={submit} onChange={() => { setPreview(null); setError(""); setNotice(""); }}>
      <fieldset disabled={pending || historyBusy} className={s.row + " " + s.reportFilters}>
        <input type="hidden" name="organizationId" value={organizationId}/>
        <input type="hidden" name="scope" value="organization"/>
        <DatePicker label="Desde" name="desde" isRequired />
        <DatePicker label="Hasta" name="hasta" isRequired />
        <label>Número de empleado <input name="employeeNumber" pattern="[A-Za-z0-9_.\-]{1,40}" maxLength={40}
          title="Número exacto. Conserva los ceros iniciales."/></label>
        <Select label="Rotación del turno" name="rotationPlanId" isDisabled={rotationPlans === null} defaultValue="" options={[{ id: String(""), label: "Todas" }, ...(rotationPlans?.map((option) => ({ id: String(option.id), label: option.name })) ?? [])]} />
        <Select label="Estado" name="status" defaultValue="" options={[{ id: "", label: "Todos" }, { id: "CALCULATED", label: "Calculada" }, { id: "NEEDS_REVIEW", label: "Requiere revisión" }, { id: "APPROVED", label: "Aprobada" }]} />
        <Select label="Sucursal del turno" name="branchId" isDisabled={branches === null} defaultValue="" options={[{ id: String(""), label: "Todas" }, ...(branches?.map((option) => ({ id: String(option.id), label: option.name })) ?? [])]} />
        <Select label="Sucursal verificada de entrada" name="verifiedBranchId" isDisabled={branches === null} defaultValue="" options={[{ id: String(""), label: "Todas" }, ...(branches?.map((option) => ({ id: String(option.id), label: option.name })) ?? [])]} />
        <Select label="Departamento" name="departmentId" isDisabled={departments === null} defaultValue="" options={[{ id: String(""), label: "Todos" }, ...(departments?.map((option) => ({ id: String(option.id), label: option.name })) ?? [])]} />
        <Select label="Departamento según" name="departmentScope" defaultValue="" options={[{ id: "", label: "El actual de cada persona" }, { id: "historical", label: "El que tenía en la fecha de la tarjeta" }]} />
        <Select label="Equipo actual" name="teamId" isDisabled={teams === null} defaultValue="" options={[{ id: String(""), label: "Todos" }, ...(teams?.map((option) => ({ id: String(option.id), label: option.name })) ?? [])]} />
        <Select label="Supervisor directo actual" name="supervisorId" isDisabled={supervisors === null} defaultValue="" options={[{ id: String(""), label: "Todos" }, ...(supervisors?.map((option) => ({ id: String(option.id), label: option.name })) ?? [])]} />
        <Select label="Incidencias" name="incidents" defaultValue="" options={[{ id: "", label: "Todas las tarjetas" }, { id: "PENDING", label: "Solo con incidencias pendientes" }]} />
        {queueEnabled && <Checkbox isSelected={queued} onChange={event=>setQueued(event)}>Generar en cola</Checkbox>}
        <Button variant="secondary" type="submit" name="format" value="preview">Vista previa</Button>
        {(Object.keys(formats) as Format[]).map(format =>
          <Button variant="secondary" type="submit" name="format" key={format} value={format}>{(queueEnabled && queued ? REQUEST_LABELS : EXPORT_LABELS)[format]}</Button>)}
      </fieldset>
    </form>
    {pending && <p role="status">Consultando tarjetas de asistencia…</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {preview && <>
      <p role="status">{preview.total === 0 ? "No hay tarjetas para los filtros seleccionados." :
        "Vista previa de " + preview.rows.length + " de " + preview.total + " tarjetas."}</p>
      {queueEnabled && preview.total > preview.limits.pdf && <p className={s.muted}>Si la descarga directa supera el límite, activa «Generar en cola».</p>}
      {!queueEnabled && preview.total > preview.limits.pdf && <p className={s.muted}>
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
    <section aria-labelledby="historial-exportaciones">
      <h3 id="historial-exportaciones">Historial de exportaciones</h3>
      <Button variant="secondary" disabled={historyBusy || pending} onClick={refreshReports}>
        {reports === null ? "Consultar historial" : "Actualizar historial"}
      </Button>
      {historyBusy && <p role="status">Procesando solicitud…</p>}
      {historyError && <p role="alert">{historyError}</p>}
      {historyNotice && <p role="status">{historyNotice}</p>}
      {reports?.length === 0 && <p>No hay exportaciones solicitadas.</p>}
      {reports && reports.length > 0 && <div className={s.tableWrap}><table className={s.table}>
        <caption>Últimas 25 solicitudes de tu cuenta</caption>
        <thead><tr><th scope="col">Periodo</th><th scope="col">Formato</th><th scope="col">Estado</th><th scope="col">Archivos</th></tr></thead>
        <tbody>{reports.map(report => <tr key={report.id}>
          <td>{report.from} a {report.to}</td><td>{formats[report.format]}</td><td>{reportStates[report.state] ?? report.state}</td>
          <td>{report.state === "dead" && (retriedReports.has(report.id) ? "Reintento solicitado" : queueEnabled &&
            <Button variant="secondary" disabled={historyBusy || pending} onClick={() => retryReport(report)}>
              Reintentar exportación
            </Button>)}
          {report.state === "succeeded" && report.partCount !== null && <form onSubmit={event => downloadReport(event,report)}>
            <fieldset className={s.row + " " + s.reportFilters} disabled={historyBusy || pending}>
              <Button variant="secondary" type="submit" value="manifest" formNoValidate>Descargar manifiesto</Button>
              {report.partCount > 0 && <>
                <label>Parte (de {report.partCount}) <input name="part" type="number" min={1} max={report.partCount} defaultValue={1} required/></label>
                <Button variant="secondary" type="submit" value="part">Descargar parte</Button>
              </>}
            </fieldset>
          </form>}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
  </section>;
}
