"use server";
/**
 * Turnos rotativos. Escrituras con la sesión del usuario: RLS exige supervisor o superior con el derecho
 * time_tracking. Publicar genera filas en tt_shifts_scheduled (rotation_plan_id) y vuelve a publicar
 * cancelando solo los turnos SCHEDULED futuros del mismo plan en el rango.
 */
import { revalidatePath } from "next/cache";
import { createServerSupabase } from "../../../lib/supabase-server";
import { readWorkforcePermission } from "../../../lib/workforce-permissions-server";
import { isValidTimeZone, localToUtc } from "../../../lib/time-tracking/time";
import { mxMandatoryHolidays } from "../../../lib/time-tracking/policy-form";
import { isRotationRequestDate, isRotationRequestType } from "../../../lib/time-tracking/rotation-requests";
import { addDays, generateRotation, validatePlan, type RotationPattern, type RotationPlan } from "../../../lib/time-tracking/rotation";

export type ActionState = { ok: boolean; message: string } | null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PUBLISH_DAYS = 92;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const fail = (message: string): ActionState => ({ ok: false, message });
const done = (message: string): ActionState => { revalidatePath("/asistencia/rotaciones"); return { ok: true, message }; };
function dbError(e: { code?: string; message?: string }): ActionState {
  if (e.code === "23505") return fail("Ya existe una rotación con ese nombre.");
  if (e.code === "23P01" || /SHIFT_OVERLAP/.test(e.message ?? "")) return fail("Algún turno se traslapa con otro ya programado para esa persona. Cancélalo o ajusta el rango.");
  if (e.code === "42501" || /row-level security/.test(e.message ?? "")) return fail("No tienes permiso para esta acción.");
  return fail("No se pudo guardar.");
}
async function db(org: string) {
  if (!UUID.test(org)) throw new Error("INVALID_ORG");
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("AUTH_REQUIRED");
  const { data: member } = await supabase.from("organization_memberships").select("role").eq("organization_id", org).eq("user_id", user.id).eq("active", true).maybeSingle();
  if (!member) throw new Error("FORBIDDEN");
  const permission = await readWorkforcePermission(org, user.id, member.role, "time_tracking");
  if (!permission.canEdit) throw new Error("MODULE_PERMISSION_DENIED");
  return { supabase, userId: user.id };
}

function patternsFrom(f: FormData): RotationPattern[] {
  const out: RotationPattern[] = [];
  for (let i = 0; i < 7; i++) {
    const code = str(f, `p${i}code`).toUpperCase();
    if (!code) continue;
    out.push({ code, label: str(f, `p${i}label`).slice(0, 40) || code, weekdays: f.getAll(`p${i}days`).map(Number), start: str(f, `p${i}start`), end: str(f, `p${i}end`), breakMinutes: Number(str(f, `p${i}break`) || 0) });
  }
  return out;
}

export async function saveRotationPlan(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), id = str(f, "planId"), name = str(f, "name");
  if (name.length < 2) return fail("Ponle nombre a la rotación.");
  const employeeIds = f.getAll("member").map(String).filter(v => UUID.test(v));
  const plan: RotationPlan = {
    anchorDate: str(f, "anchorDate"), rotateEvery: str(f, "rotateEvery") === "WEEK" ? "WEEK" : "MONTH", patterns: patternsFrom(f),
    members: employeeIds.map(e => ({ employeeId: e, name: e, offset: Number(str(f, `offset_${e}`) || 0) })), minCoverage: Number(str(f, "minCoverage") || 0),
  };
  const errors = validatePlan(plan);
  if (plan.members.some(m => !(m.offset >= 0 && m.offset < plan.patterns.length))) errors.push("Cada persona debe arrancar en un patrón existente.");
  if (errors.length) return fail(errors.join(" "));
  const { supabase, userId } = await db(org);
  const row = { organization_id: org, name, anchor_date: plan.anchorDate, rotate_every: plan.rotateEvery, patterns: plan.patterns, min_coverage: plan.minCoverage, role: str(f, "role") || null, branch_id: UUID.test(str(f, "branchId")) ? str(f, "branchId") : null, is_critical: f.get("critical") === "on", updated_at: new Date().toISOString() };
  const res = UUID.test(id)
    ? await supabase.from("tt_rotation_plans").update(row).eq("organization_id", org).eq("id", id).select("id").single()
    : await supabase.from("tt_rotation_plans").insert({ ...row, created_by: userId }).select("id").single();
  if (res.error || !res.data) return dbError(res.error ?? {});
  const planId = res.data.id as string;
  const del = await supabase.from("tt_rotation_members").delete().eq("organization_id", org).eq("plan_id", planId);
  if (del.error) return dbError(del.error);
  const ins = await supabase.from("tt_rotation_members").insert(plan.members.map((m, i) => ({ organization_id: org, plan_id: planId, employee_id: m.employeeId, start_offset: m.offset, position: i })));
  return ins.error ? dbError(ins.error) : done(UUID.test(id) ? "Rotación actualizada. Vuelve a publicar para aplicar los cambios." : "Rotación creada. Revisa la vista previa y publícala.");
}

