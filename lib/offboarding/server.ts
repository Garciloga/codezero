import "server-only";
/**
 * Capa de servidor del checklist de salida.
 *
 * - Autoriza por membresía activa y por `company_can_offboard` (owner/admin, o manager/supervisor con la concesión
 *   `can_offboard` sobre el equipo de la persona): la misma regla que las bajas programadas de asientos.
 * - La persona solo ve su checklist si gestión se lo comparte, y solo las tareas que le tocan.
 * - "No existe" y "sin acceso" responden igual (404). Las tablas no tienen acceso para anon/authenticated.
 */
import {createAdminSupabase} from "../admin";
import {companyContext} from "../company-server";
import {consumeRateLimit} from "../rate-limit";
import {isTrustedBrowserRequest} from "../security";
import {isUuid} from "../workspace-sandbox";
import {
  MAX_TASKS_PER_RUN, buildTasks, canCloseRun, canResolveTask, isArea, parseLastDay, progress, sanitizeNote, sanitizeTitle, visibleTasks,
  type Area, type Mode, type Progress, type RunStatus, type TaskStatus,
} from "./policy.ts";

type Admin = ReturnType<typeof createAdminSupabase>;
export const json = (body: unknown, status = 200) =>
  Response.json(body, {status, headers: {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}});
export {isUuid};
export type Failure = {error: string; status: number};
export const fail = (error: string, status = 400): Failure => ({error, status});
export const isFailure = (v: unknown): v is Failure => !!v && typeof v === "object" && "error" in v && "status" in v;
export const failureResponse = (f: Failure) => json({error: f.error}, f.status);

/** Fecha de hoy en la zona horaria de la empresa (México), formato YYYY-MM-DD. */
export const todayMx = () => new Date().toLocaleDateString("en-CA", {timeZone: "America/Mexico_City"});

export type OffActor = {admin: Admin; userId: string; org: string; role: string; isAdmin: boolean; isLeader: boolean};

/** Sesión + membresía activa. Las mutaciones exigen Origin de confianza y límite de tasa por usuario. */
export async function offboardingActor(req: Request | null, org: unknown, opts: {mutating: boolean; rate?: [string, number]}): Promise<{error: Response} | OffActor> {
  if (opts.mutating && req && !isTrustedBrowserRequest(req)) return {error: json({error: "INVALID_ORIGIN"}, 403)};
  if (!isUuid(org)) return {error: json({error: "NOT_FOUND"}, 404)};
  const ctx = await companyContext(org);
  if (!ctx) return {error: json({error: "NOT_FOUND"}, 404)};
  if (opts.rate) {
    const r = await consumeRateLimit(`${opts.rate[0]}:${ctx.user.id}`, opts.rate[1], 600);
    if (!r.allowed) return {error: json({error: "RATE_LIMITED"}, 429)};
  }
  const role = String(ctx.membership.role);
  return {admin: createAdminSupabase(), userId: ctx.user.id, org, role, isAdmin: role === "owner" || role === "admin", isLeader: role === "manager" || role === "supervisor"};
}

/** ¿Puede este actor gestionar la salida de `subjectId`? Decide la BD (mismo predicado que las bajas de asientos). */
async function canManage(actor: OffActor, subjectId: string): Promise<boolean | null> {
  if (subjectId === actor.userId) return false;
  if (!actor.isAdmin && !actor.isLeader) return false;
  const {data, error} = await actor.admin.rpc("company_can_offboard", {p_org: actor.org, p_actor: actor.userId, p_target: subjectId});
  if (error) return null;
  return data === true;
}

export type Person = {userId: string; displayName: string};

/** Personas cuya salida puede gestionar el actor: admin = toda la empresa activa; manager con concesión = personas de sus equipos. */
export async function manageablePeople(actor: OffActor): Promise<Person[] | {error: string}> {
  if (!actor.isAdmin && !actor.isLeader) return [];
  let ids: string[] | null = null;
  if (!actor.isAdmin) {
    const {data: grants, error} = await actor.admin.from("organization_team_grants").select("team_id")
      .eq("organization_id", actor.org).eq("user_id", actor.userId).eq("can_offboard", true);
    if (error) return {error: "OFFBOARDING_UNAVAILABLE"};
    if (!grants?.length) return [];
    const {data: members, error: membersError} = await actor.admin.from("organization_team_members").select("user_id")
      .eq("organization_id", actor.org).in("team_id", grants.map(g => g.team_id));
    if (membersError) return {error: "OFFBOARDING_UNAVAILABLE"};
    ids = [...new Set((members ?? []).map(m => String(m.user_id)))].filter(id => id !== actor.userId);
    if (!ids.length) return [];
  }
  let q = actor.admin.from("organization_memberships").select("user_id,display_name").eq("organization_id", actor.org).eq("active", true).neq("user_id", actor.userId);
  if (ids) q = q.in("user_id", ids);
  const {data, error} = await q.order("display_name").limit(1000);
  if (error) return {error: "OFFBOARDING_UNAVAILABLE"};
  return (data ?? []).map(p => ({userId: String(p.user_id), displayName: String(p.display_name ?? "")}));
}

