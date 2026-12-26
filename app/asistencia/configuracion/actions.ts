"use server";
/**
 * Configuración de Time Tracking. Todas las escrituras usan la sesión del usuario: RLS exige administrador
 * con el derecho time_tracking (turnos: supervisor). Aquí solo se valida forma y se traducen errores.
 */
import { revalidatePath } from "next/cache";
import { createServerSupabase } from "../../../lib/supabase-server";
import {readWorkforcePermission} from "../../../lib/workforce-permissions-server";
import { isValidTimeZone, localToUtc } from "../../../lib/time-tracking/time";
import { mxMandatoryHolidays, POLICY_COLUMNS, policyFromForm, type PresetKey } from "../../../lib/time-tracking/policy-form";
import { resolvePolicy } from "../../../lib/time-tracking/policy";
import { normalizeBranchRegion } from "../../../lib/time-tracking/branch-region";
import type { PolicyPatch } from "../../../lib/time-tracking/types";

export type ActionState = { ok: boolean; message: string } | null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[A-Za-z0-9_.-]{1,40}$/;
const CUR = /^[A-Z]{3}$/;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => { const v = str(f, k); return v === "" ? null : v; };
const uuidOrNull = (f: FormData, k: string) => { const v = str(f, k); return UUID.test(v) ? v : null; };
const fail = (message: string): ActionState => ({ ok: false, message });
function dbError(e: { code?: string; message?: string }): ActionState {
  if (e.code === "23505") return fail("Ya existe un registro con ese código o nombre.");
  if (e.code === "23514") return fail("Algún valor está fuera de rango.");
  if (e.code === "23503") return fail("Una referencia no pertenece a esta empresa.");
  if (e.code === "23P01" || /SHIFT_OVERLAP/.test(e.message ?? "")) return fail("El turno se traslapa con otro del mismo empleado.");
  if (e.code === "42501" || /row-level security/.test(e.message ?? "")) return fail("No tienes permiso para esta acción.");
  return fail("No se pudo guardar.");
}
async function db(org: string) {
  if (!UUID.test(org)) throw new Error("INVALID_ORG");
  const supabase=await createServerSupabase();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)throw new Error("AUTH_REQUIRED");
  const {data:member,error}=await supabase.from("organization_memberships")
    .select("role").eq("organization_id",org).eq("user_id",user.id)
    .eq("active",true).maybeSingle();
  if(error||!member)throw new Error("FORBIDDEN");
  const permission=await readWorkforcePermission(org,user.id,member.role,"time_tracking");
  if(!permission.canEdit)throw new Error("MODULE_PERMISSION_DENIED");
  return supabase;
}
const done = (message: string): ActionState => { revalidatePath("/asistencia/configuracion"); return { ok: true, message }; };

export async function saveSettings(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), tz = str(f, "timezone"), currency = str(f, "currency").toUpperCase();
  if (!isValidTimeZone(tz)) return fail("Zona horaria inválida (usa formato IANA, p. ej. America/Mexico_City).");
  if (!CUR.test(currency)) return fail("Moneda inválida (3 letras, p. ej. MXN).");
  const supabase = await db(org);
  const { error } = await supabase.from("tt_organization_settings").upsert({ organization_id: org, default_timezone: tz, currency, week_starts_on: Number(str(f, "weekStartsOn") || 1), payroll_frequency: str(f, "payrollFrequency") || "BIWEEKLY", critical_no_show_minutes: Number(str(f, "criticalNoShow") || 15), updated_at: new Date().toISOString() });
  return error ? dbError(error) : done("Ajustes guardados.");
}

export async function saveBranch(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), code = str(f, "code"), name = str(f, "name"), tz = str(f, "timezone"), currency = str(f, "currency").toUpperCase();
  if (!CODE.test(code) || name.length < 2) return fail("Código y nombre son obligatorios.");
  if (!isValidTimeZone(tz) || !CUR.test(currency)) return fail("Revisa zona horaria y moneda.");
  const region = normalizeBranchRegion(str(f, "region"));
  if (region === undefined) return fail("Región no reconocida. Usa un código como MX-CMX, CDMX o deja el campo vacío.");
  const supabase = await db(org);
  const { error } = await supabase.from("tt_branches").insert({ organization_id: org, code, name, timezone: tz, currency, region_code: region, address: opt(f, "address") });
  return error ? dbError(error) : done(`Sucursal ${name} creada.`);
}

