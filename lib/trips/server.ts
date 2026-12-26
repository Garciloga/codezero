import "server-only";
/** Capa de servidor de Viajes. Mismas reglas de acceso que Gastos (`relationTo`); los estados los decide la base. */
import {fail, isUuid, type DocActor, type Failure} from "../employee-documents/server";
import {completeFile, prepareFile, removeObjects, signedFile} from "../expenses/files";
import {REVIEWABLE, SPEND_ACTIONS, SPEND_STATUS, actionsFor, isEditable, isStatus, isoDate, reasonText, spendFailure, type SpendAction, type SpendStatus} from "../expenses/policy.ts";
import {PAGE_SIZE, companyPeople, relationTo, reviewees, type HistoryItem, type Person, type View} from "../expenses/server";
import {notifyInApp} from "../in-app-notice";
import {budgetLines, itemInput, tripInput, type BudgetLine, type ItemKind, type SpendTotal} from "./policy.ts";

export type TripRow = {
  id: string; user_id: string; destination: string; purpose: string; starts_on: string; ends_on: string; budget_minor: number; currency: string; status: SpendStatus; version: number;
  submitted_at: string | null; decided_by: string | null; decided_at: string | null; decision_reason: string | null;
};
export type TripItem = {
  id: string; kind: ItemKind; provider: string; confirmation_code: string | null; starts_at: string; starts_tz: string; ends_at: string | null; ends_tz: string | null;
  cost_minor: number | null; currency: string | null; note: string | null; version: number; filename: string | null; byte_size: number | null;
};
const COLUMNS = "id,user_id,destination,purpose,starts_on,ends_on,budget_minor,currency,status,version,submitted_at,decided_by,decided_at,decision_reason";
const ITEM_COLUMNS = "id,kind,provider,confirmation_code,starts_at,starts_tz,ends_at,ends_tz,cost_minor,currency,note,version,filename,byte_size";

export type TripFilters = {status: SpendStatus[]; person: string | null; from: string | null; to: string | null; page: number};
export function readTripFilters(q: Record<string, string | undefined>, view: View): TripFilters {
  const allowed: readonly SpendStatus[] = view === "mios" ? SPEND_STATUS : REVIEWABLE, page = Number(q.pagina);
  return {status: isStatus(q.estado) && allowed.includes(q.estado) ? [q.estado] : view === "aprobar" && q.estado !== "todos" ? ["SUBMITTED"] : [...allowed],
    person: view !== "mios" && isUuid(q.persona) ? q.persona! : null, from: isoDate(q.desde), to: isoDate(q.hasta), page: Number.isInteger(page) && page > 1 && page < 1000 ? page : 1};
}
export async function listTrips(a: DocActor, view: View, f: TripFilters, people: Map<string, Person>): Promise<{rows: TripRow[]; more: boolean} | null> {
  let users: string[] | null = view === "mios" ? [a.userId] : view === "empresa" ? null : reviewees(a, people).map(p => p.userId);
  if (f.person) users = users === null ? [f.person] : users.filter(u => u === f.person);
  if (users && !users.length) return {rows: [], more: false};
  let q = a.admin.from("trips").select(COLUMNS).eq("organization_id", a.org).in("status", f.status);
  if (users) q = q.in("user_id", users);
  // Viajes que tocan el periodo, no solo los que empiezan en él.
  if (f.from) q = q.gte("ends_on", f.from);
  if (f.to) q = q.lte("starts_on", f.to);
  const from = (f.page - 1) * PAGE_SIZE;
  const {data, error} = await (view === "aprobar" ? q.order("submitted_at", {ascending: true}) : q.order("starts_on", {ascending: false})).order("id").range(from, from + PAGE_SIZE);
  return error ? null : {rows: ((data ?? []) as TripRow[]).slice(0, PAGE_SIZE), more: (data ?? []).length > PAGE_SIZE};
}
/** Viajes propios aprobados, para ligar gastos. `keep` conserva el que ya tenía el gasto aunque hoy esté en revisión. */
export async function linkableTrips(a: DocActor, keep: string | null = null): Promise<{id: string; destination: string; startsOn: string}[]> {
  const mine = () => a.admin.from("trips").select("id,destination,starts_on").eq("organization_id", a.org).eq("user_id", a.userId);
  const [open, kept] = await Promise.all([mine().eq("status", "APPROVED").order("starts_on", {ascending: false}).limit(100), keep ? mine().eq("id", keep) : Promise.resolve({data: [], error: null})]);
  const rows = new Map([...(open.data ?? []), ...(kept.data ?? [])].map(t => [String(t.id), t]));
  return [...rows.values()].map(t => ({id: String(t.id), destination: String(t.destination), startsOn: String(t.starts_on)}));
}