async function nameMap(admin: Admin, org: string, ids: string[]): Promise<Map<string, string> | null> {
  const out = new Map<string, string>();
  const unique = [...new Set(ids)];
  if (!unique.length) return out;
  const {data, error} = await admin.from("organization_memberships").select("user_id,display_name").eq("organization_id", org).in("user_id", unique);
  if (error) return null;
  for (const p of data ?? []) out.set(String(p.user_id), String(p.display_name ?? ""));
  return out;
}

type RunDb = {id: string; subject_user_id: string; last_day: string; status: RunStatus; subject_visible: boolean; created_at: string; completed_at: string | null; cancelled_at: string | null};
type TaskDb = {id: string; run_id: string; title: string; description: string | null; area: Area; due_on: string; required: boolean; sort_order: number; status: TaskStatus; resolved_by: string | null; resolved_at: string | null; note: string | null};
const RUN_COLUMNS = "id,subject_user_id,last_day,status,subject_visible,created_at,completed_at,cancelled_at";
const TASK_COLUMNS = "id,run_id,title,description,area,due_on,required,sort_order,status,resolved_by,resolved_at,note";

async function logEvent(actor: OffActor, runId: string, action: string, detail: Record<string, unknown> = {}, taskId?: string) {
  const {error} = await actor.admin.from("hr_offboarding_events").insert({organization_id: actor.org, run_id: runId, task_id: taskId ?? null, actor_id: actor.userId, action, detail});
  return !error;
}

/** Inicia la salida de una persona con las tareas sugeridas. Una sola abierta por persona. */
export async function startRun(actor: OffActor, input: {userId: unknown; lastDay: unknown; shareWithPerson?: unknown}): Promise<{id: string} | Failure> {
  if (!isUuid(input.userId)) return fail("NOT_FOUND", 404);
  if (input.userId === actor.userId) return fail("CANNOT_SELF", 403);
  const date = parseLastDay(input.lastDay, todayMx());
  if (!date.ok) return fail("INVALID_DATE", 422);
  const allowed = await canManage(actor, input.userId);
  if (allowed === null) return fail("OFFBOARDING_UNAVAILABLE", 503);
  if (!allowed) return fail("NOT_FOUND", 404);
  const {data: member, error: memberError} = await actor.admin.from("organization_memberships").select("user_id")
    .eq("organization_id", actor.org).eq("user_id", input.userId).eq("active", true).maybeSingle();
  if (memberError) return fail("OFFBOARDING_UNAVAILABLE", 503);
  if (!member) return fail("NOT_FOUND", 404);
  const share = input.shareWithPerson === true;
  const {data: run, error} = await actor.admin.from("hr_offboarding_runs").insert({
    organization_id: actor.org, subject_user_id: input.userId, last_day: date.value, subject_visible: share, created_by: actor.userId,
  }).select("id").single();
  if (error || !run) return error?.code === "23505" ? fail("RUN_EXISTS", 409) : fail("OFFBOARDING_UNAVAILABLE", 503);
  const tasks = buildTasks(date.value, todayMx()).map(t => ({
    organization_id: actor.org, run_id: run.id, title: t.title, description: t.description, area: t.area, due_on: t.dueOn,
    required: t.required, sort_order: t.sortOrder, created_by: actor.userId,
  }));
  const {error: tasksError} = await actor.admin.from("hr_offboarding_tasks").insert(tasks);
  if (tasksError) {
    // Sin tareas no hay checklist: se cierra la salida recién creada para no dejar una vacía abierta.
    await actor.admin.from("hr_offboarding_runs").update({status: "CANCELLED", cancelled_by: actor.userId, cancelled_at: new Date().toISOString()}).eq("id", run.id);
    return fail("OFFBOARDING_UNAVAILABLE", 503);
  }
  await logEvent(actor, String(run.id), "STARTED", {lastDay: date.value, shared: share, tasks: tasks.length});
  return {id: String(run.id)};
}