export async function saveProject(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), code = str(f, "code"), name = str(f, "name"), currency = (str(f, "currency") || "MXN").toUpperCase();
  if (!CODE.test(code) || name.length < 2 || !CUR.test(currency)) return fail("Código, nombre y moneda son obligatorios.");
  const rate = opt(f, "rate"); if (rate && !(Number(rate) >= 0)) return fail("Tarifa inválida.");
  const supabase = await db(org);
  const { error } = await supabase.from("tt_projects").insert({ organization_id: org, code, name, currency, branch_id: uuidOrNull(f, "branchId"), is_billable_default: f.get("billable") === "on", default_rate_cents: rate ? Math.round(Number(rate) * 100) : null });
  return error ? dbError(error) : done(`Proyecto ${name} creado.`);
}

export async function saveEmployee(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), number = str(f, "employeeNumber"), name = str(f, "displayName");
  if (!CODE.test(number) || !name) return fail("Número de empleado y nombre son obligatorios.");
  const rate = opt(f, "hourlyRate"); if (rate && !(Number(rate) >= 0)) return fail("Tarifa por hora inválida.");
  const tz = opt(f, "timezone"); if (tz && !isValidTimeZone(tz)) return fail("Zona horaria inválida.");
  const roles = str(f, "roles").split(",").map(x => x.trim()).filter(Boolean).slice(0, 30);
  const supabase = await db(org);
  const { error } = await supabase.from("tt_employees").insert({
    organization_id: org, user_id: uuidOrNull(f, "userId"), employee_number: number, display_name: name.slice(0, 120), branch_id: uuidOrNull(f, "branchId"),
    timezone: tz, pay_type: str(f, "payType") === "SALARIED" ? "SALARIED" : "HOURLY", hourly_rate_cents: rate ? Math.round(Number(rate) * 100) : null,
    overtime_destination: str(f, "overtimeDestination") === "COMP_BANK" ? "COMP_BANK" : "PAY", qualified_roles: roles, hired_on: opt(f, "hiredOn"),
  });
  return error ? dbError(error) : done(`${name} dado de alta.`);
}

export async function toggleActive(table: "tt_employees" | "tt_branches" | "tt_projects" | "tt_geofences" | "tt_attendance_policies", organizationId: string, id: string, active: boolean): Promise<ActionState> {
  if (!["tt_employees", "tt_branches", "tt_projects", "tt_geofences", "tt_attendance_policies"].includes(table) || !UUID.test(id)) return fail("Solicitud inválida.");
  const supabase = await db(organizationId);
  const { data, error } = await supabase.from(table).update({ active }).eq("organization_id", organizationId).eq("id", id).select("id");
  if (error) return dbError(error);
  return data?.length ? done(active ? "Activado." : "Desactivado.") : fail("No tienes permiso para esta acción.");
}

export async function saveGeofence(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), name = str(f, "name"), branchId = uuidOrNull(f, "branchId");
  if (!branchId || name.length < 2) return fail("Elige sucursal y nombre.");
  const lat = Number(str(f, "lat")), lng = Number(str(f, "lng")), radius = Number(str(f, "radius"));
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180) || !(radius >= 10 && radius <= 50000)) return fail("Latitud, longitud o radio inválidos (radio entre 10 y 50 000 m).");
  const bssids = str(f, "bssids").split(/[\s,]+/).filter(Boolean);
  if (bssids.some(x => !/^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(x))) return fail("Algún BSSID no tiene formato AA:BB:CC:DD:EE:FF.");
  const cidrs = str(f, "cidrs").split(/[\s,]+/).filter(Boolean);
  if (cidrs.some(x => !/^[0-9a-f:.]+(\/\d{1,3})?$/i.test(x))) return fail("Algún rango IP no es válido (p. ej. 201.141.0.0/16).");
  const supabase = await db(org);
  const { error } = await supabase.from("tt_geofences").insert({ organization_id: org, branch_id: branchId, name, kind: "CIRCLE", center_lat: lat, center_lng: lng, radius_meters: Math.round(radius), wifi_bssids: bssids, ip_cidrs: cidrs });
  return error ? dbError(error) : done(`Geocerca ${name} creada.`);
}

