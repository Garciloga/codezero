import { NextResponse } from "next/server";
import { boundedForm } from "../../../../../../lib/bounded-form";
import { companyContext } from "../../../../../../lib/company-server";
import { isUuid, trustedWorkspaceMutation, workspaceSandboxEnabled } from "../../../../../../lib/workspace-sandbox";

export const dynamic = "force-dynamic";
const HEADERS = { "Cache-Control": "private, no-store" };
const terminationReasons = [
  "voluntary_resignation", "dismissal_with_cause", "dismissal_without_cause",
  "mutual_agreement", "contract_expired", "retirement", "death", "other",
];
function response(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: HEADERS });
}
type Ctx = { params: Promise<{ organizationId: string; employeeId: string }> };
function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
function allowed() {
  return workspaceSandboxEnabled() && process.env.GARCILOGA_HR_EMPLOYEES === "1";
}
export async function GET(req: Request, { params }: Ctx) {
  if (!allowed()) return response({ error: "NOT_FOUND" }, 404);
  const { organizationId, employeeId } = await params;
  if (!isUuid(organizationId) || !isUuid(employeeId))
    return response({ error: "INVALID_IDENTIFIER" }, 400);
  const session = await companyContext(organizationId);
  if (!session?.manager) return response({ error: "FORBIDDEN" }, 403);
  const eventPageRaw = new URL(req.url).searchParams.get("eventPage") ?? "1";
  if (!/^[1-9]\d{0,3}$/.test(eventPageRaw))
    return response({ error: "INVALID_EVENT_PAGE" }, 400);
  const eventPage = Number(eventPageRaw);
  const eventOffset = (eventPage - 1) * 100;
  const [employee, events] = await Promise.all([
    session.supabase.from("hr_employee_records")
      .select("id,employee_code,full_name,email,job_title,department,team,start_date,status,invitation_status,termination_date,termination_reason,license_release_on_renewal,version")
      .eq("organization_id", organizationId).eq("id", employeeId).maybeSingle(),
    session.supabase.from("hr_employee_events").select("id,action,occurred_at,version,data", { count: "exact" })
      .eq("organization_id", organizationId).eq("employee_id", employeeId)
      .order("occurred_at", { ascending: false }).order("id", { ascending: false })
      .range(eventOffset, eventOffset + 99),
  ]);
  if (employee.error || events.error) return response({ error: "HR_DATA_UNAVAILABLE" }, 503);
  if (!employee.data) return response({ error: "HR_NOT_FOUND" }, 404);
  return response({ employee: employee.data, history: events.data ?? [],
    historyTotal: events.count ?? 0, eventPage,
    nextEventPage: eventOffset + (events.data?.length ?? 0) < (events.count ?? 0) ? eventPage + 1 : null }, 200);
}
export async function POST(req: Request, { params }: Ctx) {
  if (!allowed()) return response({ error: "NOT_FOUND" }, 404);
  if (!trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL))
    return response({ error: "FORBIDDEN" }, 403);
  const { organizationId, employeeId } = await params;
  if (!isUuid(organizationId) || !isUuid(employeeId))
    return response({ error: "INVALID_IDENTIFIER" }, 400);
  const session = await companyContext(organizationId);
  if (!session?.manager) return response({ error: "FORBIDDEN" }, 403);
  let form: FormData;
  try { form = await boundedForm(req, 12000); }
  catch { return response({ error: "INVALID_FORM" }, 400); }
  const action = String(form.get("action") ?? "");
  const rawVersion = String(form.get("version") ?? "");
  if (!/^[1-9]\d{0,8}$/.test(rawVersion)) return response({ error: "HR_INVALID_VERSION" }, 400);
  const version = Number(rawVersion);
  if (action === "edit") {
    const fields = ["code", "email", "fullName", "jobTitle", "department", "team", "startDate"] as const;
    const changes: Record<string, string> = {};
    for (const field of fields) {
      if (form.has(field)) changes[field] = String(form.get(field) ?? "");
    }
    if (!Object.keys(changes).length) return response({ error: "HR_INVALID_CHANGES" }, 400);
    const { data, error } = await session.supabase.rpc("hr_update_employee", {
      p_org: organizationId, p_employee: employeeId, p_version: version, p_changes: changes,
    });
    if (error) return response({ error: error.code === "23505" ? "HR_DUPLICATE_EMPLOYEE"
      : "HR_UPDATE_REJECTED" }, error.code === "23505" ? 409 : 422);
    return response({ employeeId, version: data, action: "updated" }, 200);
  }
  if (action === "terminate") {
    const reason = String(form.get("reason") ?? "");
    const effective = String(form.get("effectiveDate") ?? "");
    if (!terminationReasons.includes(reason) || !validDate(effective))
      return response({ error: "HR_INVALID_TERMINATION" }, 400);
    const { data, error } = await session.supabase.rpc("hr_terminate_employee", {
      p_org: organizationId, p_employee: employeeId, p_version: version,
      p_reason: reason, p_date: effective,
    });
    if (error) return response({ error: "HR_TERMINATION_REJECTED" }, 422);
    return response({ employeeId, version: data, action: "terminated",
      licenseRelease: "at_renewal" }, 200);
  }
  if (action === "reactivate") {
    const { data, error } = await session.supabase.rpc("hr_reactivate_employee", {
      p_org: organizationId, p_employee: employeeId, p_version: version,
    });
    if (error) return response({ error: "HR_REACTIVATION_REJECTED" }, 422);
    return response({ employeeId, version: data, action: "reactivated",
      licenseRelease: "canceled" }, 200);
  }
  return response({ error: "HR_UNKNOWN_ACTION" }, 400);
}
