import { NextResponse } from "next/server";
import { boundedForm } from "../../../../../lib/bounded-form";
import { companyContext } from "../../../../../lib/company-server";
import { isUuid, trustedWorkspaceMutation, workspaceSandboxEnabled } from "../../../../../lib/workspace-sandbox";
import { HrError, validateEmployee } from "../../../../../lib/hr-employees/domain";

export const dynamic = "force-dynamic";
const HEADERS = { "Cache-Control": "private, no-store" };
function response(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: HEADERS });
}
function enabled(): boolean {
  return workspaceSandboxEnabled() && process.env.GARCILOGA_HR_EMPLOYEES === "1";
}
export async function GET(req: Request, {
  params,
}: { params: Promise<{ organizationId: string }> }) {
  if (!enabled()) return response({ error: "NOT_FOUND" }, 404);
  const { organizationId } = await params;
  if (!isUuid(organizationId)) return response({ error: "INVALID_ORGANIZATION" }, 400);
  const session = await companyContext(organizationId);
  if (!session?.manager) return response({ error: "FORBIDDEN" }, 403);
  const url = new URL(req.url);
  const requested = url.searchParams.get("page") ?? "1";
  if (!/^[1-9]\d{0,3}$/.test(requested)) return response({ error: "INVALID_PAGE" }, 400);
  const page = Number(requested), offset = (page - 1) * 25;
  let q = session.supabase.from("hr_employee_records")
    .select("id,employee_code,full_name,email,job_title,department,team,start_date,status,invitation_status,termination_date,termination_reason,license_release_on_renewal,version", { count: "exact" })
    .eq("organization_id", organizationId);
  const status = url.searchParams.get("status");
  if (status && !["pending", "active", "inactive"].includes(status))
    return response({ error: "INVALID_STATUS" }, 400);
  if (status) q = q.eq("status", status);
  const { data, count, error } = await q.order("employee_code").order("id").range(offset, offset + 24);
  if (error) return response({ error: "HR_DATA_UNAVAILABLE" }, 503);
  return response({ page, total: count ?? 0, employees: data ?? [] }, 200);
}
export async function POST(req: Request, {
  params,
}: { params: Promise<{ organizationId: string }> }) {
  if (!enabled()) return response({ error: "NOT_FOUND" }, 404);
  if (!trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL))
    return response({ error: "FORBIDDEN" }, 403);
  const { organizationId } = await params;
  if (!isUuid(organizationId)) return response({ error: "INVALID_ORGANIZATION" }, 400);
  const session = await companyContext(organizationId);
  if (!session?.manager) return response({ error: "FORBIDDEN" }, 403);
  let parsed: ReturnType<typeof validateEmployee>;
  try {
    const form = await boundedForm(req, 12000);
    parsed = validateEmployee({
      code: String(form.get("code") ?? ""),
      fullName: String(form.get("fullName") ?? ""),
      email: String(form.get("email") ?? ""),
      jobTitle: String(form.get("jobTitle") ?? ""),
      department: String(form.get("department") ?? ""),
      team: String(form.get("team") ?? ""),
      startDate: String(form.get("startDate") ?? ""),
    });
  } catch (error) {
    return response({ error: error instanceof HrError ? error.code : "HR_INVALID_EMPLOYEE" }, 422);
  }
  const { data, error } = await session.supabase.rpc("hr_create_employee", {
    p_org: organizationId, p_code: parsed.code, p_name: parsed.fullName,
    p_email: parsed.email, p_job: parsed.jobTitle, p_department: parsed.department,
    p_team: parsed.team, p_start: parsed.startDate,
  });
  if (error) return response({ error: error.code === "23505" ?
    "HR_DUPLICATE_EMPLOYEE" : "HR_CREATE_FAILED" }, error.code === "23505" ? 409 : 503);
  return response({ id: data, status: "pending", invitation: "prepared" }, 201);
}