async function readable(a: DocActor, id: unknown) {
  if (!isUuid(id)) return null;
  const {data, error} = await a.admin.from("trips").select(COLUMNS).eq("organization_id", a.org).eq("id", id).maybeSingle();
  if (error || !data) return null;
  const row = data as TripRow, people = await companyPeople(a), owner = people?.get(row.user_id), relation = relationTo(a, owner);
  if (!people || !owner || !relation || (relation === "REVIEWER" && row.status === "DRAFT")) return null;
  return {row, people, owner, relation};
}
export async function tripName(a: DocActor, id: string | null): Promise<string | null> {
  return id ? (await readable(a, id))?.row.destination ?? null : null;
}
/** ¿Se cruza con una ausencia aprobada? Solo lectura; no devuelve tipo ni fechas. null = no se pudo comprobar. */
async function overlapsAbsence(a: DocActor, row: TripRow): Promise<boolean | null> {
  const {data: employees, error} = await a.admin.from("tt_employees").select("id").eq("organization_id", a.org).eq("user_id", row.user_id).limit(20);
  if (error) return null;
  if (!employees?.length) return false;
  const {data, error: leaveError} = await a.admin.from("leave_requests").select("id").eq("tenant_id", a.org).in("employee_id", employees.map(e => e.id)).eq("status", "APPROVED")
    .lte("start_date", row.ends_on).gte("end_date", row.starts_on).limit(1);
  return leaveError ? null : (data ?? []).length > 0;
}

export type LinkedExpense = {id: string; concept: string; spent_on: string; amount_minor: number; currency: string; status: SpendStatus};
export type TripDetail = {
  row: TripRow; owner: Person; relation: "OWNER" | "REVIEWER"; items: TripItem[]; history: HistoryItem[]; actions: SpendAction[]; editable: boolean; itinerary: boolean; approver: string | null; decidedBy: string | null;
  budget: BudgetLine[]; expenses: LinkedExpense[]; absence: boolean | null;
};
export async function loadTrip(a: DocActor, id: unknown): Promise<TripDetail | null> {
  const r = await readable(a, id);
  if (!r) return null;
  const {row, people, owner, relation} = r, mine = relation === "OWNER";
  // Quien revisa no ve los borradores de gasto de otra persona.
  const statuses: SpendStatus[] = mine ? ["DRAFT", "SUBMITTED", "RETURNED", "APPROVED"] : ["SUBMITTED", "RETURNED", "APPROVED"];
  const [items, events, approvers, spend, linked, absence] = await Promise.all([
    a.admin.from("trip_items").select(ITEM_COLUMNS).eq("organization_id", a.org).eq("trip_id", row.id).order("starts_at").limit(50),
    a.admin.from("trip_events").select("id,action,actor_id,reason,created_at").eq("organization_id", a.org).eq("trip_id", row.id).neq("action", "FILE_DOWNLOADED").order("id", {ascending: false}).limit(100),
    row.status === "SUBMITTED" ? a.admin.rpc("spend_approvers", {p_org: a.org, p_subject: row.user_id}) : Promise.resolve({data: [] as string[], error: null}),
    a.admin.rpc("trip_spend", {p_org: a.org, p_trip: row.id, p_status: statuses}),
    a.admin.from("expenses").select("id,concept,spent_on,amount_minor,currency,status").eq("organization_id", a.org).eq("trip_id", row.id).in("status", mine ? SPEND_STATUS : REVIEWABLE).order("spent_on", {ascending: false}).limit(100),
    row.status === "REJECTED" || row.status === "CANCELLED" ? Promise.resolve(false) : overlapsAbsence(a, row),
  ]);
  if (items.error || events.error || spend.error || linked.error) return null;
  const name = (u: unknown) => people.get(String(u))?.name ?? "—", turn = (approvers.data ?? []) as unknown[];
  return {
    row, owner, relation, absence, items: (items.data ?? []) as TripItem[], expenses: (linked.data ?? []) as LinkedExpense[],
    budget: budgetLines({minor: row.budget_minor, currency: row.currency}, (spend.data ?? []) as SpendTotal[]),
    history: (events.data ?? []).map(e => ({id: Number(e.id), action: String(e.action), actor: name(e.actor_id), reason: (e.reason as string | null) ?? null, at: String(e.created_at)})),
    editable: mine && (isEditable(row.status) || row.status === "APPROVED"), itinerary: mine && row.status !== "REJECTED" && row.status !== "CANCELLED",
    actions: actionsFor(row.status, {isOwner: mine, canDecide: !mine}), decidedBy: row.decided_by ? name(row.decided_by) : null,
    approver: turn.length ? (String(turn[0]) === owner.reportsTo ? name(turn[0]) : "ADMIN") : null,
  };
}

