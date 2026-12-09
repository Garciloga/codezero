import { workerAuthorized } from "../../../../lib/worker-authorization";
import { performanceReviewsEnabled } from "../../../../lib/perf/feature";
import { runPerformanceDaily } from "../../../../lib/perf/reminders-server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

/** Recordatorios y alertas diarias de Desempeño (Authorization: Bearer $CRON_SECRET). Idempotente. */
export async function GET(req: Request) {
  if (!workerAuthorized(req)) return new Response(null, { status: 401 });
  if (!performanceReviewsEnabled()) return Response.json({ skipped: "disabled" }, { headers: { "Cache-Control": "no-store" } });
  try {
    return Response.json(await runPerformanceDaily(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "PERFORMANCE_DAILY_FAILED" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
