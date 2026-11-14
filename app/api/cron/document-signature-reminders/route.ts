import {workerAuthorized} from "../../../../lib/worker-authorization";
import {runSignatureReminders} from "../../../../lib/employee-documents/signature-reminders-server";
import {todayMx} from "../../../../lib/employee-documents/signatures-server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

/** Recordatorios diarios de firmas y acuses pendientes (Authorization: Bearer $CRON_SECRET). Idempotente. */
export async function GET(req: Request) {
  if (!workerAuthorized(req)) return new Response(null, {status: 401});
  try {
    return Response.json(await runSignatureReminders(todayMx()), {headers: {"Cache-Control": "no-store"}});
  } catch {
    return Response.json({error: "SIGNATURE_REMINDERS_FAILED"}, {status: 500, headers: {"Cache-Control": "no-store"}});
  }
}