export async function saveCalendar(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), name = str(f, "name"), region = str(f, "region").toUpperCase();
  if (name.length < 2 || !/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/.test(region)) return fail("Nombre y región (p. ej. MX) son obligatorios.");
  const supabase = await db(org);
  const { data, error } = await supabase.from("tt_holiday_calendars").insert({ organization_id: org, name, region_code: region }).select("id").single();
  if (error || !data) return dbError(error ?? {});
  if (f.get("loadLft") === "on") {
    const y = new Date().getUTCFullYear();
    const rows = [...mxMandatoryHolidays(y), ...mxMandatoryHolidays(y + 1)].map(h => ({ calendar_id: data.id, holiday_date: h.date, name: h.name, is_mandatory_rest: true }));
    const { error: he } = await supabase.from("tt_holidays").insert(rows);
    if (he) return dbError(he);
    return done(`Calendario creado con ${rows.length} festivos LFT de ${y} y ${y + 1}.`);
  }
  return done("Calendario creado.");
}

export async function addHoliday(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), calendarId = uuidOrNull(f, "calendarId"), date = str(f, "date"), name = str(f, "name");
  if (!calendarId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || name.length < 2) return fail("Calendario, fecha y nombre son obligatorios.");
  const supabase = await db(org);
  const { error } = await supabase.from("tt_holidays").upsert({ calendar_id: calendarId, holiday_date: date, name, is_mandatory_rest: f.get("mandatory") === "on" });
  return error ? dbError(error) : done("Festivo guardado.");
}

export async function savePolicy(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), name = str(f, "name"), preset = str(f, "preset") as PresetKey, id = uuidOrNull(f, "policyId");
  if (name.length < 2) return fail("La política necesita un nombre.");
  const fields: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (typeof v === "string") fields[k] = v;
  const supabase = await db(org);
  // A policy bound to a person or branch is historical evidence: never overwrite
  // it in place, even though the table exposes a mutable version counter.
  const existing = id ? await supabase.from("tt_attendance_policies").select("*")
    .eq("organization_id",org).eq("id",id).maybeSingle() : null;
  if(existing?.error) return dbError(existing.error);
  if(id && !existing?.data) return fail("La política original ya no existe.");
  const original = existing?.data;
  const existingPatch = original
    ? Object.fromEntries(Object.entries(POLICY_COLUMNS).map(([g,col]) => [g,(original as Record<string, unknown>)[col]])
        .filter(([,v]) => v && typeof v === "object" && Object.keys(v as object).length)) as PolicyPatch
    : null;
  const previous = original && original.base_preset===preset && existingPatch
    ? resolvePolicy([{level:"ORGANIZATION",base:preset,patch:existingPatch}],preset).policy
    : undefined;
  const { patch, errors } = policyFromForm(preset, fields, str(f, "advanced"),previous);
  if (errors.length) return fail(`La política no es válida: ${errors.slice(0, 4).join(", ")}.`);
  const row: Record<string, unknown> = { organization_id: org, name, base_preset: preset, holiday_calendar_id: uuidOrNull(f, "calendarId") };
  for (const [g, col] of Object.entries(POLICY_COLUMNS)) row[col] = (patch as Record<string, unknown>)[g] ?? {};
  if(id){
    const {count,error:assignmentError}=await supabase.from("tt_policy_assignments")
      .select("id",{count:"exact",head:true}).eq("organization_id",org).eq("policy_id",id);
    if(assignmentError) return dbError(assignmentError);
    if((count??0)>0){
      row.name=(name.slice(0,96)+" · v"+String((original.version??1)+1)).slice(0,120);
      const {error}=await supabase.from("tt_attendance_policies").insert(row);
      return error?dbError(error):done("Nueva versión creada; asigna la nueva política con vigencia futura. La anterior conserva el historial.");
    }
    const {error}=await supabase.from("tt_attendance_policies").update(row)
      .eq("organization_id",org).eq("id",id);
    return error?dbError(error):done("Política actualizada; no tenía asignaciones previas.");
  }
  const {error}=await supabase.from("tt_attendance_policies").insert(row);
  return error?dbError(error):done(`Política ${name} creada.`);
}

