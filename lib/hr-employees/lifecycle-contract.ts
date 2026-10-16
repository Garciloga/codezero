/**
 * HR-owned cross-domain contract. Consumers implement their own identity and
 * billing policies. No authentication, mail delivery, seat accounting or charges.
 */
import type { Employee, HrEvent, LicenseEvent } from "./domain.ts";

export type HrIdentityAccessIntent = Readonly<{
  contract: "garciloga.hr.identity-access.v1";
  requestId: string;
  organizationId: string;
  employeeId: string;
  identityUserId: string;
  sourceEventId: string;
  employeeVersion: number;
  action: "request_suspension" | "request_access_review";
}>;

export type HrLicenseChangeSignal = Readonly<{
  contract: "garciloga.hr.license-lifecycle.v1";
  signalId: string;
  organizationId: string;
  employeeId: string;
  sourceEventId: string;
  employeeVersion: number;
  action: "release_at_renewal" | "cancel_release";
}>;

export type HrLifecycleDecision = Readonly<{
  status: "current" | "stale";
  identity: HrIdentityAccessIntent | null;
  license: HrLicenseChangeSignal | null;
}>;

export class HrLifecycleContractError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.code = code; }
}
const isUuid = (value: unknown) => typeof value === "string"
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

/**
 * A delayed termination must NEVER disable a subsequently reactivated user.
 * The consumer must reread the current employee and last lifecycle transition.
 * The optional fifth argument is the last lifecycle transition version. Without
 * it, behavior conservatively treats all later edits as stale (fail-closed).
 * Consumers must recheck both before processing. A signal is NOT a completed action.
 */
export function planHrLifecycleChange(
  employee: Readonly<Pick<Employee, "id" | "organizationId" | "status" | "version" | "licenseReleaseOnRenewal">>,
  event: Readonly<Pick<HrEvent, "id" | "organizationId" | "employeeId" | "version" | "action">>,
  licenseEvent: Readonly<Pick<LicenseEvent, "id" | "organizationId" | "employeeId" | "sourceEventId" | "event">>,
  identityUserId: string | null,
  latestLifecycleVersion: number = employee.version,
): HrLifecycleDecision {
  if (!isUuid(employee.id) || !isUuid(employee.organizationId) || !isUuid(event.id)
      || !isUuid(licenseEvent.id)
      || employee.id !== event.employeeId || employee.organizationId !== event.organizationId
      || licenseEvent.organizationId !== employee.organizationId
      || licenseEvent.employeeId !== employee.id || licenseEvent.sourceEventId !== event.id
      || !Number.isSafeInteger(event.version) || event.version < 1
      || !Number.isSafeInteger(employee.version) || employee.version < 1
      || !Number.isSafeInteger(latestLifecycleVersion) || latestLifecycleVersion < 1
      || latestLifecycleVersion > employee.version) {
    throw new HrLifecycleContractError("HR_LIFECYCLE_INVALID_SCOPE");
  }
  if (!["terminated", "reactivated"].includes(event.action))
    throw new HrLifecycleContractError("HR_LIFECYCLE_INVALID_ACTION");
  const termination = event.action === "terminated";
  if (licenseEvent.event !== (termination ? "release_at_renewal" : "cancel_release"))
    throw new HrLifecycleContractError("HR_LIFECYCLE_EVENT_MISMATCH");

  // The latest *lifecycle* transition, not an unrelated job-title edit,
  // determines relevance. Ordinary HR edits must not suppress a valid
  // reactivation signal, while a later termination/reactivation supersedes it.
  if (latestLifecycleVersion !== event.version ||
      employee.version < event.version ||
      employee.status !== (termination ? "inactive" : "active") ||
      employee.licenseReleaseOnRenewal !== termination) {
    return { status: "stale", identity: null, license: null };
  }
  if (identityUserId !== null && !isUuid(identityUserId))
    throw new HrLifecycleContractError("HR_LIFECYCLE_INVALID_IDENTITY");
  const identity: HrIdentityAccessIntent | null = identityUserId === null ? null : {
    contract: "garciloga.hr.identity-access.v1",
    requestId: event.id,
    sourceEventId: event.id,
    organizationId: event.organizationId,
    employeeId: employee.id,
    identityUserId,
    employeeVersion: event.version,
    action: termination ? "request_suspension" : "request_access_review",
  };
  const license: HrLicenseChangeSignal = {
    contract: "garciloga.hr.license-lifecycle.v1",
    signalId: licenseEvent.id,
    sourceEventId: event.id,
    organizationId: employee.organizationId,
    employeeId: employee.id,
    employeeVersion: event.version,
    action: licenseEvent.event,
  };
  return { status: "current", identity, license };
}
