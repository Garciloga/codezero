export type TaskState =
  | "BACKLOG" | "ASSIGNED" | "IN_PROGRESS" | "REVIEW" | "QA" | "WAITING_APPROVAL" | "APPROVED"
  | "READY_FOR_RELEASE" | "RELEASED" | "BLOCKED" | "CHANGES_REQUESTED" | "REJECTED" | "CANCELLED";
export type TaskKind = "code" | "marketing" | "finance" | "operations";
export type QaResult = "PASS" | "FAIL" | "BLOCKED";
export type ActorKind = "agent" | "owner" | "system";
export type EdgeRole = "assignee" | "coordinator" | "reviewer" | "qa" | "owner" | "system" | "participant";
export type RiskTier = 1 | 2 | 3;

export interface Actor { kind: ActorKind; id?: string }
export interface RosterEntry {
  readonly name: string;
  readonly title: string;
  readonly tier: "core" | "bench";
  readonly active: boolean;
  readonly modelTier: "light" | "strong";
  readonly permissions: readonly string[];
  readonly reviewers: readonly string[];
}
export interface OfficeTask {
  id: string;
  kind: TaskKind;
  state: TaskState;
  previousState?: TaskState | null;
  authorId?: string;
  assigneeId?: string;
  riskTier?: RiskTier;
  evidence?: Record<string, unknown>;
  qaResult?: QaResult | null;
  approvalEventId?: string | null;
  releaseAuthorizationId?: string | null;
  mergeSha?: string | null;
  title?: string;
  stateSince?: string;
  updatedAt?: string;
}
export interface AuditEvent {
  readonly id: string | null;
  readonly taskId: string | null;
  readonly actorId: string | null;
  readonly actorKind: ActorKind | null;
  readonly action: string | null;
  readonly fromState: string | null;
  readonly toState: string | null;
  readonly tool: string | null;
  readonly result: "OK" | "DENIED" | "ERROR" | null;
  readonly artifact: string | null;
  readonly commitSha: string | null;
  readonly approvalState: string | null;
  readonly reason: string | null;
  readonly at: string;
}
export interface OfficeConfigShape {
  readonly schedulesActive: boolean;
  readonly autoAdvanceTier1: boolean;
  readonly monthlyBudgetCapUsd: number | null;
  readonly checkIntervalMinutes: number | null;
  readonly queueCap: number;
  readonly ownerSignedPolicy: boolean;
  readonly ciVerified: boolean;
}
export interface Delegation {
  id?: string | number;
  delegateId: string;
  signedByOwner: boolean;
  signedAt?: string;
  expiresAt: string;
  revokedAt?: string | null;
  maxTier: RiskTier;
  requireCi?: boolean;
}
export interface TransitionContext {
  delegation?: Delegation;
  mergeSha?: string;
  releaseOrderId?: string;
  now?: string;
  eventId?: string;
  reason?: string;
  tool?: string;
  artifact?: string;
  evidence?: Record<string, unknown>;
  qaResult?: QaResult;
  overrideReason?: string;
  releaseAuthorizationId?: string;
  ciGreen?: boolean;
  config?: OfficeConfigShape;
}
export type TransitionResult =
  | { ok: true; task: OfficeTask; event: AuditEvent }
  | { ok: false; code: string; message: string; event: AuditEvent };

