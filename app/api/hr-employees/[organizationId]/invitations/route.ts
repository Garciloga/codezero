import { NextResponse } from "next/server";
import { boundedForm } from "../../../../../lib/bounded-form";
import { companyContext } from "../../../../../lib/company-server";
import { isUuid, trustedWorkspaceMutation, workspaceSandboxEnabled } from "../../../../../lib/workspace-sandbox";

export const dynamic = "force-dynamic";
const HEADERS = { "Cache-Control": "private, no-store" };
function reply(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { headers: HEADERS, status });
}
export async function POST(req: Request, {
  params,
}: { params: Promise<{ organizationId: string }> }) {
  if (!workspaceSandboxEnabled() || process.env.GARCILOGA_HR_EMPLOYEES !== "1")
    return reply({ error: "NOT_FOUND" }, 404);
  if (!trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL))
    return reply({ error: "FORBIDDEN" }, 403);
  const { organizationId } = await params;
  if (!isUuid(organizationId)) return reply({ error: "INVALID_ORGANIZATION" }, 400);
  const session = await companyContext(organizationId);
  if (!session?.manager) return reply({ error: "FORBIDDEN" }, 403);
  let ids: unknown;
  try {
    const form = await boundedForm(req, 100000);
    ids = JSON.parse(String(form.get("employeeIds") ?? ""));
  } catch {
    return reply({ error: "HR_INVALID_INVITATION_BATCH" }, 400);
  }
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 2000 ||
      ids.some(id => !isUuid(id)) || new Set(ids).size !== ids.length)
    return reply({ error: "HR_INVALID_INVITATION_BATCH" }, 400);
  // Ownership of actual invitation transport, membership creation and seat
  // reservation remains with Identity. HR only records durable pending requests.
  const { data, error } = await session.supabase.rpc("hr_request_invitation_intents", {
    p_org: organizationId, p_employees: ids,
  });
  if (error || !Array.isArray(data) || data.length !== ids.length)
    return reply({ error: "HR_INVITATION_REQUEST_REJECTED" }, 422);
  return reply({
    status: "intents_prepared", requests: data.map(item => ({
      employeeId: item.employee_id, requestId: item.request_id,
    })), delivered: false,
  }, 201);
}
