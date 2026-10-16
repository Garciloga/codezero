import { randomUUID } from "node:crypto";

export type HrPermission = "hr:read" | "hr:write" | "hr:import" | "hr:terminate" | "hr:invite";
export type HrActor = { userId: string; organizationId: string; active: boolean; permissions: readonly HrPermission[] };
export type HrStatus = "pending" | "active" | "inactive";
export type InvitationStatus = "prepared" | "requested" | "accepted";
export type TerminationReason =
  | "voluntary_resignation" | "dismissal_with_cause" | "dismissal_without_cause"
  | "mutual_agreement" | "contract_expired" | "retirement" | "death" | "other";

export type EmployeeInput = {
  code: string; fullName: string; email: string; jobTitle: string;
  department?: string | null; team?: string | null; startDate: string;
};
export type Employee = EmployeeInput & {
  id: string; organizationId: string; status: HrStatus; invitationStatus: InvitationStatus;
  version: number; createdAt: string; updatedAt: string; terminationDate: string | null;
  terminationReason: TerminationReason | null; licenseReleaseOnRenewal: boolean;
};
export type HrEvent = {
  id: string; organizationId: string; employeeId: string; actorId: string;
  action: "created" | "updated" | "activated" | "terminated" | "reactivated" | "invitation_requested";
  occurredAt: string; version: number; data: Record<string, unknown>;
};
/**
 * Supplied only by Identity's trusted server adapter; HR operators may request
 * invitations but cannot assert acceptance or identity ownership.
 */
export type IdentityAcceptanceReceipt = Readonly<{
  organizationId: string;
  employeeId: string;
  identityUserId: string;
  requestId: string;
  // Must be bound to requestId by the trusted Identity server adapter.
  identityInvitationId: string;
  expectedVersion: number;
  verifiedEmail: string;
  verifierToken: string;
}>;
export type VerifyIdentityAcceptance = (receipt: IdentityAcceptanceReceipt) => boolean;
export type LicenseEvent = {
  id: string; organizationId: string; employeeId: string; event: "release_at_renewal" | "cancel_release";
  occurredAt: string; sourceEventId: string;
};
export class HrError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.code = code; }
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const reasons: readonly TerminationReason[] = [
  "voluntary_resignation", "dismissal_with_cause", "dismissal_without_cause",
  "mutual_agreement", "contract_expired", "retirement", "death", "other",
];
export function requireHrAccess(actor: HrActor, organizationId: string, permission: HrPermission): void {
  if (!uuid.test(organizationId) || !uuid.test(actor.userId) || !actor.active ||
      actor.organizationId !== organizationId || !actor.permissions.includes(permission)) {
    throw new HrError("HR_FORBIDDEN");
  }
}
function required(value: string, max: number, code: string): string {
  if (typeof value !== "string") throw new HrError(code);
  const trimmed = value.trim().normalize("NFC");
  if (!trimmed || trimmed.length > max || /[\u0000-\u001f\u007f]/.test(trimmed)) throw new HrError(code);
  return trimmed;
}
function date(value: string): string {
  if (typeof value !== "string" || !isoDate.test(value)) throw new HrError("HR_INVALID_DATE");
  const d = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw new HrError("HR_INVALID_DATE");
  return value;
}
function optional(value: string | null | undefined, max: number): string | null {
  if (value == null || value === "") return null;
  return required(value, max, "HR_INVALID_FIELD");
}
export function validateEmployee(input: EmployeeInput): EmployeeInput {
  if (!input || typeof input !== "object") throw new HrError("HR_INVALID_EMPLOYEE");
  const code = required(input.code, 40, "HR_INVALID_CODE");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(code)) throw new HrError("HR_INVALID_CODE");
  const email = required(input.email, 254, "HR_INVALID_EMAIL").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HrError("HR_INVALID_EMAIL");
  return {
    code, email, fullName: required(input.fullName, 160, "HR_INVALID_NAME"),
    jobTitle: required(input.jobTitle, 120, "HR_INVALID_JOB"),
    department: optional(input.department, 120),
    team: optional(input.team, 120), startDate: date(input.startDate),
  };
}
export type CsvIssue = { row: number; code: string; detail?: string };
export type CsvPreview = { valid: EmployeeInput[]; errors: CsvIssue[]; total: number };
const COLUMNS = ["code", "full_name", "email", "job_title", "department", "team", "start_date"] as const;
export const HR_CSV_TEMPLATE = COLUMNS.join(",") + "\r\n";
export const HR_MAX_IMPORT_ROWS = 2000;
export const HR_MAX_IMPORT_BYTES = 2 * 1024 * 1024;