export declare const OFFICE_TIMEZONE: "America/Mexico_City";
export declare const OFFICE_HOURS: Readonly<{ days: number[]; start: number; end: number; breakStart: number; breakEnd: number }>;
export declare const TASK_STATES: readonly TaskState[];
export declare const TERMINAL_STATES: readonly TaskState[];
export declare const OWNER_ONLY_STATES: readonly TaskState[];
export declare const QA_RESULTS: readonly QaResult[];
export declare const TASK_KINDS: readonly TaskKind[];
export declare const FORBIDDEN_FOR_AGENTS: readonly string[];
export declare const ROSTER: Readonly<Record<string, RosterEntry>>;
export declare const OFFICE_CONFIG: OfficeConfigShape;
export declare const EVIDENCE_REQUIREMENTS: Readonly<Record<TaskKind, { review: readonly string[]; waiting: readonly string[] }>>;
export declare const TRANSITIONS: readonly Readonly<{ from: TaskState; to: TaskState; role: EdgeRole }>[];
export declare const DELEGATE_ID: "michael";
export declare const DELEGATION_MAX_DAYS: 90;
export declare const OFFICE_CONTROL_PATHS: readonly RegExp[];
export declare function touchesOfficeControls(files?: string[]): boolean;
export declare function ciEvidenceGreen(evidence?: Record<string, unknown> | null): boolean;
export declare function delegateGuard(
  task: OfficeTask, toState: TaskState, actor: Actor | null, delegation: Delegation | undefined,
  options?: { now?: string; evidence?: Record<string, unknown>; qa?: QaResult | null; mergeSha?: string; releaseOrderId?: string },
): { code: string; message: string } | null;
export declare const DEFAULT_SLA_MINUTES: Readonly<Record<string, number>>;

export declare function can(agentId: string, permission: string): boolean;
export declare function assertCanSchedule(config?: Partial<OfficeConfigShape>): true;
export declare function validateEvidence(kind: TaskKind, evidence: unknown, stage?: "review" | "waiting"): { ok: boolean; missing: string[]; problems: string[] };
export declare function formatProgress(input?: { current?: number; total?: number; baselineValidated?: boolean }): string;
export declare function redactSecrets<T extends string | null | undefined>(value: T): T | string;
export declare function buildAuditEvent(input?: Partial<Omit<AuditEvent, "actorId" | "actorKind">> & { actor?: Actor | null }): AuditEvent;
export declare function classifyRisk(input?: { kind?: TaskKind; files?: string[]; additions?: number; deletions?: number; actions?: string[] }): RiskTier;
export declare function evaluateTier1AutoAdvance(task: Partial<OfficeTask> | null | undefined, options?: { ciGreen?: boolean; config?: Partial<OfficeConfigShape> }): { eligible: boolean; reasons: string[] };
export declare function transition(task: OfficeTask, toState: TaskState, actor: Actor | null, ctx?: TransitionContext): TransitionResult;
export declare function queueStatus(tasks: { state: TaskState }[], config?: Partial<OfficeConfigShape>): { waiting: number; cap: number; full: boolean };
export declare function officeClock(date: Date): { day: number; hour: number; minute: number };
export declare function isOfficeHours(date?: Date): boolean;
export declare function officeMinutesBetween(from: string | Date, to: string | Date): number;
export declare function staleTasks(tasks: { id: string; state: TaskState; stateSince?: string }[], now?: Date, sla?: Record<string, number>): { id: string; state: TaskState; officeMinutes: number; sla: number }[];
export declare function missedHeartbeats(lastSeenById: Record<string, string | undefined> | undefined, now?: Date, windowMinutes?: number): string[];
export declare function autonomyLevel(outcomes: string[] | undefined, options?: { minSample?: number; maxReworkRate?: number }): { level: "normal" | "supervised"; reworkRate: number | "NO MEDIDO"; sample: number };
export interface BoardingZoneRow {
  id: string; title: string | null; kind: TaskKind; riskTier: RiskTier | null; state: "APPROVED" | "READY_FOR_RELEASE";
  stage: string; sha: string | null; mergeSha: string | null; since: string | null; waitingOfficeMinutes: number | "NO MEDIDO";
}
export declare function boardingZoneReport(tasks: OfficeTask[] | undefined, now?: Date): {
  readonly total: number; readonly approvedPendingMerge: number; readonly mergedWaitingDeploy: number;
  readonly deployPolicy: string; readonly rows: BoardingZoneRow[];
};
