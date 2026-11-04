import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerSupabase } from "../supabase-server";

/** Empresa activa con el módulo time_tracking para las páginas /asistencia. La autorización real sigue en RLS y en la API. */
export async function asistenciaContext(requestedOrg?: string) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships } = await supabase.from("organization_memberships").select("organization_id,role").eq("user_id", user.id).eq("active", true);
  const checks = await Promise.all((memberships ?? []).map(m => supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "time_tracking" })));
  const licensed = (memberships ?? []).filter((_, i) => checks[i]?.data === true);
  if (!licensed.length) return null;
  const cookieOrg = (await cookies()).get("codezero_organization")?.value;
  const org = licensed.find(m => m.organization_id === requestedOrg) ?? licensed.find(m => m.organization_id === cookieOrg) ?? licensed[0];
  const { data: ctx } = await supabase.rpc("tt_my_context", { p_org: org.organization_id });
  const role = (ctx as { role?: string } | null)?.role ?? null;
  const { data: orgRow } = await supabase.from("organizations").select("name").eq("id", org.organization_id).maybeSingle();
  return {
    supabase, userId: user.id, organizationId: org.organization_id as string, organizationName: (orgRow?.name as string) ?? "Empresa",
    role, employeeId: (ctx as { employee_id?: string | null } | null)?.employee_id ?? null,
    isManager: ["owner", "admin", "manager", "supervisor"].includes(role ?? ""), isAdmin: role === "owner" || role === "admin",
    otherOrgs: licensed.filter(m => m.organization_id !== org.organization_id).map(m => m.organization_id as string),
  };
}

export const fmtMinutes = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
export const EXCEPTION_LABEL: Record<string, string> = {
  LATE_ARRIVAL: "Retardo", EARLY_DEPARTURE: "Salida anticipada", EARLY_CLOCK_IN: "Entrada anticipada", LATE_CLOCK_OUT: "Salida tardía",
  OUTSIDE_GEOFENCE: "Fuera de geocerca", MISSING_CLOCK_OUT: "Sin salida registrada", UNAPPROVED_OVERTIME: "Tiempo extra no preaprobado",
  SHORT_MEAL_BREAK: "Comida corta", LONG_BREAK: "Descanso largo", MISSING_MEAL_BREAK: "Sin comida registrada", BREAK_OUTSIDE_WINDOW: "Descanso fuera de ventana",
  REST_PERIOD_VIOLATION_BETWEEN_SHIFTS: "Descanso insuficiente entre jornadas", BIOMETRIC_MISMATCH: "Biometría no coincide", ATTESTATION_ALERT: "Alerta en atestación",
  MOCK_LOCATION: "Ubicación simulada", CLOCK_TAMPERING: "Reloj manipulado", MAX_DAILY_HOURS_EXCEEDED: "Jornada máxima excedida", WEEKLY_CAP_EXCEEDED: "Tope semanal excedido",
  AUTO_CLOSED_SHIFT: "Turno cerrado automáticamente", INVALID_SEQUENCE: "Secuencia inválida", TARDINESS_ACCUMULATION_ABSENCE: "Falta por acumulación de retardos",
};
export const BUCKET_LABEL: Record<string, string> = {
  REGULAR: "Ordinario", OVERTIME_150: "Extra 150 %", OVERTIME_200: "Extra doble", OVERTIME_300: "Extra triple", NIGHT_DIFFERENTIAL: "Nocturno",
  SUNDAY_PREMIUM: "Prima dominical", HOLIDAY_WORKED: "Festivo trabajado", PAID_BREAK: "Descanso pagado", UNPAID_MEAL_DEDUCTION: "Comida (no pagada)",
  TARDINESS_DEDUCTION: "Descuento por retardo", COMP_TIME_ACCRUED: "Banco de horas",
};
