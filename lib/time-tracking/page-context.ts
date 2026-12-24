import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerSupabase } from "../supabase-server";
import {readWorkforcePermission} from "../workforce-permissions-server";

/** Empresa activa con el módulo time_tracking para las páginas /asistencia. La autorización real sigue en RLS y en la API. */
export async function asistenciaContext(requestedOrg?: string,module: 'time_tracking'|'time_off'='time_tracking') {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships } = await supabase.from("organization_memberships").select("organization_id,role").eq("user_id", user.id).eq("active", true);
  const candidates=await Promise.all((memberships??[]).map(async m=>{
    const custom=await supabase.rpc("custom_workforce_context",{p_org:m.organization_id,p_module:module});
    if(custom.error)return null;
    if(custom.data?.managed===true)return custom.data.role?{membership:m,context:custom.data}:null;
    const access=await supabase.rpc("has_module_access",{p_org:m.organization_id,p_entitlement:"time_tracking"});
    if(access.error||access.data!==true)return null;
    const legacy=await supabase.rpc("tt_my_context",{p_org:m.organization_id});
    return !legacy.error&&legacy.data?.role?{membership:m,context:legacy.data}:null;
  }));
  const licensed=candidates.flatMap(c=>c?[c.membership]:[]);
  if (!licensed.length || (requestedOrg && !licensed.some(m=>m.organization_id===requestedOrg))) return null;
  const cookieOrg = (await cookies()).get("codezero_organization")?.value;
  const org = licensed.find(m => m.organization_id === requestedOrg) ?? licensed.find(m => m.organization_id === cookieOrg) ?? licensed[0];
  const ctx=candidates.find(c=>c?.membership.organization_id===org.organization_id)?.context;
  const role = (ctx as { role?: string } | null)?.role ?? null;
  if (!role) return null;
  const [customOff,customTracking]=await Promise.all([supabase.rpc('custom_workforce_context',{p_org:org.organization_id,p_module:'time_off'}),supabase.rpc('custom_workforce_context',{p_org:org.organization_id,p_module:'time_tracking'})]);
  if(customOff.error||customTracking.error)return null;
  const managed=customOff.data?.managed===true;
  // Inconsistent contract snapshots must not silently fall back to legacy rights.
  if(managed!==(customTracking.data?.managed===true))return null;
  const offAllowed=!managed||customOff.data?.role===role;
  const trackingAllowed=!managed||customTracking.data?.role===role;
  if((module==='time_off'&&!offAllowed)||(module==='time_tracking'&&!trackingAllowed))return null;
  const denied={canView:false,canEdit:false};
  // An uncontracted module must not affect the contracted module's permission lookup.
  const [timeOffAccess,timeTrackingAccess]=await Promise.all([
    offAllowed?readWorkforcePermission(org.organization_id,user.id,role,"time_off"):Promise.resolve(denied),
    trackingAllowed?readWorkforcePermission(org.organization_id,user.id,role,"time_tracking"):Promise.resolve(denied)
  ]);
  const [{ data: orgRow }, { data: settings }] = await Promise.all([
    supabase.from("organizations").select("name").eq("id", org.organization_id).maybeSingle(),
    supabase.from("tt_organization_settings").select("default_timezone").eq("organization_id", org.organization_id).maybeSingle(),
  ]);
  return {
    supabase, userId: user.id, organizationId: org.organization_id as string, organizationName: (orgRow?.name as string) ?? "Empresa", timeZone: (settings?.default_timezone as string | undefined) ?? TT_DEFAULT_TIMEZONE,
    role, employeeId: (ctx as { employee_id?: string | null } | null)?.employee_id ?? null,
    isManager: ["owner", "admin", "manager", "supervisor"].includes(role ?? ""), isAdmin: role === "owner" || role === "admin",
    canViewTimeOff:offAllowed&&timeOffAccess.canView,canEditTimeOff:offAllowed&&timeOffAccess.canEdit,
    canViewTimeTracking:trackingAllowed&&timeTrackingAccess.canView,canEditTimeTracking:trackingAllowed&&timeTrackingAccess.canEdit,
    otherOrgs: licensed.filter(m => m.organization_id !== org.organization_id).map(m => m.organization_id as string),
  };
}

/** Server pages render in UTC: every time shown to people uses the company time zone. */
export const TT_DEFAULT_TIMEZONE = "America/Mexico_City";
export const ttTime = (iso: string, timeZone: string, locale = "es-MX") => new Date(iso).toLocaleTimeString(locale, { timeZone, timeStyle: "short" });
export const ttDateTime = (iso: string, timeZone: string, dateStyle: "short" | "medium" = "short", locale = "es-MX") => new Date(iso).toLocaleString(locale, { timeZone, dateStyle, timeStyle: "short" });
export const PUNCH_LABEL: Record<string, string> = { CLOCK_IN: "Entrada", BREAK_START: "Inicio de descanso", BREAK_END: "Fin de descanso", JOB_SWITCH: "Cambio de actividad", CLOCK_OUT: "Salida" };
export const CORRECTION_REASON_LABEL: Record<string, string> = { FORGOT_PUNCH: "Olvidó registrar", DEVICE_FAILURE: "Falla del dispositivo", NO_CONNECTIVITY: "Sin conexión", WRONG_PROJECT: "Proyecto equivocado", OTHER: "Otro motivo" };
export const OPEN_SHIFT_REASON_LABEL: Record<string, string> = { NO_SHOW: "No se presentó", ABSENCE: "Ausencia", MANUAL: "Publicado manualmente" };
export const SESSION_STATE_LABEL: Record<string, string> = { OUT_OF_SHIFT: "Fuera de turno", WORKING: "Trabajando", ON_BREAK: "En descanso", ON_MEAL: "En comida", COMPLETED: "Completado", AUTO_CLOSED_ANOMALY: "Cerrado automáticamente" };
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