function parseCsv(text: string): string[][] {
  if (typeof text !== "string" || Buffer.byteLength(text, "utf8") > HR_MAX_IMPORT_BYTES ||
      text.includes("\u0000")) throw new HrError("HR_CSV_TOO_LARGE_OR_INVALID");
  const rows: string[][] = [];
  let cells: string[] = [], field = "", quotes = false, end = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quotes) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') { quotes = false; end = true; }
      else field += ch;
    } else if (ch === '"' && !field && !end) { quotes = true; }
    else if (ch === ",") { cells.push(field); field = ""; end = false; }
    else if (ch === "\n" || ch === "\r") {
      cells.push(field); rows.push(cells); cells = []; field = ""; end = false;
      if (ch === "\r" && src[i + 1] === "\n") i++;
      if (rows.length > HR_MAX_IMPORT_ROWS + 1) throw new HrError("HR_CSV_TOO_MANY_ROWS");
    } else if (end || ch === '"') throw new HrError("HR_CSV_MALFORMED");
    else field += ch;
  }
  if (quotes) throw new HrError("HR_CSV_MALFORMED");
  if (field !== "" || end || cells.length) { cells.push(field); rows.push(cells); }
  if (rows.length > HR_MAX_IMPORT_ROWS + 1) throw new HrError("HR_CSV_TOO_MANY_ROWS");
  return rows;
}
export function previewEmployeeCsv(content: string, existing: readonly Pick<Employee, "code" | "email">[] = []): CsvPreview {
  const rows = parseCsv(content);
  if (rows.length === 0 || rows[0].length !== COLUMNS.length ||
      rows[0].some((cell, i) => cell.trim().toLowerCase() !== COLUMNS[i]))
    throw new HrError("HR_CSV_INVALID_HEADER");
  const valid: EmployeeInput[] = [], errors: CsvIssue[] = [];
  const codes = new Set(existing.map(e => e.code.toLowerCase()));
  const emails = new Set(existing.map(e => e.email.toLowerCase()));
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]; const line = i + 1;
    if (row.every(s => !s.trim())) continue;
    if (row.length !== COLUMNS.length) { errors.push({ row: line, code: "HR_CSV_COLUMN_COUNT" }); continue; }
    try {
      const item = validateEmployee({
        code: row[0], fullName: row[1], email: row[2],
        jobTitle: row[3], department: row[4], team: row[5], startDate: row[6],
      });
      const keyCode = item.code.toLowerCase(), keyEmail = item.email.toLowerCase();
      if (codes.has(keyCode) || emails.has(keyEmail)) {
        errors.push({ row: line, code: "HR_DUPLICATE_EMPLOYEE" }); continue;
      }
      codes.add(keyCode); emails.add(keyEmail); valid.push(item);
    } catch (e) {
      errors.push({ row: line, code: e instanceof HrError ? e.code : "HR_INVALID_EMPLOYEE" });
    }
  }
  return { valid, errors, total: rows.length - 1 };
}

