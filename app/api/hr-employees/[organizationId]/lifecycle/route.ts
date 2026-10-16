import { NextResponse } from "next/server";
import { companyContext } from "../../../../../lib/company-server";
import { isUuid, workspaceSandboxEnabled } from "../../../../../lib/workspace-sandbox";
import {
  planHrLifecycleChange, HrLifecycleContractError,
} from "../../../../../lib/hr-employees/lifecycle-contract";
import type { HrStatus, HrEvent, LicenseEvent } from "../../../../../lib/hr-employees/domain";

export const dynamic = "force-dynamic";
const HEADERS = { "Cache-Control": "private, no-store" };
const PAGE_SIZE = 50;
function response(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: HEADERS });
}
export async function GET(req: Request, {
  params,
}: { params: Promise<{ organizationId: string }> }) {
  if (!workspaceSandboxEnabled() || process.env.GARCILOGA_HR_EMPLOYEES !== "1")
    return response({ error: "NOT_FOUND" }, 404);
  const { organizationId } = await params;
  if (!isUuid(organizationId)) return response({ error: "INVALID_ORGANIZATION" }, 400);
  const session = await companyContext(organizationId);
  if (!session?.manager) return response({ error: "FORBIDDEN" }, 403);
  const rawPage = new URL(req.url).searchParams.get("page") ?? "1";
  if (!/^[1-9]\d{0,3}$/.test(rawPage)) return response({ error: "INVALID_PAGE" }, 400);
  const page = Number(rawPage);
  const offset = (page - 1) * PAGE_SIZE;

  const source = await session.supabase.from("hr_license_events")
    .select("id,organization_id,employee_id,source_event_id,action,occurred_at", { count: "exact" })
    .eq("organization_id", organizationId)
    .order("id").range(offset, offset + PAGE_SIZE - 1);
  if (source.error || !source.data) return response({ error: "HR_LIFECYCLE_UNAVAILABLE" }, 503);
  if (!source.data.length)
    return response({ page, total: source.count ?? 0, signals: [] }, 200);

  // Bounded tenant-scoped lookups, no cross-organization joins or service keys.
  const employeeIds = [...new Set(source.data.map(item => item.employee_id))];
  const eventIds = [...new Set(source.data.map(item => item.source_event_id))];
  const [employees, events, transitions] = await Promise.all([
    session.supabase.from("hr_employee_records")
      .select("id,organization_id,status,version,license_release_on_renewal,auth_user_id")
      .eq("organization_id", organizationId).in("id", employeeIds),
    session.supabase.from("hr_employee_events")
      .select("id,organization_id,employee_id,version,action")
      .eq("organization_id", organizationId).in("id", eventIds),
    session.supabase.rpc("hr_latest_lifecycle_versions", {
      p_org: organizationId, p_employees: employeeIds,
    }),
  ]);
  if (employees.error || events.error || transitions.error ||
      !employees.data || !events.data || !transitions.data ||
      employees.data.length !== employeeIds.length || events.data.length !== eventIds.length ||
      transitions.data.length !== employeeIds.length)
    return response({ error: "HR_LIFECYCLE_INCOMPLETE" }, 503);
  const byEmployee = new Map(employees.data.map(item => [item.id, item]));
  const byEvent = new Map(events.data.map(item => [item.id, item]));
  const byTransition = new Map(transitions.data.map(item => [item.employee_id, item.latest_version]));
  if (byTransition.size !== employeeIds.length)
    return response({ error: "HR_LIFECYCLE_INCOMPLETE" }, 503);
  try {
    const signals = source.data.map(item => {
      const employee = byEmployee.get(item.employee_id);
      const event = byEvent.get(item.source_event_id);
      const latestTransition = byTransition.get(item.employee_id);
      if (!employee || !event || typeof latestTransition !== "number")
        throw new HrLifecycleContractError("HR_LIFECYCLE_INCOMPLETE");
      const planned = planHrLifecycleChange(
        {
          id: employee.id, organizationId: employee.organization_id,
          status: employee.status as HrStatus, version: employee.version,
          licenseReleaseOnRenewal: employee.license_release_on_renewal,
        },
        {
          id: event.id, organizationId: event.organization_id,
          employeeId: event.employee_id, version: event.version,
          action: event.action as HrEvent["action"],
        },
        {
          id: item.id, organizationId: item.organization_id,
          employeeId: item.employee_id, sourceEventId: item.source_event_id,
          event: item.action as LicenseEvent["event"],
        },
        employee.auth_user_id,
        latestTransition,
      );
      // User-facing report only: intentionally omit identity user IDs, email,
      // personal profile attributes, credentials or delivery claims.
      return {
        signalId: item.id, employeeId: item.employee_id, sourceEventId: item.source_event_id,
        occurredAt: item.occurred_at, status: planned.status,
        identityIntent: planned.identity?.action ?? null,
        licenseSignal: planned.license?.action ?? null,
      };
    });
    return response({ page, total: source.count ?? 0, signals,
      deliveredToIdentity: false, consumedByBilling: false }, 200);
  } catch {
    return response({ error: "HR_LIFECYCLE_CONTRACT_INVALID" }, 503);
  }
}