export async function assignPolicy(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), policyId = uuidOrNull(f, "policyId"), level = str(f, "level"), target = uuidOrNull(f, "targetId");
  const col: Record<string, string | null> = { ORGANIZATION: null, BRANCH: "branch_id", DEPARTMENT: "department_id", UNION: "union_id", EMPLOYEE: "employee_id" };
  if (!policyId || !(level in col)) return fail("Elige política y nivel.");
  if (level !== "ORGANIZATION" && !target) return fail("Elige a quién aplica.");
  const from = opt(f, "effectiveFrom") ?? new Date().toISOString().slice(0, 10);
  const row: Record<string, unknown> = { organization_id: org, policy_id: policyId, level, effective_from: from, priority: Number(str(f, "priority") || 0) };
  if (col[level]) row[col[level] as string] = target;
  const supabase = await db(org);
  const { error } = await supabase.from("tt_policy_assignments").insert(row);
  return error ? dbError(error) : done("Política asignada.");
}

export async function removeAssignment(organizationId: string, id: string): Promise<ActionState> {
  if (!UUID.test(id)) return fail("Solicitud inválida.");
  const supabase = await db(organizationId);
  const { data, error } = await supabase.from("tt_policy_assignments").delete().eq("organization_id", organizationId).eq("id", id).select("id");
  if (error) return dbError(error);
  return data?.length ? done("Asignación eliminada.") : fail("No tienes permiso para esta acción.");
}

/** Turnos: hora local de la sucursal/empresa → UTC. */
export async function saveShift(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), employeeId = uuidOrNull(f, "employeeId"), date = str(f, "date"), start = str(f, "start"), end = str(f, "end"), tz = str(f, "timezone");
  if (!employeeId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end) || !isValidTimeZone(tz)) return fail("Empleado, fecha y horario son obligatorios.");
  const repeat = Math.min(Math.max(Number(str(f, "repeatDays") || 1), 1), 31);
  const toUtc = (d: string, hm: string) => localToUtc(d, hm, tz);
  const days = str(f, "weekdays").split(",").filter(Boolean).map(Number);
  const rows = [];
  for (let i = 0; i < repeat; i++) {
    const d = new Date(Date.parse(`${date}T12:00:00Z`) + i * 86_400_000);
    if (days.length && !days.includes(d.getUTCDay())) continue;
    const ds = d.toISOString().slice(0, 10);
    const endDate = end <= start ? new Date(d.getTime() + 86_400_000).toISOString().slice(0, 10) : ds; // turno que cruza la medianoche
    rows.push({ organization_id: org, employee_id: employeeId, branch_id: uuidOrNull(f, "branchId"), role: opt(f, "role"), start_utc: toUtc(ds, start), end_utc: toUtc(endDate, end), expected_break_minutes: Number(str(f, "breakMinutes") || 0), is_critical: f.get("critical") === "on" });
  }
  if (!rows.length) return fail("Ningún día coincide con los días seleccionados.");
  const supabase = await db(org);
  const { error } = await supabase.from("tt_shifts_scheduled").insert(rows);
  return error ? dbError(error) : done(`${rows.length} turno(s) programado(s).`);
}

export async function cancelShift(organizationId: string, id: string): Promise<ActionState> {
  if (!UUID.test(id)) return fail("Solicitud inválida.");
  const supabase = await db(organizationId);
  const { data, error } = await supabase.from("tt_shifts_scheduled").update({ status: "CANCELLED" }).eq("organization_id", organizationId).eq("id", id).eq("status", "SCHEDULED").select("id");
  if (error) return dbError(error);
  return data?.length ? done("Turno cancelado.") : fail("No se pudo cancelar el turno.");
}
