"use client";
import { useEffect, useState, type FormEvent } from "react";

type EmployeeRow = {
  id: string; employee_code: string; full_name: string; email: string;
  job_title: string; department: string | null; team: string | null;
  start_date: string; status: "pending"|"active"|"inactive";
  invitation_status: string; version: number;
  license_release_on_renewal: boolean;
};
type ImportPreview = { total: number; valid: EmployeeRow[]; errors: { row: number; code: string }[]; canImport: boolean };
type ApiResult = Record<string, unknown>;
function message(result: ApiResult) {
  return typeof result.error === "string" ? result.error : "Operación completada";
}
function formBody(form: HTMLFormElement) { return new FormData(form); }

export default function HrWorkspace({ organizationId }: { organizationId: string }) {
  const root = "/api/hr-employees/" + organizationId;
  const [records, setRecords] = useState<EmployeeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("pending");
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(root + "/employees?page=" + page + "&status=" + status, {
      credentials: "same-origin", cache: "no-store", signal: controller.signal,
    }).then(async response => {
      const result = await response.json() as ApiResult;
      if (!response.ok) throw Error(message(result));
      if (controller.signal.aborted) return;
      setRecords((result.employees ?? []) as EmployeeRow[]);
      setTotal(Number(result.total ?? 0));
      setSelected([]);
    }).catch(error => {
      if (!controller.signal.aborted) setNotice(String(error));
    });
    return () => controller.abort();
  }, [root, page, status, refresh]);

  async function send(path: string, body: FormData): Promise<ApiResult> {
    const response = await fetch(root + path, {
      method: "POST", credentials: "same-origin", body, cache: "no-store",
    });
    const data = await response.json() as ApiResult;
    if (!response.ok) throw Error(message(data));
    return data;
  }
  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true); setNotice("");
    try {
      await send("/employees", formBody(form));
      form.reset();
      setNotice("Expediente creado. La invitación permanece pendiente.");
      setStatus("pending"); setPage(1); setRefresh(value => value + 1);
    } catch (error) { setNotice(String(error)); }
    finally { setBusy(false); }
  }
  async function onFile(action: "preview" | "import") {
    if (!file) return;
    setBusy(true); setNotice("");
    const data = new FormData(); data.set("file", file);
    try {
      const result = await send("/" + action, data);
      if (action === "preview") {
        setPreview(result as unknown as ImportPreview);
        setNotice("Vista previa validada. No se ha registrado ningún empleado.");
      } else {
        setNotice("Importados " + String(result.created ?? 0) + " expedientes. Invitaciones pendientes.");
        setPreview(null); setFile(null); setPage(1); setStatus("pending");
        setRefresh(value => value + 1);
      }
    } catch (error) {
      setNotice(String(error));
      if (action === "preview") setPreview(null);
    } finally { setBusy(false); }
  }
  async function onAction(event: FormEvent<HTMLFormElement>, employeeId: string) {
    event.preventDefault();
    setBusy(true); setNotice("");
    try {
      const result = await send("/employees/" + employeeId, formBody(event.currentTarget));
      setNotice("Movimiento laboral registrado. Versión " + String(result.version ?? ""));
      setRefresh(value => value + 1);
    } catch (error) { setNotice(String(error)); }
    finally { setBusy(false); }
  }
  async function requestInvitations() {
    if (!selected.length) return;
    setBusy(true); setNotice("");
    const body = new FormData(); body.set("employeeIds", JSON.stringify(selected));
    try {
      const result = await send("/invitations", body);
      setNotice(String((result.requests as unknown[] | undefined)?.length ?? 0) +
        " solicitudes registradas. No se enviaron correos.");
      setRefresh(value => value + 1);
    } catch (error) { setNotice(String(error)); }
    finally { setBusy(false); }
  }

  return <div>
    <section className="card">
      <h2>Alta individual</h2>
      <form onSubmit={onCreate}>
        <label>Código de empleado<input name="code" required maxLength={40}/></label>
        <label>Nombre completo<input name="fullName" required maxLength={160}/></label>
        <label>Correo laboral<input name="email" type="email" required maxLength={254}/></label>
        <label>Puesto<input name="jobTitle" required maxLength={120}/></label>
        <label>Departamento<input name="department" maxLength={120}/></label>
        <label>Equipo<input name="team" maxLength={120}/></label>
        <label>Fecha de ingreso<input name="startDate" type="date" required/></label>
        <button className="btn" type="submit" disabled={busy}>Guardar expediente pendiente</button>
      </form>
    </section>
    <section className="card">
      <h2>Importar plantilla</h2>
      <p>Formato CSV o Excel (.xlsx), máximo 2,000 empleados por lote. La vista previa no crea cuentas ni envía invitaciones.</p>
      <p>Columnas: <code>code,full_name,email,job_title,department,team,start_date</code></p>
      <input type="file" accept=".csv,.xlsx" aria-label="Archivo de empleados"
        onChange={event => { setFile(event.target.files?.[0] ?? null); setPreview(null); }}/>
      <button className="btn secondary" disabled={busy || !file}
        onClick={() => void onFile("preview")}>Validar y previsualizar</button>
      {preview && <div aria-live="polite">
        <p>Registros leídos: {preview.total} · Válidos: {preview.valid.length} · Errores: {preview.errors.length}</p>
        {preview.errors.slice(0, 30).map((error, index) =>
          <p key={index}>Fila {error.row}: {error.code}</p>)}
        {preview.valid.slice(0, 10).map((item, index) =>
          <p key={index}>{String((item as unknown as {code?: string}).code ?? "")} · {String((item as unknown as {fullName?: string}).fullName ?? "")}</p>)}
        <button className="btn" disabled={busy || !preview.canImport || preview.valid.length === 0}
          onClick={() => void onFile("import")}>Confirmar importación</button>
      </div>}
    </section>
    <section className="card">
      <h2>Plantilla y movimientos</h2>
      <label>Estado
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
          <option value="pending">Pendientes</option>
          <option value="active">Activos</option>
          <option value="inactive">Inactivos</option>
        </select>
      </label>
      <p>{total} empleados · Página {page}</p>
      {status === "pending" && <button className="btn secondary" disabled={busy || !selected.length}
        onClick={() => void requestInvitations()}>Registrar solicitudes de invitación ({selected.length})</button>}
      {records.map(row => <div className="card" key={row.id}>
        <h3>{row.full_name} · {row.employee_code}</h3>
        <p>{row.email} · {row.status} · Invitación: {row.invitation_status}</p>
        {status === "pending" && row.invitation_status === "prepared" &&
          <label><input type="checkbox" checked={selected.includes(row.id)}
            onChange={event => setSelected(previous => event.target.checked ?
              [...previous, row.id] : previous.filter(id => id !== row.id))}/>
            Seleccionar para solicitud</label>}
        {row.license_release_on_renewal &&
          <p>Licencia: liberación prevista al renovar (sin generar cobro).</p>}
        {row.status !== "inactive" && <form onSubmit={event => void onAction(event, row.id)}>
          <input type="hidden" name="action" value="edit"/>
          <input type="hidden" name="version" value={row.version}/>
          <label>Nombre<input name="fullName" defaultValue={row.full_name} maxLength={160} required/></label>
          <label>Correo<input name="email" defaultValue={row.email} type="email" maxLength={254} required/></label>
          <label>Puesto<input name="jobTitle" defaultValue={row.job_title} maxLength={120} required/></label>
          <label>Departamento<input name="department" defaultValue={row.department ?? ""} maxLength={120}/></label>
          <label>Equipo<input name="team" defaultValue={row.team ?? ""} maxLength={120}/></label>
          <button className="btn secondary" disabled={busy}>Actualizar expediente</button>
        </form>}
        {row.status === "active" && <form onSubmit={event => void onAction(event, row.id)}>
          <input type="hidden" name="action" value="terminate"/>
          <input type="hidden" name="version" value={row.version}/>
          <label>Motivo de baja
            <select name="reason" required>
              <option value="voluntary_resignation">Renuncia</option>
              <option value="dismissal_with_cause">Despido con causa</option>
              <option value="dismissal_without_cause">Despido sin causa</option>
              <option value="mutual_agreement">Mutuo acuerdo</option>
              <option value="contract_expired">Fin de contrato</option>
              <option value="retirement">Jubilación</option>
              <option value="death">Fallecimiento</option>
              <option value="other">Otro motivo permitido</option>
            </select>
          </label>
          <label>Fecha efectiva<input name="effectiveDate" type="date" required/></label>
          <button className="btn secondary" disabled={busy}>Registrar baja</button>
        </form>}
        {row.status === "inactive" && <form onSubmit={event => void onAction(event, row.id)}>
          <input type="hidden" name="action" value="reactivate"/>
          <input type="hidden" name="version" value={row.version}/>
          <button className="btn secondary" disabled={busy}>Reactivar expediente</button>
        </form>}
        <a href={root + "/employees/" + row.id}>Consultar historial (JSON protegido)</a>
      </div>)}
      <div>
        <button className="btn secondary" disabled={busy || page <= 1} onClick={() => setPage(p => p - 1)}>Anterior</button>
        <button className="btn secondary" disabled={busy || page * 25 >= total} onClick={() => setPage(p => p + 1)}>Siguiente</button>
      </div>
    </section>
    {notice && <p role="status" aria-live="polite">{notice}</p>}
  </div>;
}
