import "server-only";
/**
 * Capa de servidor de Gastos. Cada llamada parte de `documentsActor` (sesión + empresa + membresía activa) y usa el
 * mismo alcance que el archivero (`scopeOf`): la persona ve lo suyo, el líder solo a su equipo directo y el admin su empresa.
 * "No existe" y "sin acceso" responden igual. Los cambios de estado los decide la base, no esta capa.
 */
import {scopeOf} from "../employee-documents/policy.ts";
import {fail, isUuid, type DocActor, type Failure} from "../employee-documents/server";
import {notifyInApp} from "../in-app-notice";
import {completeFile, prepareFile, removeObjects, signedFile} from "./files";
import {
  REVIEWABLE, SPEND_ACTIONS, SPEND_STATUS, actionsFor, expenseInput, isCurrency, isEditable, isStatus, isoDate, line, reasonText, spendFailure,
  type SpendAction, type SpendStatus,
} from "./policy.ts";

export type Person = {userId: string; name: string; reportsTo: string | null; active: boolean};
export type ExpenseRow = {
  id: string; user_id: string; concept: string; category_id: string; spent_on: string; amount_minor: number; currency: string; merchant: string | null; note: string | null; trip_id: string | null;
  status: SpendStatus; version: number; submitted_at: string | null; decided_by: string | null; decided_at: string | null; decision_reason: string | null; created_at: string;
};
const COLUMNS = "id,user_id,concept,category_id,spent_on,amount_minor,currency,merchant,note,trip_id,status,version,submitted_at,decided_by,decided_at,decision_reason,created_at";
export const isAdminRole = (a: DocActor) => a.role === "owner" || a.role === "admin";
export const isLeaderRole = (a: DocActor) => a.role === "manager" || a.role === "supervisor";
export const todayMx = () => new Date().toLocaleDateString("en-CA", {timeZone: "America/Mexico_City"});

export async function companyPeople(a: DocActor): Promise<Map<string, Person> | null> {
  const {data, error} = await a.admin.from("organization_memberships").select("user_id,display_name,reports_to,active").eq("organization_id", a.org).order("display_name").limit(5000);
  if (error) return null;
  return new Map((data ?? []).map(m => [String(m.user_id), {userId: String(m.user_id), name: String(m.display_name ?? "—"), reportsTo: (m.reports_to as string | null) ?? null, active: m.active === true}]));
}
/** Relación con el dueño del gasto. La propia persona siempre es OWNER, aunque sea admin. */
export function relationTo(a: DocActor, owner: Person | undefined): "OWNER" | "REVIEWER" | null {
  if (!owner) return null;
  if (owner.userId === a.userId) return "OWNER";
  return scopeOf({userId: a.userId, role: a.role}, owner) === "NONE" ? null : "REVIEWER";
}
/** A quiénes puede revisar: admin a todos menos a sí mismo; líder, a su equipo directo activo. */
export const reviewees = (a: DocActor, people: Map<string, Person>) => [...people.values()].filter(p => relationTo(a, p) === "REVIEWER");

