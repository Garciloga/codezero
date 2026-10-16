import { NextResponse } from "next/server";
import { companyContext } from "../../../../../lib/company-server";
import { isUuid, workspaceSandboxEnabled } from "../../../../../lib/workspace-sandbox";

export const dynamic = "force-dynamic";
const HEADERS = { "Cache-Control": "private, no-store" };
function reply(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: HEADERS });
}
export async function GET(_: Request, {
  params,
}: { params: Promise<{ organizationId: string }> }) {
  if (!workspaceSandboxEnabled() || process.env.GARCILOGA_HR_EMPLOYEES !== "1")
    return reply({ error: "NOT_FOUND" }, 404);
  const { organizationId } = await params;
  if (!isUuid(organizationId)) return reply({ error: "INVALID_ORGANIZATION" }, 400);
  const session = await companyContext(organizationId);
  if (!session?.manager) return reply({ error: "FORBIDDEN" }, 403);
  const { data, error } = await session.supabase.rpc("hr_employee_summary", {
    p_org: organizationId,
  });
  if (error || !data) return reply({ error: "HR_REPORT_UNAVAILABLE" }, 503);
  return reply({ organizationId, summary: data, billing: "not_calculated" }, 200);
}