export class HrEmployeeLedger {
  private readonly records = new Map<string, Employee>();
  private readonly history: HrEvent[] = [];
  private readonly licenses: LicenseEvent[] = [];
  private readonly now: () => string;
  private readonly makeId: () => string;
  private readonly verifyIdentityAcceptance: VerifyIdentityAcceptance;
  constructor(
    now: () => string = () => new Date().toISOString(),
    makeId: () => string = randomUUID,
    verifyIdentityAcceptance: VerifyIdentityAcceptance = () => false,
  ) {
    this.now = now; this.makeId = makeId;
    this.verifyIdentityAcceptance = verifyIdentityAcceptance;
  }
  private access(actor: HrActor, organizationId: string, permission: HrPermission): void {
    requireHrAccess(actor, organizationId, permission);
  }
  private owned(actor: HrActor, organizationId: string, employeeId: string, permission: HrPermission): Employee {
    this.access(actor, organizationId, permission);
    const row = this.records.get(employeeId);
    if (!row || row.organizationId !== organizationId) throw new HrError("HR_NOT_FOUND");
    return row;
  }
  /**
   * An in-memory test ledger still needs rollback guarantees. A failed audit
   * insert or generated identifier must not commit employee state or a batch.
   * Actual production writes use one PostgreSQL transaction per HR RPC.
   */
  private atomic<T>(work: () => T): T {
    const snapshot = new Map([...this.records].map(([key, value]) =>
      [key, structuredClone(value)] as const));
    const auditLength = this.history.length;
    const licenseLength = this.licenses.length;
    try { return work(); }
    catch (error) {
      this.records.clear();
      for (const [key, value] of snapshot) this.records.set(key, value);
      this.history.length = auditLength;
      this.licenses.length = licenseLength;
      throw error;
    }
  }
  private uniqueGeneratedId(): string {
    const candidate = this.makeId();
    if (!uuid.test(candidate) || this.records.has(candidate) ||
        this.history.some(event => event.id === candidate || event.data.requestId === candidate) ||
        this.licenses.some(event => event.id === candidate))
      throw new HrError("HR_ID_COLLISION");
    return candidate;
  }
  private record(actor: HrActor, employee: Employee, action: HrEvent["action"], data: Record<string, unknown>): HrEvent {
    const event: HrEvent = { id: this.uniqueGeneratedId(), organizationId: employee.organizationId, employeeId: employee.id,
      actorId: actor.userId, action, occurredAt: this.now(), version: employee.version, data };
    this.history.push(event);
    return event;
  }
  private ensureUnique(org: string, input: EmployeeInput, excluding?: string): void {
    for (const employee of this.records.values()) {
      if (employee.organizationId !== org || employee.id === excluding) continue;
      if (employee.code.toLowerCase() === input.code.toLowerCase() || employee.email.toLowerCase() === input.email.toLowerCase())
        throw new HrError("HR_DUPLICATE_EMPLOYEE");
    }
  }
  list(actor: HrActor, organizationId: string): Employee[] {
    this.access(actor, organizationId, "hr:read");
    return [...this.records.values()].filter(e => e.organizationId === organizationId)
      .map(e => structuredClone(e)).sort((a, b) => a.code.localeCompare(b.code));
  }
  get(actor: HrActor, organizationId: string, employeeId: string): Employee {
    return structuredClone(this.owned(actor, organizationId, employeeId, "hr:read"));
  }
  create(actor: HrActor, organizationId: string, payload: EmployeeInput): Employee {
    this.access(actor, organizationId, "hr:write");
    const input = validateEmployee(payload);
    this.ensureUnique(organizationId, input);
    const stamp = this.now(), id = this.uniqueGeneratedId();
    const employee: Employee = { ...input, id, organizationId, status: "pending", invitationStatus: "prepared",
      version: 1, createdAt: stamp, updatedAt: stamp, terminationDate: null,
      terminationReason: null, licenseReleaseOnRenewal: false };
    // Build the audit entry BEFORE inserting the employee, avoiding partial
    // records if the ID generator fails while creating an audit identifier.
    const eventId = this.uniqueGeneratedId();
    if (eventId === id) throw new HrError("HR_ID_COLLISION");
    const event: HrEvent = {
      id: eventId, organizationId, employeeId: id, actorId: actor.userId,
      action: "created", occurredAt: stamp, version: 1, data: { source: "individual" },
    };
    this.records.set(id, employee);
    this.history.push(event);
    return structuredClone(employee);
  }
  importCsv(actor: HrActor, organizationId: string, csv: string): { created: Employee[]; preview: CsvPreview } {
    this.access(actor, organizationId, "hr:import");
    this.access(actor, organizationId, "hr:write");
    const preview = previewEmployeeCsv(csv, this.list(actor, organizationId));
    if (preview.errors.length) throw new HrError("HR_IMPORT_REQUIRES_CORRECTION");
    if (!preview.valid.length) throw new HrError("HR_IMPORT_EMPTY");
    // An injected ID failure or mid-batch collision must never commit half a batch.
    // The ledger is synchronous; roll back records and append-only test events together.
    const created: Employee[] = [];
    const checkpoint = this.history.length;
    try {
      for (const item of preview.valid) created.push(this.create(actor, organizationId, item));
    } catch (error) {
      for (const row of created) this.records.delete(row.id);
      this.history.length = checkpoint;
      throw error;
    }
    return { created, preview };
  }
  patch(actor: HrActor, organizationId: string, employeeId: string,
        expectedVersion: number, changes: Partial<EmployeeInput>): Employee {
    const row = this.owned(actor, organizationId, employeeId, "hr:write");
    if (row.version !== expectedVersion) throw new HrError("HR_VERSION_CONFLICT");
    if (row.status === "inactive") throw new HrError("HR_INACTIVE_EMPLOYEE");
    const allow = ["code", "email", "fullName", "jobTitle", "department", "team", "startDate"];
    if (!changes || Object.keys(changes).some(key => !allow.includes(key))) throw new HrError("HR_INVALID_FIELD");
    const next = validateEmployee({ ...row, ...changes });
    // Identity owns delivery and verified email. Altering an address after an
    // invitation is requested invalidates the in-flight proof and can strand
    // the employee. Require Identity coordination instead of silent HR edits.
    if (next.email !== row.email && row.invitationStatus !== "prepared")
      throw new HrError("HR_IDENTITY_EMAIL_LOCKED");
    this.ensureUnique(organizationId, next, employeeId);
    const changed = allow.filter(key => row[key as keyof EmployeeInput] !== next[key as keyof EmployeeInput]);
    if (!changed.length) return structuredClone(row);
    return this.atomic(() => {
      Object.assign(row, next, { version: row.version + 1, updatedAt: this.now() });
      // Deliberately record changed field names, not sensitive old/new PII values.
      this.record(actor, row, "updated", { fields: changed });
      return structuredClone(row);
    });
  }
  activate(actor: HrActor, organizationId: string, employeeId: string, version: number): Employee {
    const row = this.owned(actor, organizationId, employeeId, "hr:write");
    if (row.version !== version) throw new HrError("HR_VERSION_CONFLICT");
    if (row.status !== "pending" || row.invitationStatus !== "accepted") throw new HrError("HR_NOT_READY_FOR_ACTIVATION");
    return this.atomic(() => {
      row.status = "active"; row.version++; row.updatedAt = this.now();
      this.record(actor, row, "activated", {});
      return structuredClone(row);
    });
  }
  // Fail closed: only a trusted Identity adapter can validate its opaque proof.
  // Verifier must be bound server-side; defaults to rejecting every receipt.
  // It must verify the explicit (org, employee, requestId, identityInvitationId)
  // handoff correspondence as well as actual Auth confirmation.
  markInvitationAccepted(
    actor: HrActor, organizationId: string, employeeId: string,
    receipt?: IdentityAcceptanceReceipt,
  ): Employee {
    const row = this.owned(actor, organizationId, employeeId, "hr:invite");
    if (row.status !== "pending" || row.invitationStatus !== "requested") throw new HrError("HR_INVITATION_STATE");
    const requested = [...this.history].reverse().find(event =>
      event.organizationId === organizationId && event.employeeId === employeeId &&
      event.action === "invitation_requested");
    if (!receipt || !requested || !uuid.test(receipt.identityUserId) ||
        !uuid.test(receipt.requestId) || !uuid.test(receipt.identityInvitationId) ||
        !uuid.test(receipt.organizationId) ||
        !uuid.test(receipt.employeeId) ||
        receipt.organizationId !== organizationId || receipt.employeeId !== employeeId ||
        receipt.requestId !== requested.data.requestId || receipt.expectedVersion !== row.version ||
        receipt.verifiedEmail !== row.email || typeof receipt.verifierToken !== "string" ||
        !receipt.verifierToken || !this.verifyIdentityAcceptance(receipt)) {
      throw new HrError("HR_IDENTITY_PROOF_REQUIRED");
    }
    return this.atomic(() => {
      row.invitationStatus = "accepted"; row.version++; row.updatedAt = this.now();
      this.record(actor, row, "updated", { fields: ["invitationStatus"] });
      return structuredClone(row);
    });
  }
  requestInvitations(actor: HrActor, organizationId: string, ids: readonly string[]): { employeeId: string; email: string; requestId: string }[] {
    this.access(actor, organizationId, "hr:invite");
    if (!Array.isArray(ids) || !ids.length || ids.length > HR_MAX_IMPORT_ROWS || new Set(ids).size !== ids.length)
      throw new HrError("HR_INVITATION_BATCH_INVALID");
    const rows = ids.map(id => this.owned(actor, organizationId, id, "hr:invite"));
    if (rows.some(row => row.status !== "pending" || row.invitationStatus !== "prepared")) throw new HrError("HR_INVITATION_STATE");
    return this.atomic(() => rows.map(row => {
      row.invitationStatus = "requested"; row.version++; row.updatedAt = this.now();
      // SQL returns the durable intention ID, not the audit event ID.
      // Keep the same requestId contract in the pure in-memory ledger.
      // Persist audit event before minting the durable intent identifier,
      // matching the SQL RPC ordering and catching generator collisions.
      const event = this.record(actor, row, "invitation_requested", {});
      const requestId = this.uniqueGeneratedId();
      event.data.requestId = requestId;
      return { employeeId: row.id, email: row.email, requestId };
    }));
  }
  terminate(actor: HrActor, organizationId: string, employeeId: string,
            expectedVersion: number, reason: TerminationReason, effectiveDate: string): Employee {
    const row = this.owned(actor, organizationId, employeeId, "hr:terminate");
    if (row.version !== expectedVersion) throw new HrError("HR_VERSION_CONFLICT");
    if (row.status !== "active" || !reasons.includes(reason)) throw new HrError("HR_TERMINATION_INVALID");
    const on = date(effectiveDate);
    if (on < row.startDate) throw new HrError("HR_TERMINATION_BEFORE_HIRE");
    return this.atomic(() => {
      row.status = "inactive"; row.terminationDate = on; row.terminationReason = reason;
      row.licenseReleaseOnRenewal = true; row.version++; row.updatedAt = this.now();
      const event = this.record(actor, row, "terminated", { reason, effectiveDate: on, licensePolicy: "release_at_renewal" });
      this.licenses.push({ id: this.uniqueGeneratedId(), organizationId, employeeId, event: "release_at_renewal",
        occurredAt: event.occurredAt, sourceEventId: event.id });
      return structuredClone(row);
    });
  }
  reactivate(actor: HrActor, organizationId: string, employeeId: string, expectedVersion: number): Employee {
    const row = this.owned(actor, organizationId, employeeId, "hr:write");
    if (row.version !== expectedVersion) throw new HrError("HR_VERSION_CONFLICT");
    if (row.status !== "inactive") throw new HrError("HR_REACTIVATION_INVALID");
    return this.atomic(() => {
      row.status = "active"; row.terminationDate = null; row.terminationReason = null;
      row.licenseReleaseOnRenewal = false; row.version++; row.updatedAt = this.now();
      const event = this.record(actor, row, "reactivated", { licensePolicy: "cancel_release" });
      this.licenses.push({ id: this.uniqueGeneratedId(), organizationId, employeeId, event: "cancel_release",
        occurredAt: event.occurredAt, sourceEventId: event.id });
      return structuredClone(row);
    });
  }
  audit(actor: HrActor, organizationId: string, employeeId?: string): HrEvent[] {
    this.access(actor, organizationId, "hr:read");
    return structuredClone(this.history.filter(e => e.organizationId === organizationId &&
      (!employeeId || e.employeeId === employeeId)));
  }
  licenseEvents(actor: HrActor, organizationId: string): LicenseEvent[] {
    this.access(actor, organizationId, "hr:read");
    return structuredClone(this.licenses.filter(e => e.organizationId === organizationId));
  }
  report(actor: HrActor, organizationId: string) {
    const employees = this.list(actor, organizationId), events = this.audit(actor, organizationId);
    return { total: employees.length, pending: employees.filter(e => e.status === "pending").length,
      active: employees.filter(e => e.status === "active").length,
      inactive: employees.filter(e => e.status === "inactive").length,
      movements: events.reduce<Record<string, number>>((counts, e) => {
        counts[e.action] = (counts[e.action] ?? 0) + 1; return counts;
      }, {}) };
  }
}
