import "server-only";
import type { TtActor } from "./server";
import { isUuid } from "./server";

/**
 * Authorization for employee-specific attendance data and kiosk actions.
 * Service-role queries MUST be scoped to the authenticated actor's organization.
 * Managers/supervisors may act only for active direct reports; HR/admins can
 * access employees in their own organization. Fail closed on lookup errors.
 */
export async function canAccessEmployeeAttendance(
  actor: TtActor,
  targetEmployeeId: unknown
): Promise<boolean> {
  if (!isUuid(targetEmployeeId)) return false;
  if (targetEmployeeId === actor.employeeId) return true;
  if (!actor.isManager) return false;

  const { data: employee, error: employeeError } = await actor.admin
    .from("tt_employees")
    .select("id,user_id,active")
    .eq("organization_id", actor.org)
    .eq("id", targetEmployeeId)
    .maybeSingle();
  if (employeeError || !employee) return false;
  // HR may consult former employees\' historical records, but never across tenants.
  if (actor.isAdmin) return true;
  if (!employee.active || !employee.user_id) return false;

  const { data: membership, error: membershipError } = await actor.admin
    .from("organization_memberships")
    .select("user_id")
    .eq("organization_id", actor.org)
    .eq("user_id", employee.user_id)
    .eq("reports_to", actor.userId)
    .eq("active", true)
    .maybeSingle();
  return !membershipError && !!membership;
}