export type View = "mios" | "aprobar" | "empresa";
export type Filters = {status: SpendStatus[]; category: string | null; currency: string | null; from: string | null; to: string | null; person: string | null; page: number};
export const PAGE_SIZE = 30;
/** Vista que de verdad le corresponde; una vista sin permiso cae en Mis gastos. */
export function allowedView(a: DocActor, raw: unknown): View {
  if (raw === "empresa" && isAdminRole(a)) return "empresa";
  if (raw === "aprobar" && (isAdminRole(a) || isLeaderRole(a))) return "aprobar";
  return "mios";
}
export function readFilters(q: Record<string, string | undefined>, view: View): Filters {
  const allowed: readonly SpendStatus[] = view === "mios" ? SPEND_STATUS : REVIEWABLE;
  const status = isStatus(q.estado) && allowed.includes(q.estado) ? [q.estado] : view === "aprobar" && q.estado !== "todos" ? ["SUBMITTED" as const] : [...allowed];
  const page = Number(q.pagina);
  return {status, category: isUuid(q.categoria) ? q.categoria! : null, currency: isCurrency(q.moneda) ? q.moneda : null, from: isoDate(q.desde), to: isoDate(q.hasta),
    person: view !== "mios" && isUuid(q.persona) ? q.persona! : null, page: Number.isInteger(page) && page > 1 && page < 1000 ? page : 1};
}
export type Total = {currency: string; status: SpendStatus; items: number; total_minor: string};
export async function listExpenses(a: DocActor, view: View, f: Filters, people: Map<string, Person>): Promise<{rows: ExpenseRow[]; more: boolean; totals: Total[]; receipts: Map<string, number>} | null> {
  // null = toda la empresa (solo admin). La lista de personas sale del servidor, nunca de la URL.
  let users: string[] | null = view === "mios" ? [a.userId] : view === "empresa" ? null : reviewees(a, people).map(p => p.userId);
  if (f.person) users = users === null ? [f.person] : users.filter(u => u === f.person);
  if (users && !users.length) return {rows: [], more: false, totals: [], receipts: new Map()};
  const from = (f.page - 1) * PAGE_SIZE;
  let q = a.admin.from("expenses").select(COLUMNS).eq("organization_id", a.org).in("status", f.status);
  if (users) q = q.in("user_id", users);
  if (f.category) q = q.eq("category_id", f.category);
  if (f.currency) q = q.eq("currency", f.currency);
  if (f.from) q = q.gte("spent_on", f.from);
  if (f.to) q = q.lte("spent_on", f.to);
  const [list, totals] = await Promise.all([
    (view === "aprobar" ? q.order("submitted_at", {ascending: true}) : q.order("spent_on", {ascending: false}).order("created_at", {ascending: false})).order("id").range(from, from + PAGE_SIZE),
    a.admin.rpc("expense_totals", {p_org: a.org, p_users: users, p_status: f.status, p_category: f.category, p_currency: f.currency, p_from: f.from, p_to: f.to}),
  ]);
  if (list.error || totals.error) return null;
  const rows = ((list.data ?? []) as ExpenseRow[]), page = rows.slice(0, PAGE_SIZE), receipts = new Map<string, number>();
  if (page.length) {
    const r = await a.admin.from("expense_receipts").select("expense_id").eq("organization_id", a.org).in("expense_id", page.map(e => e.id));
    if (r.error) return null;
    for (const x of r.data ?? []) receipts.set(String(x.expense_id), (receipts.get(String(x.expense_id)) ?? 0) + 1);
  }
  return {rows: page, more: rows.length > PAGE_SIZE, totals: (totals.data ?? []) as Total[], receipts};
}

export type Category = {id: string; name: string; active: boolean};
export async function expenseConfig(a: DocActor): Promise<{categories: Category[]; receiptRequired: boolean} | null> {
  const seeded = await a.admin.rpc("expense_ensure_defaults", {p_org: a.org});
  if (seeded.error) return null;
  const [c, s] = await Promise.all([
    a.admin.from("expense_categories").select("id,name,active").eq("organization_id", a.org).order("sort_order").order("name").limit(100),
    a.admin.from("expense_settings").select("receipt_required").eq("organization_id", a.org).maybeSingle(),
  ]);
  return c.error || s.error ? null : {categories: (c.data ?? []) as Category[], receiptRequired: s.data?.receipt_required === true};
}