export async function publishRotation(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), id = str(f, "planId"), from = str(f, "from"), to = str(f, "to"), tz = str(f, "timezone");
  if (!UUID.test(id) || !DATE.test(from) || !DATE.test(to) || to < from || !isValidTimeZone(tz)) return fail("Elige las fechas a publicar.");
  if (to > addDays(from, MAX_PUBLISH_DAYS - 1)) return fail(`Publica como máximo ${MAX_PUBLISH_DAYS} días a la vez.`);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (from < today) return fail("Solo se publican fechas de hoy en adelante.");
  const { supabase } = await db(org);
  const [{ data: p }, { data: mem }, { data: cals }] = await Promise.all([
    supabase.from("tt_rotation_plans").select("id,anchor_date,rotate_every,patterns,min_coverage,role,branch_id,is_critical,active").eq("organization_id", org).eq("id", id).maybeSingle(),
    supabase.from("tt_rotation_members").select("employee_id,start_offset,position").eq("organization_id", org).eq("plan_id", id).order("position"),
    supabase.from("tt_holiday_calendars").select("tt_holidays(holiday_date,name,is_mandatory_rest)").eq("organization_id", org),
  ]);
  if (!p || !p.active) return fail("La rotación no existe o está pausada.");
  const plan: RotationPlan = { anchorDate: p.anchor_date, rotateEvery: p.rotate_every, patterns: p.patterns as RotationPattern[], minCoverage: p.min_coverage, members: (mem ?? []).map(m => ({ employeeId: m.employee_id, name: m.employee_id, offset: m.start_offset })) };
  const closed = new Map<string, string>();
  const orgHolidays = (cals ?? []).flatMap(c => (c.tt_holidays ?? []) as { holiday_date: string; name: string; is_mandatory_rest: boolean }[]);
  if (orgHolidays.length) for (const h of orgHolidays) { if (h.is_mandatory_rest) closed.set(h.holiday_date, h.name); }
  else for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) for (const h of mxMandatoryHolidays(y)) closed.set(h.date, h.name);
  const { shifts } = generateRotation(plan, from, to, closed);
  if (!shifts.length) return fail("Con esa rotación no hay turnos en esas fechas.");
  // Re-publicar: se reemplazan solo los turnos aún programados de este plan dentro del rango.
  const cancel = await supabase.from("tt_shifts_scheduled").update({ status: "CANCELLED" }).eq("organization_id", org).eq("rotation_plan_id", id).eq("status", "SCHEDULED")
    .gte("start_utc", localToUtc(from, "00:00", tz)).lt("start_utc", localToUtc(addDays(to, 1), "00:00", tz));
  if (cancel.error) return dbError(cancel.error);
  const rows = shifts.map(s => ({ organization_id: org, employee_id: s.employeeId, branch_id: p.branch_id, role: p.role, rotation_plan_id: id, start_utc: localToUtc(s.date, s.start, tz), end_utc: localToUtc(s.endDate, s.end, tz), expected_break_minutes: s.breakMinutes, is_critical: p.is_critical }));
  const ins = await supabase.from("tt_shifts_scheduled").insert(rows);
  if (ins.error) return dbError(ins.error);
  await supabase.from("tt_rotation_plans").update({ published_through: to, updated_at: new Date().toISOString() }).eq("organization_id", org).eq("id", id);
  return done(`${rows.length} turno(s) publicados del ${from} al ${to}. Ya aparecen en la jornada de cada persona.`);
}

export async function saveRotationRequest(_: ActionState, f: FormData): Promise<ActionState> {
  const org = str(f, "organizationId"), planId = str(f, "planId"), employeeId = str(f, "employeeId");
  const requestDate = str(f, "requestDate"), requestType = str(f, "requestType");
  if (!UUID.test(org) || !UUID.test(planId) || !UUID.test(employeeId) || !isRotationRequestDate(requestDate) || !isRotationRequestType(requestType)) {
    return fail("Elige una persona, una fecha y un tipo de solicitud válidos.");
  }

  try {
    const { supabase } = await db(org);
    const { error } = await supabase.from("tt_rotation_requests").insert({
      organization_id: org, plan_id: planId, employee_id: employeeId,
      request_date: requestDate, request_type: requestType,
    });
    if (error?.code === "23505") return done("Esta solicitud ya estaba registrada.");
    if (error?.code === "42501" || error?.code === "23503") {
      return fail("Verifica que la persona siga activa en esta rotación y que la fecha sea posterior o igual al inicio.");
    }
    if (error) return fail("No se pudo registrar la solicitud.");
  } catch {
    return fail("No se pudo registrar la solicitud. Revisa tu acceso y vuelve a intentarlo.");
  }
  return done("Solicitud registrada en el calendario de la rotación.");
}

export async function deleteRotationRequest(organizationId: string, id: string): Promise<ActionState> {
  if (!UUID.test(organizationId) || !UUID.test(id)) return fail("Solicitud inválida.");
  try {
    const { supabase } = await db(organizationId);
    const { data, error } = await supabase.from("tt_rotation_requests").delete().eq("organization_id", organizationId).eq("id", id).select("id");
    if (error || !data?.length) return fail("No se pudo quitar la solicitud. Actualiza la página y vuelve a intentarlo.");
  } catch {
    return fail("No se pudo quitar la solicitud. Revisa tu acceso y vuelve a intentarlo.");
  }
  return done("Solicitud quitada.");
}

export async function toggleRotation(organizationId: string, id: string, active: boolean): Promise<ActionState> {
  if (!UUID.test(id)) return fail("Solicitud inválida.");
  const { supabase } = await db(organizationId);
  const { error } = await supabase.from("tt_rotation_plans").update({ active, updated_at: new Date().toISOString() }).eq("organization_id", organizationId).eq("id", id);
  return error ? dbError(error) : done(active ? "Rotación reactivada." : "Rotación pausada. Los turnos ya publicados se conservan.");
}
