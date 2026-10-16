/**
 * HR-only CSV serialization. Server adapters own access checks and pagination.
 * Deliberately avoids leaking arbitrary event metadata or free-form PII.
 */
export const HR_EXPORT_LIMIT = 10000;

export type HrExportEmployee = Readonly<{
  id: string; employee_code: string; full_name: string; email: string;
  job_title: string; department: string | null; team: string | null;
  start_date: string; status: string; invitation_status: string;
  termination_date: string | null; termination_reason: string | null;
  license_release_on_renewal: boolean;
}>;
export type HrExportMovement = Readonly<{
  id: string; employee_id: string; actor_id: string; action: string;
  occurred_at: string; version: number;
}>;

export function hrCsvCell(value: unknown): string {
  let raw = String(value ?? "");
  // A leading invisible/control character or whitespace must not bypass formula protection.
  if (/^[\t\r\n]/.test(raw) || /^[\s\u0000-\u001f]*[=+\-@]/u.test(raw)) raw = "'" + raw;
  return '"' + raw.replace(/"/g, '""') + '"';
}

function csv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return "\uFEFF" + [headers, ...rows]
    .map(line => line.map(hrCsvCell).join(",")).join("\r\n") + "\r\n";
}
export function hrRosterCsv(employees: readonly HrExportEmployee[]): string {
  if (employees.length > HR_EXPORT_LIMIT) throw Error("HR_EXPORT_LIMIT");
  return csv(
    ["ID", "Código", "Nombre", "Correo", "Puesto", "Departamento", "Equipo",
     "Ingreso", "Estado", "Invitación", "Baja efectiva", "Motivo de baja", "Liberar al renovar"],
    employees.map(e => [
      e.id, e.employee_code, e.full_name, e.email, e.job_title,
      e.department, e.team, e.start_date, e.status, e.invitation_status,
      e.termination_date, e.termination_reason, e.license_release_on_renewal ? "Sí" : "No",
    ]),
  );
}
export function hrMovementsCsv(events: readonly HrExportMovement[]): string {
  if (events.length > HR_EXPORT_LIMIT) throw Error("HR_EXPORT_LIMIT");
  return csv(
    ["ID evento", "ID empleado", "ID actor", "Movimiento", "Fecha", "Versión"],
    events.map(e => [e.id, e.employee_id, e.actor_id, e.action, e.occurred_at, e.version]),
  );
}

/**
 * Adapter-independent page walker. A count mismatch or failed page is an error,
 * never a misleading partial business report.
 */
export async function readHrExportRows<T>(
  read: (from: number, to: number) =>
    Promise<{ data: T[] | null; count: number | null; error: unknown }>,
  pageSize = 500, limit = HR_EXPORT_LIMIT, keySelector?: (item: T) => string,
): Promise<T[]> {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000 ||
      !Number.isInteger(limit) || limit < 1 || limit > HR_EXPORT_LIMIT)
    throw Error("HR_EXPORT_CONFIG_INVALID");
  const rows: T[] = [];
  const seen = new Set<string>();
  let expected: number | null = null;
  for (let start = 0; start < limit; start += pageSize) {
    const response = await read(start, Math.min(start + pageSize, limit) - 1);
    const count = response.count;
    if (response.error || !Array.isArray(response.data) ||
        typeof count !== "number" || !Number.isSafeInteger(count) || count < 0)
      throw Error("HR_EXPORT_DATA_UNAVAILABLE");
    if (expected === null) {
      expected = count;
      if (expected > limit) throw Error("HR_EXPORT_TOO_LARGE");
    } else if (expected !== count) {
      throw Error("HR_EXPORT_CHANGED_DURING_READ");
    }
    const batch = response.data;
    if (batch.length > Math.min(pageSize, limit - start) ||
        batch.length === 0 && rows.length < expected)
      throw Error("HR_EXPORT_INCOMPLETE");
    if (keySelector) {
      for (const item of batch) {
        const key = keySelector(item);
        if (typeof key !== "string" || !key || seen.has(key))
          throw Error("HR_EXPORT_CHANGED_DURING_READ");
        seen.add(key);
      }
    }
    rows.push(...batch);
    if (rows.length > expected) throw Error("HR_EXPORT_INCOMPLETE");
    if (rows.length === expected) return rows;
    if (batch.length < Math.min(pageSize, limit - start))
      throw Error("HR_EXPORT_INCOMPLETE");
  }
  throw Error("HR_EXPORT_TOO_LARGE");
}