const DECISION_TITLE: Partial<Record<SpendAction, string>> = {approve: "Tu viaje fue aprobado", return: "Te devolvieron una solicitud de viaje para corregirla", reject: "Tu solicitud de viaje fue rechazada"};
const link = (a: DocActor, id: string) => "/viajes/" + id + "?empresa=" + a.org;
/** Avisos sin destino, presupuesto ni motivo. */
async function askApproval(a: DocActor, id: string, version: number, title: string) {
  const {data: ids} = await a.admin.rpc("spend_approvers", {p_org: a.org, p_subject: a.userId});
  await notifyInApp(a.admin, ((ids ?? []) as unknown[]).map(u => ({userId: String(u), dedupe: "trip:" + id + ":" + version, category: "operations" as const, title, href: link(a, id)})));
}
export async function saveTrip(a: DocActor, body: Record<string, unknown>): Promise<{id: string; version: number; status: SpendStatus; reapproval: boolean} | Failure> {
  const data = tripInput(body);
  if ("error" in data) return fail(data.error, 422);
  const editing = body.id !== undefined && body.id !== null;
  if (editing ? !isUuid(body.id) || !Number.isInteger(body.version) : !isUuid(body.clientKey)) return fail("EXPENSE_NOT_FOUND", 404);
  const {data: out, error} = await a.admin.rpc("trip_save", {p_org: a.org, p_actor: a.userId, p_trip: editing ? body.id : null, p_version: editing ? body.version : null, p_client_key: editing ? null : body.clientKey, p_data: data});
  if (error || !out) return spendFailure(error?.message);
  if (out.reapproval) await askApproval(a, String(out.id), Number(out.version), "Un viaje aprobado cambió y necesita tu aprobación");
  return {id: String(out.id), version: Number(out.version), status: out.status as SpendStatus, reapproval: out.reapproval === true};
}
export async function transitionTrip(a: DocActor, body: Record<string, unknown>): Promise<{version: number; status: SpendStatus} | Failure> {
  const action = body.action as SpendAction, id = body.id;
  if (!SPEND_ACTIONS.includes(action) || !isUuid(id) || !Number.isInteger(body.version)) return fail("EXPENSE_NOT_FOUND", 404);
  const reason = action === "return" || action === "reject" ? reasonText(body.reason) : null;
  if ((action === "return" || action === "reject") && !reason) return fail("EXPENSE_REASON_REQUIRED", 422);
  const {data, error} = await a.admin.rpc("trip_transition", {p_org: a.org, p_actor: a.userId, p_trip: id, p_version: body.version, p_action: action, p_reason: reason});
  if (error || !data) return spendFailure(error?.message);
  if (data.changed && action === "submit") await askApproval(a, id, Number(data.version), "Tienes un viaje por aprobar");
  else if (data.changed && DECISION_TITLE[action]) {
    const {data: t} = await a.admin.from("trips").select("user_id").eq("organization_id", a.org).eq("id", id).maybeSingle();
    if (t) await notifyInApp(a.admin, [{userId: String(t.user_id), dedupe: "trip:" + id + ":" + data.version, category: "operations", title: DECISION_TITLE[action]!, href: link(a, id)}]);
  }
  return {version: Number(data.version), status: data.status as SpendStatus};
}
export async function deleteTrip(a: DocActor, id: unknown): Promise<{ok: true} | Failure> {
  if (!isUuid(id)) return fail("EXPENSE_NOT_FOUND", 404);
  const {data, error} = await a.admin.rpc("trip_delete_draft", {p_org: a.org, p_actor: a.userId, p_trip: id});
  if (error) return spendFailure(error.message);
  await removeObjects(a, (data ?? []) as string[]);
  return {ok: true};
}