export type RunSummary = {id: string; subjectId: string; subjectName: string; lastDay: string; status: RunStatus; subjectVisible: boolean; mode: Mode; progress: Progress; overdue: number};

/** Salidas que el actor gestiona y la suya propia si gestión se la compartió. */
export async function listRuns(actor: OffActor): Promise<RunSummary[] | {error: string}> {
  const people = await manageablePeople(actor);
  if ("error" in people) return people;
  const manageIds = new Set(people.map(p => p.userId));
  const {data: all, error} = await actor.admin.from("hr_offboarding_runs").select(RUN_COLUMNS).eq("organization_id", actor.org).order("last_day", {ascending: false}).limit(300);
  if (error) return {error: "OFFBOARDING_UNAVAILABLE"};
  // Se filtra en memoria (no con listas de ids en la URL): gestión ve las que gestiona; la persona, la suya si se la compartieron.
  const runs = ((all ?? []) as RunDb[]).filter(r => manageIds.has(r.subject_user_id) || (r.subject_user_id === actor.userId && r.subject_visible));
  const rows = runs;
  if (!rows.length) return [];
  const {data: tasks, error: taskError} = await actor.admin.from("hr_offboarding_tasks").select("run_id,area,status,required,due_on")
    .eq("organization_id", actor.org).in("run_id", rows.map(r => r.id)).limit(20000);
  if (taskError) return {error: "OFFBOARDING_UNAVAILABLE"};
  const names = await nameMap(actor.admin, actor.org, rows.map(r => r.subject_user_id));
  if (!names) return {error: "OFFBOARDING_UNAVAILABLE"};
  const today = todayMx();
  return rows.map(r => {
    const mode: Mode = manageIds.has(r.subject_user_id) ? "MANAGE" : "SELF";
    const mine = visibleTasks(mode, (tasks ?? []).filter(t => t.run_id === r.id) as {area: Area; status: TaskStatus; required: boolean; due_on: string}[]);
    return {id: r.id, subjectId: r.subject_user_id, subjectName: names.get(r.subject_user_id) ?? "—", lastDay: r.last_day, status: r.status, subjectVisible: r.subject_visible,
      mode, progress: progress(mine), overdue: mine.filter(t => t.status === "PENDING" && t.due_on < today).length};
  });
}

export type TaskView = {id: string; title: string; description: string | null; area: Area; dueOn: string; required: boolean; status: TaskStatus; resolvedByName: string | null; resolvedAt: string | null; note: string | null; overdue: boolean; canMarkDone: boolean};
export type RunView = {id: string; subjectId: string; subjectName: string; lastDay: string; status: RunStatus; subjectVisible: boolean; mode: Mode; progress: Progress; canClose: boolean; tasks: TaskView[]; completedAt: string | null};

async function runAccess(actor: OffActor, runId: unknown): Promise<{run: RunDb; mode: Mode} | null> {
  if (!isUuid(runId)) return null;
  const {data} = await actor.admin.from("hr_offboarding_runs").select(RUN_COLUMNS).eq("organization_id", actor.org).eq("id", runId).maybeSingle();
  if (!data) return null;
  const run = data as RunDb;
  const manage = await canManage(actor, run.subject_user_id);
  if (manage) return {run, mode: "MANAGE"};
  if (run.subject_user_id === actor.userId && run.subject_visible) return {run, mode: "SELF"};
  return null;
}