export type Receipt = {id: string; filename: string; mime: string; bytes: number; createdAt: string; usedElsewhere: boolean};
export type HistoryItem = {id: number; action: string; actor: string; reason: string | null; at: string};
export type ExpenseDetail = {row: ExpenseRow; owner: Person; relation: "OWNER" | "REVIEWER"; receipts: Receipt[]; history: HistoryItem[]; actions: SpendAction[]; editable: boolean; decidedBy: string | null; approver: string | null};
async function readable(a: DocActor, id: unknown) {
  if (!isUuid(id)) return null;
  const {data, error} = await a.admin.from("expenses").select(COLUMNS).eq("organization_id", a.org).eq("id", id).maybeSingle();
  if (error || !data) return null;
  const row = data as ExpenseRow, people = await companyPeople(a), owner = people?.get(row.user_id), relation = relationTo(a, owner);
  if (!people || !owner || !relation || (relation === "REVIEWER" && row.status === "DRAFT")) return null;
  return {row, people, owner, relation};
}
/** ¿Este archivo ya respalda otro gasto de la empresa? Solo sí o no: nunca de quién ni cuál. */
async function reused(a: DocActor, expenseId: string, hashes: string[]): Promise<Set<string>> {
  if (!hashes.length) return new Set();
  const {data} = await a.admin.from("expense_receipts").select("sha256").eq("organization_id", a.org).neq("expense_id", expenseId).in("sha256", hashes).limit(1000);
  return new Set((data ?? []).map(r => String(r.sha256)));
}
export async function loadExpense(a: DocActor, id: unknown): Promise<ExpenseDetail | null> {
  const r = await readable(a, id);
  if (!r) return null;
  const {row, people, owner, relation} = r;
  const [files, events, approvers] = await Promise.all([
    a.admin.from("expense_receipts").select("id,filename,mime_type,byte_size,sha256,created_at").eq("organization_id", a.org).eq("expense_id", row.id).order("created_at"),
    a.admin.from("expense_events").select("id,action,actor_id,reason,created_at").eq("organization_id", a.org).eq("expense_id", row.id).neq("action", "RECEIPT_DOWNLOADED").order("id", {ascending: false}).limit(100),
    row.status === "SUBMITTED" ? a.admin.rpc("spend_approvers", {p_org: a.org, p_subject: row.user_id}) : Promise.resolve({data: [] as string[], error: null}),
  ]);
  if (files.error || events.error) return null;
  const again = await reused(a, row.id, (files.data ?? []).map(f => String(f.sha256))), name = (u: unknown) => people.get(String(u))?.name ?? "—";
  const turn = (approvers.data ?? []) as unknown[];
  return {
    row, owner, relation, editable: relation === "OWNER" && isEditable(row.status), decidedBy: row.decided_by ? name(row.decided_by) : null,
    approver: turn.length ? (String(turn[0]) === owner.reportsTo ? name(turn[0]) : "ADMIN") : null,
    actions: actionsFor(row.status, {isOwner: relation === "OWNER", canDecide: relation === "REVIEWER"}),
    receipts: (files.data ?? []).map(f => ({id: String(f.id), filename: String(f.filename), mime: String(f.mime_type), bytes: Number(f.byte_size), createdAt: String(f.created_at), usedElsewhere: again.has(String(f.sha256))})),
    history: (events.data ?? []).map(e => ({id: Number(e.id), action: String(e.action), actor: name(e.actor_id), reason: (e.reason as string | null) ?? null, at: String(e.created_at)})),
  };
}

export async function saveExpense(a: DocActor, body: Record<string, unknown>): Promise<{id: string; version: number} | Failure> {
  const data = expenseInput(body, todayMx());
  if ("error" in data) return fail(data.error, 422);
  const editing = body.id !== undefined && body.id !== null;
  if (editing ? !isUuid(body.id) || !Number.isInteger(body.version) : !isUuid(body.clientKey)) return fail("EXPENSE_NOT_FOUND", 404);
  const {data: out, error} = await a.admin.rpc("expense_save", {p_org: a.org, p_actor: a.userId, p_expense: editing ? body.id : null, p_version: editing ? body.version : null, p_client_key: editing ? null : body.clientKey, p_data: data});
  if (error || !out) return spendFailure(error?.message);
  return {id: String(out.id), version: Number(out.version)};
}

const DECISION_TITLE: Partial<Record<SpendAction, string>> = {approve: "Tu gasto fue aprobado", return: "Te devolvieron un gasto para corregirlo", reject: "Tu gasto fue rechazado"};
export async function transitionExpense(a: DocActor, body: Record<string, unknown>): Promise<{version: number; status: SpendStatus} | Failure> {
  const action = body.action as SpendAction;
  if (!SPEND_ACTIONS.includes(action) || !isUuid(body.id) || !Number.isInteger(body.version)) return fail("EXPENSE_NOT_FOUND", 404);
  const reason = action === "return" || action === "reject" ? reasonText(body.reason) : null;
  if ((action === "return" || action === "reject") && !reason) return fail("EXPENSE_REASON_REQUIRED", 422);
  const {data, error} = await a.admin.rpc("expense_transition", {p_org: a.org, p_actor: a.userId, p_expense: body.id, p_version: body.version, p_action: action, p_reason: reason});
  if (error || !data) return spendFailure(error?.message);
  if (data.changed) await announce(a, String(body.id), Number(data.version), action);
  return {version: Number(data.version), status: data.status as SpendStatus};
}
/** Avisos sin monto, concepto ni motivo: eso se lee dentro de la app. */
async function announce(a: DocActor, id: string, version: number, action: SpendAction) {
  const href = "/gastos/" + id + "?empresa=" + a.org, dedupe = "expense:" + id + ":" + version;
  const {data} = await a.admin.from("expenses").select("user_id").eq("organization_id", a.org).eq("id", id).maybeSingle();
  if (!data) return;
  if (action === "submit") {
    const {data: ids} = await a.admin.rpc("spend_approvers", {p_org: a.org, p_subject: data.user_id});
    await notifyInApp(a.admin, ((ids ?? []) as unknown[]).map(u => ({userId: String(u), dedupe, category: "operations" as const, title: "Tienes un gasto por aprobar", href})));
  } else if (DECISION_TITLE[action]) await notifyInApp(a.admin, [{userId: String(data.user_id), dedupe, category: "operations", title: DECISION_TITLE[action]!, href}]);
}
export async function deleteExpense(a: DocActor, id: unknown): Promise<{ok: true} | Failure> {
  if (!isUuid(id)) return fail("EXPENSE_NOT_FOUND", 404);
  const {data, error} = await a.admin.rpc("expense_delete_draft", {p_org: a.org, p_actor: a.userId, p_expense: id});
  if (error) return spendFailure(error.message);
  await removeObjects(a, (data ?? []) as string[]);
  return {ok: true};
}