export async function saveItem(a: DocActor, body: Record<string, unknown>): Promise<{id: string} | Failure> {
  const data = itemInput(body), editing = body.itemId !== undefined && body.itemId !== null;
  if ("error" in data) return fail(data.error, 422);
  if (!isUuid(body.tripId) || (editing ? !isUuid(body.itemId) || !Number.isInteger(body.version) : !isUuid(body.clientKey))) return fail("EXPENSE_NOT_FOUND", 404);
  const {data: out, error} = await a.admin.rpc("trip_item_save", {p_org: a.org, p_actor: a.userId, p_trip: body.tripId, p_item: editing ? body.itemId : null, p_version: editing ? body.version : null, p_client_key: editing ? null : body.clientKey, p_data: data});
  return error || !out ? spendFailure(error?.message) : {id: String(out.id)};
}
/** Quita la reservación completa o solo su archivo. */
export async function removeItem(a: DocActor, id: unknown, fileOnly: boolean): Promise<{ok: true} | Failure> {
  if (!isUuid(id)) return fail("EXPENSE_NOT_FOUND", 404);
  const {data, error} = await a.admin.rpc("trip_item_remove", {p_org: a.org, p_actor: a.userId, p_item: id, p_file_only: fileOnly});
  if (error) return spendFailure(error.message);
  await removeObjects(a, [data as string | null]);
  return {ok: true};
}

async function itemFile(a: DocActor, id: unknown) {
  if (!isUuid(id)) return null;
  const {data} = await a.admin.from("trip_items").select("id,trip_id,object_path,filename").eq("organization_id", a.org).eq("id", id).maybeSingle();
  const trip = data ? await readable(a, data.trip_id) : null;
  return data && trip ? {item: data, trip} : null;
}
export async function prepareItemFile(a: DocActor, body: Record<string, unknown>) {
  const f = await itemFile(a, body.itemId);
  if (!f || f.trip.relation !== "OWNER") return fail("EXPENSE_NOT_FOUND", 404);
  if (f.trip.row.status === "REJECTED" || f.trip.row.status === "CANCELLED") return fail("EXPENSE_NOT_EDITABLE", 409);
  if (f.item.object_path) return fail("TRIP_FILE_EXISTS", 409);
  return prepareFile(a, "TRIP_ITEM", String(f.item.id), {filename: body.filename, size: body.size});
}
export async function completeItemFile(a: DocActor, pendingId: unknown): Promise<{ok: true} | Failure> {
  const done = await completeFile(a, "TRIP_ITEM", pendingId);
  return "error" in done ? done : {ok: true};
}
export async function downloadItemFile(a: DocActor, id: unknown): Promise<{url: string} | Failure> {
  const f = await itemFile(a, id);
  if (!f?.item.object_path) return fail("EXPENSE_NOT_FOUND", 404);
  const url = await signedFile(a, String(f.item.object_path), String(f.item.filename));
  if ("error" in url) return url;
  const {error} = await a.admin.from("trip_events").insert({organization_id: a.org, trip_id: f.trip.row.id, user_id: f.trip.row.user_id, actor_id: a.userId, action: "FILE_DOWNLOADED", detail: {item_id: f.item.id}});
  return error ? fail("UNAVAILABLE", 503) : url;
}