/** Salida completa con las tareas que este actor puede ver. null = no existe o sin acceso (indistinguible). */
export async function loadRun(actor: OffActor, runId: unknown): Promise<RunView | null | {error: string}> {
  const access = await runAccess(actor, runId);
  if (!access) return null;
  const {run, mode} = access;
  const {data, error} = await actor.admin.from("hr_offboarding_tasks").select(TASK_COLUMNS).eq("organization_id", actor.org).eq("run_id", run.id).order("sort_order").order("created_at");
  if (error) return {error: "OFFBOARDING_UNAVAILABLE"};
  const all = (data ?? []) as TaskDb[];
  const shown = visibleTasks(mode, all.map(t => ({...t, area: t.area})));
  const names = await nameMap(actor.admin, actor.org, [run.subject_user_id, ...shown.map(t => t.resolved_by).filter((v): v is string => !!v)]);
  if (!names) return {error: "OFFBOARDING_UNAVAILABLE"};
  const today = todayMx();
  // El progreso de la persona cuenta solo lo suyo; el de gestión, todo (y solo gestión puede cerrar).
  const p = progress(shown.map(t => ({status: t.status, required: t.required})));
  return {
    id: run.id, subjectId: run.subject_user_id, subjectName: names.get(run.subject_user_id) ?? "—", lastDay: run.last_day, status: run.status,
    subjectVisible: run.subject_visible, mode, progress: p, canClose: mode === "MANAGE" && run.status === "OPEN" && canCloseRun(p), completedAt: run.completed_at,
    tasks: shown.map(t => ({
      id: t.id, title: t.title, description: t.description, area: t.area, dueOn: t.due_on, required: t.required, status: t.status,
      resolvedByName: t.resolved_by ? names.get(t.resolved_by) ?? "—" : null, resolvedAt: t.resolved_at, note: t.note,
      overdue: t.status === "PENDING" && t.due_on < today, canMarkDone: run.status === "OPEN" && canResolveTask(mode, t.area, "DONE", t.status),
    })),
  };
}

const mapTriggerError = (message: string | undefined): Failure | null => {
  if (message?.includes("HR_OFFBOARDING_RUN_CLOSED") || message?.includes("HR_OFFBOARDING_RUN_FINAL")) return fail("RUN_CLOSED", 409);
  if (message?.includes("HR_OFFBOARDING_REQUIRED_PENDING")) return fail("REQUIRED_PENDING", 409);
  return null;
};

/** Marca una tarea como hecha, la omite (con motivo) o la reabre. La persona solo marca como hechas las suyas. */
export async function resolveTask(actor: OffActor, runId: unknown, taskId: unknown, to: unknown, note: unknown): Promise<{ok: true} | Failure> {
  const access = await runAccess(actor, runId);
  if (!access) return fail("NOT_FOUND", 404);
  if (access.run.status !== "OPEN") return fail("RUN_CLOSED", 409);
  if (!isUuid(taskId)) return fail("NOT_FOUND", 404);
  if (to !== "DONE" && to !== "SKIPPED" && to !== "PENDING") return fail("INVALID_ACTION", 422);
  const {data: t, error} = await actor.admin.from("hr_offboarding_tasks").select("id,area,status").eq("organization_id", actor.org).eq("run_id", access.run.id).eq("id", taskId).maybeSingle();
  if (error) return fail("OFFBOARDING_UNAVAILABLE", 503);
  if (!t || !visibleTasks(access.mode, [{area: t.area as Area}]).length) return fail("NOT_FOUND", 404);
  if (!canResolveTask(access.mode, t.area as Area, to, t.status as TaskStatus)) return fail("FORBIDDEN", 403);
  const clean = sanitizeNote(note);
  if (to === "SKIPPED" && (!clean || clean.length < 3)) return fail("NOTE_REQUIRED", 422);
  const patch = to === "PENDING"
    ? {status: "PENDING", resolved_by: null, resolved_at: null, note: null}
    : {status: to, resolved_by: actor.userId, resolved_at: new Date().toISOString(), note: clean};
  const {error: upError} = await actor.admin.from("hr_offboarding_tasks").update(patch).eq("organization_id", actor.org).eq("run_id", access.run.id).eq("id", t.id);
  if (upError) return mapTriggerError(upError.message) ?? fail("OFFBOARDING_UNAVAILABLE", 503);
  await logEvent(actor, access.run.id, to === "DONE" ? "TASK_DONE" : to === "SKIPPED" ? "TASK_SKIPPED" : "TASK_REOPENED", {area: t.area}, String(t.id));
  return {ok: true};
}

