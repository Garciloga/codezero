import { json } from "./server";
import { PUNCH_LOCK_SECONDS, PUNCH_LOCK_WAITS_MS } from "./punch-batch-recovery.mjs";
type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };
/** Bloque 9: ejecuta fn con el turno de marcas de la persona; nunca dos escrituras a la vez. */
export async function withPunchLock(admin: Rpc, org: string, employeeId: string, fn: () => Promise<Response>): Promise<Response> {
  const lease = crypto.randomUUID();
  let locked = false;
  for (const wait of [0, ...PUNCH_LOCK_WAITS_MS]) {
    if (wait) await new Promise(r => setTimeout(r, wait));
    const { data, error } = await admin.rpc("tt_acquire_punch_lock", { p_org: org, p_employee: employeeId, p_lease: lease, p_seconds: PUNCH_LOCK_SECONDS });
    if (error) return json({ error: "PUNCH_LOCK_UNAVAILABLE" }, 503);
    if (data === true) { locked = true; break; }
  }
  if (!locked) return json({ error: "PUNCH_BATCH_BUSY", retryAfterSeconds: 5 }, 409);
  try { return await fn(); }
  finally { await admin.rpc("tt_release_punch_lock", { p_org: org, p_employee: employeeId, p_lease: lease }); }
}