export async function prepareReceipt(a: DocActor, body: Record<string, unknown>) {
  const r = await readable(a, body.expenseId);
  if (!r || r.relation !== "OWNER") return fail("EXPENSE_NOT_FOUND", 404);
  if (!isEditable(r.row.status)) return fail("EXPENSE_NOT_EDITABLE", 409);
  return prepareFile(a, "EXPENSE", r.row.id, {filename: body.filename, size: body.size});
}
export async function completeReceipt(a: DocActor, pendingId: unknown): Promise<{id: string; usedElsewhere: boolean} | Failure> {
  const done = await completeFile(a, "EXPENSE", pendingId);
  if ("error" in done) return done;
  return {id: done.id, usedElsewhere: (await reused(a, done.targetId, [done.sha256])).size > 0};
}
export async function removeReceipt(a: DocActor, id: unknown): Promise<{ok: true} | Failure> {
  if (!isUuid(id)) return fail("EXPENSE_NOT_FOUND", 404);
  const {data, error} = await a.admin.rpc("expense_receipt_remove", {p_org: a.org, p_actor: a.userId, p_receipt: id});
  if (error) return spendFailure(error.message);
  await removeObjects(a, [data as string | null]);
  return {ok: true};
}
export async function downloadReceipt(a: DocActor, id: unknown): Promise<{url: string} | Failure> {
  if (!isUuid(id)) return fail("EXPENSE_NOT_FOUND", 404);
  const {data: f} = await a.admin.from("expense_receipts").select("id,expense_id,object_path,filename").eq("organization_id", a.org).eq("id", id).maybeSingle();
  const r = f ? await readable(a, f.expense_id) : null;
  if (!f || !r) return fail("EXPENSE_NOT_FOUND", 404);
  const link = await signedFile(a, String(f.object_path), String(f.filename));
  if ("error" in link) return link;
  // Sin bitácora no hay descarga.
  const {error} = await a.admin.from("expense_events").insert({organization_id: a.org, expense_id: r.row.id, user_id: r.row.user_id, actor_id: a.userId, action: "RECEIPT_DOWNLOADED", detail: {receipt_id: f.id}});
  return error ? fail("UNAVAILABLE", 503) : link;
}

const CONFIG_ACTIONS = ["receipt_required", "category_create", "category_rename", "category_active"];
export async function configureExpenses(a: DocActor, body: Record<string, unknown>): Promise<{ok: true} | Failure> {
  if (!isAdminRole(a)) return fail("EXPENSE_NOT_FOUND", 404);
  const action = String(body.action ?? ""), flag = typeof body.flag === "boolean" ? body.flag : null, named = action === "category_create" || action === "category_rename";
  const name = named ? line(body.name, 2, 60) : null;
  if (!CONFIG_ACTIONS.includes(action) || (!named && flag === null) || (action.startsWith("category_") && action !== "category_create" && !isUuid(body.categoryId))) return fail("EXPENSE_NOT_FOUND", 404);
  if (named && !name) return fail("EXPENSE_CATEGORY_NAME", 422);
  const {error} = await a.admin.rpc("expense_configure", {p_org: a.org, p_actor: a.userId, p_action: action, p_category: action === "category_create" || !isUuid(body.categoryId) ? null : body.categoryId, p_name: name, p_flag: named ? null : flag});
  return error ? spendFailure(error.message) : {ok: true};
}
