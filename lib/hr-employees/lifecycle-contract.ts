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
 * The consumer must reread the current employee version and reject stale events.
 * The version check is enforced here as a contract invariant and again by the
 * identity owner when processing requests. A signal is NOT a completed action.
 */
export function planHrLifecycleChange(
  employee: Readonly<Pick<Employee, "id" | "organizationId" | "status" | "version" | "licenseReleaseOnRenewal">>,
  event: Readonly<Pick<HrEvent, "id" | "organizationId" | "employeeId" | "version" | "action">>,
  licenseEvent: Readonly<Pick<LicenseEvent, "id" | "organizationId" | "employeeId" | "sourceEventId" | "event">>,
  identityUserId: string | null,
): HrLifecycleDecision {
  if (!isUuid(employee.id) || !isUuid(employee.organizationId) || !isUuid(event.id)
      || !isUuid(licenseEvent.id)
      || employee.id !== event.employeeId || employee.organizationId !== event.organizationId
      || licenseEvent.organizationId !== employee.organizationId
      || licenseEvent.employeeId !== employee.id || licenseEvent.sourceEventId !== event.id
      || !Number.isSafeInteger(event.version) || event.version < 1
      || !Number.isSafeInteger(employee.version) || employee.version < 1) {
    throw new HrLifecycleContractError("HR_LIFECYCLE_INVALID_SCOPE");
  }
  if (!["terminated", "reactivated"].includes(event.action))
    throw new HrLifecycleContractError("HR_LIFECYCLE_INVALID_ACTION");
  const termination = event.action === "terminated";
  if (licenseEvent.event !== (termination ? "release_at_renewal" : "cancel_release"))
    throw new HrLifecycleContractError("HR_LIFECYCLE_EVENT_MISMATCH");

  // A superseded version cannot produce outbound access changes.
  if (employee.version !== event.version ||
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