/** Agrega una tarea propia a la salida (solo gestión). */
export async function addTask(actor: OffActor, runId: unknown, input: {title: unknown; area: unknown; dueOn: unknown; required?: unknown; description?: unknown}): Promise<{id: string} | Failure> {
  const access = await runAccess(actor, runId);
  if (!access || access.mode !== "MANAGE") return fail("NOT_FOUND", 404);
  if (access.run.status !== "OPEN") return fail("RUN_CLOSED", 409);
  const title = sanitizeTitle(input.title);
  if (!title) return fail("INVALID_TITLE", 422);
  if (!isArea(input.area)) return fail("INVALID_AREA", 422);
  const due = parseLastDay(input.dueOn, todayMx());
  if (!due.ok) return fail("INVALID_DATE", 422);
  const {count, error: countError} = await actor.admin.from("hr_offboarding_tasks").select("id", {count: "exact", head: true}).eq("organization_id", actor.org).eq("run_id", access.run.id);
  if (countError) return fail("OFFBOARDING_UNAVAILABLE", 503);
  if ((count ?? 0) >= MAX_TASKS_PER_RUN) return fail("TOO_MANY_TASKS", 409);
  const {data, error} = await actor.admin.from("hr_offboarding_tasks").insert({
    organization_id: actor.org, run_id: access.run.id, title, description: sanitizeNote(input.description)?.slice(0, 500) ?? null, area: input.area,
    due_on: due.value, required: input.required !== false, sort_order: ((count ?? 0) + 1) * 10 + 5, created_by: actor.userId,
  }).select("id").single();
  if (error || !data) return mapTriggerError(error?.message) ?? fail("OFFBOARDING_UNAVAILABLE", 503);
  await logEvent(actor, access.run.id, "TASK_ADDED", {area: input.area, title}, String(data.id));
  return {id: String(data.id)};
}

/** Comparte la salida con la persona (solo gestión). No se puede deshacer: la persona ya la vio. */
export async function shareRun(actor: OffActor, runId: unknown): Promise<{ok: true} | Failure> {
  const access = await runAccess(actor, runId);
  if (!access || access.mode !== "MANAGE") return fail("NOT_FOUND", 404);
  if (access.run.status !== "OPEN") return fail("RUN_CLOSED", 409);
  if (access.run.subject_visible) return {ok: true};
  const {error} = await actor.admin.from("hr_offboarding_runs").update({subject_visible: true}).eq("organization_id", actor.org).eq("id", access.run.id).eq("status", "OPEN");
  if (error) return mapTriggerError(error.message) ?? fail("OFFBOARDING_UNAVAILABLE", 503);
  await logEvent(actor, access.run.id, "SHARED");
  return {ok: true};
}

/** Cierra la salida. Exige que no quede ninguna tarea obligatoria pendiente (también lo impone la BD). */
export async function completeRun(actor: OffActor, runId: unknown): Promise<{ok: true} | Failure> {
  const access = await runAccess(actor, runId);
  if (!access || access.mode !== "MANAGE") return fail("NOT_FOUND", 404);
  if (access.run.status !== "OPEN") return fail("RUN_CLOSED", 409);
  const {data, error: readError} = await actor.admin.from("hr_offboarding_tasks").select("status,required").eq("organization_id", actor.org).eq("run_id", access.run.id);
  if (readError) return fail("OFFBOARDING_UNAVAILABLE", 503);
  if (!canCloseRun(progress((data ?? []) as {status: TaskStatus; required: boolean}[]))) return fail("REQUIRED_PENDING", 409);
  const {error} = await actor.admin.from("hr_offboarding_runs").update({status: "COMPLETED", completed_at: new Date().toISOString()})
    .eq("organization_id", actor.org).eq("id", access.run.id).eq("status", "OPEN");
  if (error) return mapTriggerError(error.message) ?? fail("OFFBOARDING_UNAVAILABLE", 503);
  await logEvent(actor, access.run.id, "COMPLETED");
  return {ok: true};
}

/** Cancela la salida (solo gestión). Conserva las tareas como historial. */
export async function cancelRun(actor: OffActor, runId: unknown): Promise<{ok: true} | Failure> {
  const access = await runAccess(actor, runId);
  if (!access || access.mode !== "MANAGE") return fail("NOT_FOUND", 404);
  if (access.run.status !== "OPEN") return fail("RUN_CLOSED", 409);
  const {error} = await actor.admin.from("hr_offboarding_runs").update({status: "CANCELLED", cancelled_by: actor.userId, cancelled_at: new Date().toISOString()})
    .eq("organization_id", actor.org).eq("id", access.run.id).eq("status", "OPEN");
  if (error) return mapTriggerError(error.message) ?? fail("OFFBOARDING_UNAVAILABLE", 503);
  await logEvent(actor, access.run.id, "CANCELLED");
  return {ok: true};
}

/** Cuerpo JSON acotado: estas rutas solo reciben metadatos. */
export async function readBody(req: Request, maxBytes = 8_192): Promise<Record<string, unknown> | null> {
  const text = await req.text();
  if (text.length > maxBytes) return null;
  try { const v = text ? JSON.parse(text) : {}; return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
}
