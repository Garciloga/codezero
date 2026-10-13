/** Utility methods for employee administration. No private data access in this file. */
export const EMPLOYEE_PAGE_SIZE = 25;
export const EMPLOYEE_CSV_LIMIT = 5000;
export const EMPLOYEE_ROLES = [
  { id: "owner", label: "Responsable" },
  { id: "admin", label: "Administrador" },
  { id: "manager", label: "Gerente" },
  { id: "supervisor", label: "Supervisor" },
  { id: "learner", label: "Colaborador" },
] as const;
export type EmployeeStatus = "all" | "active" | "inactive";
export type EmployeeFilters = { q: string; role: string; status: EmployeeStatus; page: number };
export type EmployeeRow = {
  user_id: string; display_name: string; role: string; job_title: string | null;
  reports_to: string | null; active: boolean;
};
export function employeeFilters(raw: { q?: string; role?: string; status?: string; page?: string }): EmployeeFilters {
  const q = String(raw.q ?? "").trim().slice(0, 80);
  const role = EMPLOYEE_ROLES.some(item => item.id === raw.role) ? String(raw.role) : "all";
  const status: EmployeeStatus = raw.status === "active" || raw.status === "inactive" ? raw.status : "all";
  const page = /^[1-9]\d{0,4}$/.test(raw.page ?? "") ? Math.min(10000, Number(raw.page)) : 1;
  return { q, role, status, page };
}
export function escapeEmployeeLike(value: string): string {
  return value.replace(/[\\%_]/g, char => "\\" + char);
}
export function employeeSearchParams(filters: EmployeeFilters, page = filters.page): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.role !== "all") params.set("role", filters.role);
  if (filters.status !== "all") params.set("status", filters.status);
  if (page > 1) params.set("page", String(page));
  return params;
}
function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\t\r\n]/.test(text) || /^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function employeeCsv(rows: readonly EmployeeRow[]): string {
  const headings = ["ID", "Nombre", "Rol", "Puesto", "Reporta a (ID)", "Estado"];
  const data = rows.map(row => [
    row.user_id, row.display_name,
    EMPLOYEE_ROLES.find(role => role.id === row.role)?.label ?? "Desconocido",
    row.job_title ?? "", row.reports_to ?? "", row.active ? "Activo" : "Inactivo"
  ]);
  return "\uFEFF" + [headings, ...data].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
