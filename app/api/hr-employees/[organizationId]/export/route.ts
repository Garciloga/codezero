import { companyContext } from "../../../../../lib/company-server";
import { isUuid, workspaceSandboxEnabled } from "../../../../../lib/workspace-sandbox";
import {
  HR_EXPORT_LIMIT, hrMovementsCsv, hrRosterCsv, readHrExportRows,
  type HrExportEmployee, type HrExportMovement,
} from "../../../../../lib/hr-employees/reporting";

export const dynamic = "force-dynamic";
const commonHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
function failure(status: number, code: string): Response {
  return Response.json({ error: code }, { status, headers: commonHeaders });
}
export async function GET(req: Request, {
  params,
}: { params: Promise<{ organizationId: string }> }): Promise<Response> {
  if (!workspaceSandboxEnabled() || process.env.GARCILOGA_HR_EMPLOYEES !== "1")
    return failure(404, "NOT_FOUND");
  const { organizationId } = await params;
  if (!isUuid(organizationId)) return failure(400, "INVALID_ORGANIZATION");
  const session = await companyContext(organizationId);
  if (!session?.manager) return failure(403, "FORBIDDEN");
  const kind = new URL(req.url).searchParams.get("kind");
  if (kind !== "roster" && kind !== "movements")
    return failure(400, "HR_EXPORT_INVALID_KIND");
  try {
    let csv: string;
    if (kind === "roster") {
      const items = await readHrExportRows<HrExportEmployee>(async (from, to) =>
        await session.supabase.from("hr_employee_records")
          .select("id,employee_code,full_name,email,job_title,department,team,start_date,status,invitation_status,termination_date,termination_reason,license_release_on_renewal", { count: "exact" })
          .eq("organization_id", organizationId)
          .order("id").range(from, to),
        500, HR_EXPORT_LIMIT, row => row.id,
      );
      csv = hrRosterCsv(items);
    } else {
      const items = await readHrExportRows<HrExportMovement>(async (from, to) =>
        await session.supabase.from("hr_employee_events")
          .select("id,employee_id,actor_id,action,occurred_at,version", { count: "exact" })
          .eq("organization_id", organizationId)
          .order("id").range(from, to),
        500, HR_EXPORT_LIMIT, row => row.id,
      );
      csv = hrMovementsCsv(items);
    }
    const filename = kind === "roster" ? "garciloga-hr-plantilla.csv" : "garciloga-hr-movimientos.csv";
    return new Response(csv, {
      status: 200,
      headers: {
        ...commonHeaders,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="' + filename + '"',
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "HR_EXPORT_TOO_LARGE")
      return failure(413, "HR_EXPORT_TOO_LARGE");
    return failure(503, "HR_EXPORT_UNAVAILABLE");
  }
}
