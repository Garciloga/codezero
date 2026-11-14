import "server-only";
/**
 * Envío de recordatorios de firmas por la bandeja de la app (RPC `notify_in_app`, idempotente por clave).
 * Nunca lanza: un aviso que falla no debe impedir pedir ni firmar, y el proceso diario reintenta al día siguiente.
 */
import {createAdminSupabase} from "../admin";
import {
  INBOX_CATEGORY, remindersFor, type Reminder, type ReminderRequest,
} from "./signature-reminders.ts";

type Admin = ReturnType<typeof createAdminSupabase>;

/** Entrega los avisos; devuelve cuántos se pidieron enviar y cuántos fallaron. */
export async function sendReminders(admin: Admin, req: ReminderRequest, reminders: Reminder[]): Promise<{sent: number; failed: number}> {
  let sent = 0, failed = 0;
  for (const r of reminders) {
    const user = r.recipient === "SIGNER" ? req.signerId : req.requesterId;
    try {
      const {error} = await admin.rpc("notify_in_app", {p_user: user, p_dedupe: r.dedupeKey, p_category: INBOX_CATEGORY, p_title: r.title, p_href: r.href});
      if (error) failed++; else sent++;
    } catch { failed++; }
  }
  return {sent, failed};
}

const COLUMNS = "id,organization_id,signer_user_id,requested_by,kind,title,status,requested_at,due_on";

/** Recorre solicitudes pendientes con membresía activa y manda lo que corresponda hoy. */
export async function runSignatureReminders(today: string): Promise<{scanned: number; sent: number; failed: number; skippedInactive: number}> {
  const admin = createAdminSupabase();
  const out = {scanned: 0, sent: 0, failed: 0, skippedInactive: 0};
  const PAGE = 500;
  for (let from = 0; from < 20_000; from += PAGE) {
    const {data, error} = await admin.from("emp_doc_signature_requests").select(COLUMNS).eq("status", "PENDING")
      .order("requested_at", {ascending: true}).range(from, from + PAGE - 1);
    if (error) throw new Error("SIGNATURE_REMINDERS_READ_FAILED");
    const rows = data ?? [];
    if (!rows.length) break;
    // Solo personas con membresía activa en esa empresa (quien ya salió no recibe avisos).
    const orgs = [...new Set(rows.map(r => String(r.organization_id)))];
    const active = new Set<string>();
    for (const org of orgs) {
      const {data: members} = await admin.from("organization_memberships").select("user_id").eq("organization_id", org).eq("active", true);
      for (const m of members ?? []) active.add(`${org}:${m.user_id}`);
    }
    for (const row of rows) {
      out.scanned++;
      const req: ReminderRequest = {
        id: String(row.id), organizationId: String(row.organization_id), signerId: String(row.signer_user_id), requesterId: String(row.requested_by),
        kind: row.kind as ReminderRequest["kind"], title: String(row.title), status: "PENDING",
        requestedDay: new Date(String(row.requested_at)).toLocaleDateString("en-CA", {timeZone: "America/Mexico_City"}), dueOn: (row.due_on as string | null) ?? null,
      };
      if (!active.has(`${req.organizationId}:${req.signerId}`)) {out.skippedInactive++; continue;}
      let list = remindersFor(req, today);
      if (!active.has(`${req.organizationId}:${req.requesterId}`)) list = list.filter(r => r.recipient === "SIGNER");
      const res = await sendReminders(admin, req, list);
      out.sent += res.sent; out.failed += res.failed;
    }
    if (rows.length < PAGE) break;
  }
  return out;
}
