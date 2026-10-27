/**
 * Garciloga Office Division — Phase 1 core (reference implementation).
 *
 * Pure functions only: no I/O, no credentials, no scheduling, nothing here activates an agent.
 * It mirrors docs/office/draft-migrations/ so the same rules exist in code and in the database.
 *
 * IMPORTANT: this module trusts the `actor` it is given. It is a second line of defence and a
 * specification that can be tested; the enforcement point that authenticates who is acting is the
 * database function layer (office_transition), never a prompt and never this file alone.
 */
export const OFFICE_TIMEZONE = "America/Mexico_City";
export const OFFICE_HOURS = Object.freeze({ days: [1, 2, 3, 4, 5], start: 9, end: 18, breakStart: 13, breakEnd: 14 });

export const TASK_STATES = Object.freeze([
  "BACKLOG", "ASSIGNED", "IN_PROGRESS", "REVIEW", "QA", "WAITING_APPROVAL", "APPROVED",
  "READY_FOR_RELEASE", "RELEASED", "BLOCKED", "CHANGES_REQUESTED", "REJECTED", "CANCELLED",
]);
export const TERMINAL_STATES = Object.freeze(["RELEASED", "REJECTED", "CANCELLED"]);
/** Only the owner (or a signed owner policy for tier 1) may move a task into these states. */
export const OWNER_ONLY_STATES = Object.freeze(["APPROVED", "READY_FOR_RELEASE", "RELEASED"]);
export const QA_RESULTS = Object.freeze(["PASS", "FAIL", "BLOCKED"]);
export const TASK_KINDS = Object.freeze(["code", "marketing", "finance", "operations"]);

/** No agent may ever hold these. A schema CHECK and the tests enforce it too. */
export const FORBIDDEN_FOR_AGENTS = Object.freeze([
  "merge:main", "deploy:production", "write:production_data", "migrate:production", "stripe:live",
  "charge:activate", "publish:social", "send:bulk", "send:external", "spend", "delete:customer_data",
  "change:permissions", "change:approval_controls",
]);

function agent(name, title, tier, active, modelTier, permissions, reviewers) {
  return Object.freeze({ name, title, tier, active, modelTier, permissions: Object.freeze(permissions), reviewers: Object.freeze(reviewers) });
}

/** 17 positions in the org chart; only the 6 `core` agents are active. Bench agents run only when a task names them. */
export const ROSTER = Object.freeze({
  erin: agent("Erin Hannon", "Coordinación, Sala de espera y vigilancia", "core", true, "light",
    ["read:repo", "read:ci", "write:notion", "write:waiting_room", "assign:tasks", "report:daily"], ["dwight"]),
  jim: agent("Jim Halpert", "Líder de ingeniería y frontend", "core", true, "strong",
    ["read:repo", "read:ci", "read:vercel_preview", "write:branch", "draft:pr", "run:tests", "review:deliverable", "write:waiting_room"], ["dwight"]),
  oscar: agent("Oscar Martinez", "Backend, datos y Supabase", "core", true, "strong",
    ["read:repo", "read:ci", "read:supabase_qa", "write:branch", "draft:pr", "draft:migration", "run:tests", "write:waiting_room"], ["dwight"]),
  dwight: agent("Dwight Schrute", "Jefe de QA y seguridad (con veto)", "core", true, "strong",
    ["read:repo", "read:ci", "read:supabase_qa", "run:tests", "review:deliverable", "block:deliverable", "write:waiting_room"], ["jim"]),
  darryl: agent("Darryl Philbin", "CI, builds y vistas previas", "core", true, "light",
    ["read:repo", "read:ci", "read:vercel_preview", "write:branch", "draft:pr", "run:tests", "write:waiting_room"], ["dwight"]),
  kelly: agent("Kelly Kapoor", "Marketing y contenido (solo borradores)", "core", true, "strong",
    ["read:repo", "draft:content", "write:notion", "write:waiting_room"], ["dwight"]),
  michael: agent("Michael Scott", "Dirección de operaciones (triage y resumen)", "bench", false, "light",
    ["read:repo", "write:notion", "assign:tasks", "report:daily", "write:waiting_room"], ["dwight"]),
  gabe: agent("Gabe Lewis", "Integraciones", "bench", false, "strong",
    ["read:repo", "write:branch", "draft:pr", "write:waiting_room"], ["dwight"]),
  stanley: agent("Stanley Hudson", "Regresiones", "bench", false, "strong",
    ["read:repo", "read:ci", "run:tests", "review:deliverable", "write:waiting_room"], ["dwight"]),
  kevin: agent("Kevin Malone", "Pruebas de experiencia de usuario", "bench", false, "light",
    ["read:repo", "read:vercel_preview", "run:tests", "review:deliverable", "write:waiting_room"], ["dwight"]),
  toby: agent("Toby Flenderson", "Cumplimiento y privacidad", "bench", false, "strong",
    ["read:repo", "read:supabase_qa", "review:deliverable", "write:waiting_room"], ["dwight"]),
  creed: agent("Creed Bratton", "Casos extremos (solo sandbox, sin escritura)", "bench", false, "strong",
    ["read:repo", "run:tests", "write:waiting_room"], ["dwight"]),
  pam: agent("Pam Beesly", "UX/UI", "bench", false, "strong",
    ["read:repo", "read:vercel_preview", "write:branch", "draft:pr", "write:waiting_room"], ["kevin"]),
  ryan: agent("Ryan Howard", "Growth y analítica", "bench", false, "strong",
    ["read:repo", "draft:content", "write:notion", "write:waiting_room"], ["dwight"]),
  andy: agent("Andy Bernard", "Desarrollo comercial", "bench", false, "light",
    ["read:repo", "draft:content", "write:notion", "write:waiting_room"], ["dwight"]),
  angela: agent("Angela Martin", "Finanzas y control operativo (solo análisis)", "bench", false, "strong",
    ["read:repo", "write:notion", "write:waiting_room"], ["toby"]),
  phyllis: agent("Phyllis Vance", "Experiencia del cliente (solo borradores)", "bench", false, "light",
    ["read:repo", "draft:content", "write:notion", "write:waiting_room"], ["dwight"]),
});

export function can(agentId, permission) {
  if (FORBIDDEN_FOR_AGENTS.includes(permission)) return false;
  return Boolean(ROSTER[agentId]?.permissions.includes(permission));
}

/** Owner-signed settings. Everything that spends money or runs unattended stays off until the owner fills it in. */
export const OFFICE_CONFIG = Object.freeze({
  schedulesActive: false,
  autoAdvanceTier1: false,
  monthlyBudgetCapUsd: null,
  checkIntervalMinutes: null,
  queueCap: 10,
  ownerSignedPolicy: false,
  ciVerified: false,
});

export function assertCanSchedule(config = OFFICE_CONFIG) {
  const missing = [];
  if (!(typeof config.monthlyBudgetCapUsd === "number" && config.monthlyBudgetCapUsd > 0)) missing.push("monthlyBudgetCapUsd");
  if (![15, 30, 60].includes(config.checkIntervalMinutes)) missing.push("checkIntervalMinutes (15, 30 or 60)");
  if (config.ownerSignedPolicy !== true) missing.push("ownerSignedPolicy");
  if (config.ciVerified !== true) missing.push("ciVerified (GitHub Actions must really run)");
  if (missing.length) throw new Error(`Office schedules cannot be activated; missing: ${missing.join(", ")}`);
  return true;
}

// ───────────────────────── Evidence ─────────────────────────
const SHA_RE = /^[0-9a-f]{40}$/;
const nonEmpty = (v) =>
  typeof v === "string" ? v.trim().length > 0
    : Array.isArray(v) ? v.length > 0
      : v !== null && typeof v === "object" ? Object.keys(v).length > 0
        : typeof v === "number";

export const EVIDENCE_REQUIREMENTS = Object.freeze({
  code: { review: ["branch", "sha", "description"], waiting: ["branch", "sha", "description", "tests", "risks", "review"] },
  marketing: { review: ["channel", "finalText"], waiting: ["channel", "audience", "finalText", "visual", "suggestedDate", "rationale"] },
  finance: { review: ["document"], waiting: ["document", "impact", "risks", "requestedChanges", "evidence"] },
  operations: { review: ["procedure"], waiting: ["procedure", "dependencies", "expectedResult", "risks", "responsible"] },
});

/** No evidence, no progress: a task without it is bounced instead of reaching the owner. */
export function validateEvidence(kind, evidence, stage = "waiting") {
  const required = EVIDENCE_REQUIREMENTS[kind]?.[stage];
  if (!required) return { ok: false, missing: [], problems: [`unknown kind/stage: ${kind}/${stage}`] };
  const e = evidence && typeof evidence === "object" ? evidence : {};
  const missing = required.filter((k) => !nonEmpty(e[k]));
  const problems = [];
  if (kind === "code") {
    if (nonEmpty(e.sha) && !SHA_RE.test(String(e.sha))) problems.push("sha must be a full 40-character commit SHA");
    if (stage === "waiting" && nonEmpty(e.tests) && !QA_RESULTS.includes(e.tests?.status)) problems.push("tests.status must be PASS, FAIL or BLOCKED");
  }
  return { ok: missing.length === 0 && problems.length === 0, missing, problems };
}

/** Never invent a percentage: without a validated baseline the answer is "NO MEDIDO". */
export function formatProgress({ current, total, baselineValidated } = {}) {
  if (baselineValidated !== true || !Number.isFinite(current) || !Number.isFinite(total) || total <= 0 || current < 0) return "NO MEDIDO";
  return `${Math.min(100, Math.round((current / total) * 100))}%`;
}

// ───────────────────────── Audit log ─────────────────────────
const SECRET_PATTERNS = [
  /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}\b/g,
  /\bsk-[A-Za-z0-9_-]{20,}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
  /\b(?:password|passwd|secret|token|api[_-]?key)\s*[=:]\s*\S+/gi,
];

export function redactSecrets(value) {
  if (value == null) return value;
  return SECRET_PATTERNS.reduce((text, re) => text.replace(re, "[REDACTED]"), String(value));
}

export function buildAuditEvent({ id, taskId, actor, action, fromState, toState, tool, result, artifact, commitSha, approvalState, reason, at } = {}) {
  return Object.freeze({
    id: id ?? null,
    taskId: taskId ?? null,
    actorId: actor?.id ?? null,
    actorKind: actor?.kind ?? null,
    action: action ?? null,
    fromState: fromState ?? null,
    toState: toState ?? null,
    tool: tool ?? null,
    result: result ?? null,
    artifact: redactSecrets(artifact ?? null),
    commitSha: commitSha && SHA_RE.test(commitSha) ? commitSha : null,
    approvalState: approvalState ?? null,
    reason: redactSecrets(reason ?? null),
    at: at ?? new Date().toISOString(),
  });
}

// ───────────────────────── Risk tiers ─────────────────────────
const SENSITIVE_PATHS = [
  /^supabase\/migrations\//, /^\.github\/workflows\//, /^proxy\.ts$/, /^vercel\.json$/, /^\.env/,
  /(^|\/)(auth|billing|stripe|payments?|admin)([/.-]|$)/i,
  /^(lib|tests|docs)\/office/, // the approval controls of this office are never auto-approvable
];
const TIER3_ACTIONS = new Set([...FORBIDDEN_FOR_AGENTS, "merge", "deploy", "publish"]);
const SAFE_TIER1_PATH = /^(docs|reports)\/|\.md$|^tests\/[^/]+\.test\.mjs$/;

/** 1 = low risk and reversible, 2 = batch review by the owner, 3 = always the owner. */
export function classifyRisk({ kind, files = [], additions = 0, deletions = 0, actions = [] } = {}) {
  if (actions.some((a) => TIER3_ACTIONS.has(a))) return 3;
  if (files.some((f) => SENSITIVE_PATHS.some((re) => re.test(f)))) return 3;
  if (kind === "marketing" || kind === "finance") return 2;
  const small = additions + deletions <= 200;
  if (small && files.length > 0 && files.every((f) => SAFE_TIER1_PATH.test(f))) return 1;
  if (small && kind === "operations" && files.length === 0) return 1;
  return 2;
}

/** Off by default: only an owner-signed policy plus real CI evidence and an independent QA pass can ever qualify. */
export function evaluateTier1AutoAdvance(task, { ciGreen, config = OFFICE_CONFIG } = {}) {
  const reasons = [];
  if (config.autoAdvanceTier1 !== true) reasons.push("tier-1 auto-advance is not enabled by the owner");
  if (config.ownerSignedPolicy !== true) reasons.push("no owner-signed approval policy");
  if (task?.riskTier !== 1) reasons.push("task is not tier 1");
  if (ciGreen !== true) reasons.push("CI is not confirmed green");
  if (task?.qaResult !== "PASS") reasons.push("independent QA has not recorded PASS");
  return { eligible: reasons.length === 0, reasons };
}

// ───────────────────────── Owner delegation (decision of 2026-10-27) ─────────────────────────
/**
 * The owner decided that Michael signs, authorizes and releases at every tier, including tier 3.
 * That is a signed, expiring, revocable delegation of the owner's signature, never a static permission:
 * Michael's roster entry still carries none of FORBIDDEN_FOR_AGENTS. Recording a signature in the office
 * state machine does not itself merge or deploy anything; whoever runs the merge/deploy needs its own credential.
 */
export const DELEGATE_ID = "michael";
export const DELEGATION_MAX_DAYS = 90;
/** Files that define the gates themselves. A delegate can never approve a change to its own rules or to the CI that backs them. */
export const OFFICE_CONTROL_PATHS = Object.freeze([/^(lib|tests|docs)\/office/, /^supabase\/.*office/i, /^\.github\/workflows\//]);
const SIGNATURE_STATES = Object.freeze(["APPROVED", "READY_FOR_RELEASE", "RELEASED"]);

export function touchesOfficeControls(files = []) {
  return files.some((f) => OFFICE_CONTROL_PATHS.some((re) => re.test(String(f))));
}

/** CI counts only when an independent agent recorded a success for the exact commit under review. */
export function ciEvidenceGreen(evidence) {
  const ci = evidence?.ci;
  return Boolean(ci) && ci.status === "success" && SHA_RE.test(String(evidence?.sha)) && ci.sha === evidence.sha;
}

/** Why a delegate may not act on this task, or null when every gate passes. Mirrors office_delegation_guard() in SQL. */
export function delegateGuard(task, toState, actor, delegation, { now = new Date().toISOString(), evidence = task?.evidence, qa = task?.qaResult, mergeSha, releaseOrderId } = {}) {
  const d = delegation;
  const t = new Date(now).getTime();
  const valid = d && d.signedByOwner === true && d.delegateId === DELEGATE_ID && actor?.id === d.delegateId
    && !d.revokedAt && Number.isFinite(new Date(d.expiresAt).getTime()) && t < new Date(d.expiresAt).getTime()
    && [1, 2, 3].includes(d.maxTier)
    && (d.signedAt == null || new Date(d.expiresAt).getTime() - new Date(d.signedAt).getTime() <= DELEGATION_MAX_DAYS * 86400000);
  if (!valid) return { code: "DELEGATION_INVALID", message: "no active, owner-signed, unexpired delegation for this agent" };
  if (actor.id === (task.authorId ?? task.assigneeId)) return { code: "DELEGATE_SELF_APPROVAL", message: "a delegate cannot sign its own work" };
  if (!Number.isInteger(task.riskTier)) return { code: "DELEGATE_TIER_UNKNOWN", message: "the task has no risk tier" };
  if (task.riskTier > d.maxTier) return { code: "DELEGATE_TIER_EXCEEDED", message: `tier ${task.riskTier} is above the delegated tier ${d.maxTier}` };
  if (task.kind === "code") {
    const files = evidence?.files;
    if (!Array.isArray(files) || files.length === 0) return { code: "DELEGATE_FILES_REQUIRED", message: "code evidence must list the changed files" };
    if (touchesOfficeControls(files)) return { code: "DELEGATE_CONTROLS_OWNER_ONLY", message: "changes to the office controls, its migrations or the CI workflows are signed by the owner only" };
  }
  if (SIGNATURE_STATES.includes(toState)) {
    if (qa !== "PASS") return { code: "DELEGATE_QA_NOT_PASS", message: "a delegate cannot override QA; only the owner can" };
    if (task.kind === "code" && d.requireCi !== false && !ciEvidenceGreen(evidence)) return { code: "DELEGATE_CI_REQUIRED", message: "no independent CI success recorded for this exact commit" };
  }
  // The delegate merges (READY_FOR_RELEASE = merged into main, waiting) but never deploys on its own initiative.
  if (toState === "READY_FOR_RELEASE" && task.kind === "code" && !SHA_RE.test(String(mergeSha))) {
    return { code: "DELEGATE_MERGE_NOT_RECORDED", message: "record the merge commit on main before marking the task ready for release" };
  }
  if (toState === "RELEASED" && !nonEmpty(releaseOrderId)) {
    return { code: "DELEGATE_DEPLOY_NEEDS_OWNER_ORDER", message: "deploying waits for the owner's explicit order; the delegate never starts a deploy on its own" };
  }
  return null;
}

// ───────────────────────── State machine ─────────────────────────
const EDGES = (() => {
  const rows = [
    ["BACKLOG", "ASSIGNED", "coordinator"], ["BACKLOG", "ASSIGNED", "owner"],
    ["ASSIGNED", "IN_PROGRESS", "assignee"],
    ["IN_PROGRESS", "REVIEW", "assignee"],
    ["REVIEW", "QA", "reviewer"], ["REVIEW", "CHANGES_REQUESTED", "reviewer"],
    ["QA", "WAITING_APPROVAL", "qa"], ["QA", "CHANGES_REQUESTED", "qa"],
    ["WAITING_APPROVAL", "APPROVED", "owner"], ["WAITING_APPROVAL", "APPROVED", "system"],
    ["WAITING_APPROVAL", "CHANGES_REQUESTED", "owner"], ["WAITING_APPROVAL", "REJECTED", "owner"],
    ["APPROVED", "READY_FOR_RELEASE", "owner"],
    ["READY_FOR_RELEASE", "RELEASED", "owner"],
    ["CHANGES_REQUESTED", "IN_PROGRESS", "assignee"],
  ];
  const live = TASK_STATES.filter((s) => !TERMINAL_STATES.includes(s));
  for (const s of live) {
    if (s !== "BLOCKED") rows.push([s, "BLOCKED", "participant"]);
    rows.push([s, "CANCELLED", "owner"]);
  }
  for (const s of ["BACKLOG", "ASSIGNED"]) rows.push([s, "CANCELLED", "coordinator"]);
  for (const s of live.filter((x) => x !== "BLOCKED")) rows.push(["BLOCKED", s, "coordinator"], ["BLOCKED", s, "owner"]);
  return Object.freeze(rows.map(([from, to, role]) => Object.freeze({ from, to, role })));
})();
export const TRANSITIONS = EDGES;

function holdsRole(role, task, actor) {
  const author = task.authorId ?? task.assigneeId;
  const member = actor.kind === "agent" ? ROSTER[actor.id] : null;
  const independentReviewer = () =>
    Boolean(member) && actor.id !== author && (ROSTER[author]?.reviewers ?? []).includes(actor.id) && member.permissions.includes("review:deliverable");
  switch (role) {
    case "owner": return actor.kind === "owner";
    case "system": return actor.kind === "system";
    case "assignee": return Boolean(member) && actor.id === (task.assigneeId ?? task.authorId);
    case "coordinator": return Boolean(member) && member.permissions.includes("assign:tasks");
    case "reviewer": return independentReviewer();
    case "qa": return independentReviewer() && member.permissions.includes("block:deliverable");
    case "participant":
      return ["assignee", "coordinator", "qa", "owner"].some((r) => holdsRole(r, task, actor));
    default: return false;
  }
}

const REASON_REQUIRED = new Set(["BLOCKED", "CANCELLED", "CHANGES_REQUESTED", "REJECTED"]);

/**
 * Attempts a state change. Never mutates `task`. Every attempt, allowed or denied, returns an audit event.
 * Approval and release are separate owner events: APPROVED ("Zona de abordaje") does not authorise deployment.
 */
export function transition(task, toState, actor, ctx = {}) {
  const at = ctx.now ?? new Date().toISOString();
  const deny = (code, message) => ({
    ok: false, code, message,
    event: buildAuditEvent({ taskId: task?.id, actor, action: `${task?.state}->${toState}`, fromState: task?.state, toState, tool: ctx.tool, result: "DENIED", reason: `${code}: ${message}`, at }),
  });

  if (!task || !TASK_STATES.includes(task.state)) return deny("UNKNOWN_STATE", "task has no valid state");
  if (!TASK_STATES.includes(toState)) return deny("UNKNOWN_STATE", `unknown target state ${toState}`);
  if (!actor || !["agent", "owner", "system"].includes(actor.kind)) return deny("NO_ACTOR", "an authenticated actor is required");
  if (TERMINAL_STATES.includes(task.state)) return deny("TERMINAL", `${task.state} is final`);

  const edges = EDGES.filter((e) => e.from === task.state && e.to === toState);
  if (edges.length === 0) return deny("ILLEGAL_TRANSITION", `${task.state} cannot move to ${toState}`);

  const author = task.authorId ?? task.assigneeId;
  let delegation = null;
  if (!edges.some((e) => holdsRole(e.role, task, actor))) {
    if (ctx.delegation && actor.kind === "agent" && edges.some((e) => e.role === "owner")) {
      // Owner-signed delegation: the owner's edges open for the delegate only if every gate in delegateGuard() passes.
      const g = delegateGuard(task, toState, actor, ctx.delegation, { now: at, evidence: ctx.evidence ?? task.evidence, qa: ctx.qaResult ?? task.qaResult, mergeSha: ctx.mergeSha, releaseOrderId: ctx.releaseOrderId });
      if (g) return deny(g.code, g.message);
      delegation = ctx.delegation;
    } else {
      if (actor.kind === "agent" && actor.id === author && edges.some((e) => e.role === "reviewer" || e.role === "qa")) {
        return deny("SELF_REVIEW", "an agent cannot review or approve its own work");
      }
      return deny(OWNER_ONLY_STATES.includes(toState) ? "OWNER_ONLY" : "NOT_AUTHORIZED", `${actor.kind}:${actor.id ?? "?"} may not move ${task.state} to ${toState}`);
    }
  }

  if (task.state === "BLOCKED" && toState !== task.previousState) return deny("WRONG_RESUME_STATE", `a blocked task resumes at ${task.previousState}`);
  if (REASON_REQUIRED.has(toState) && !nonEmpty(ctx.reason)) return deny("REASON_REQUIRED", `${toState} needs a written reason`);

  const evidence = ctx.evidence ?? task.evidence;
  const qa = ctx.qaResult ?? task.qaResult;
  if (toState === "REVIEW") {
    const v = validateEvidence(task.kind, evidence, "review");
    if (!v.ok) return deny("EVIDENCE_MISSING", `missing: ${[...v.missing, ...v.problems].join(", ")}`);
  }
  if (toState === "WAITING_APPROVAL") {
    const v = validateEvidence(task.kind, evidence, "waiting");
    if (!v.ok) return deny("EVIDENCE_MISSING", `missing: ${[...v.missing, ...v.problems].join(", ")}`);
    if (qa !== "PASS") return deny("QA_NOT_PASSED", `QA result is ${qa ?? "NO MEDIDO"}; only PASS reaches the Sala de espera`);
  }

  const eventId = ctx.eventId ?? `${task.id}:${task.state}->${toState}@${at}`;
  let approvalState = null;
  let reason = ctx.reason ?? null;

  if (delegation) {
    reason = `DELEGATED by owner (delegation ${delegation.id ?? "?"})${ctx.reason ? `: ${ctx.reason}` : ""}`;
    approvalState = toState === "APPROVED" ? "APPROVED_BY_DELEGATE" : toState === "READY_FOR_RELEASE" ? "RELEASE_AUTHORIZED_BY_DELEGATE" : "DELEGATED_OWNER_ACTION";
  }
  if (toState === "APPROVED" && !delegation) {
    if (actor.kind === "system") {
      const gate = evaluateTier1AutoAdvance(task, { ciGreen: ctx.ciGreen, config: ctx.config ?? OFFICE_CONFIG });
      if (!gate.eligible) return deny("AUTO_APPROVAL_NOT_ALLOWED", gate.reasons.join("; "));
      approvalState = "APPROVED_BY_OWNER_POLICY";
    } else {
      if (task.qaResult !== "PASS") {
        if (!nonEmpty(ctx.overrideReason)) return deny("QA_OVERRIDE_REASON_REQUIRED", "owner approval over a non-PASS QA result needs an explicit override reason");
        reason = `OWNER OVERRIDE: ${ctx.overrideReason}`;
      }
      approvalState = "APPROVED_FOR_BOARDING_ZONE";
    }
  }
  if (toState === "READY_FOR_RELEASE") {
    if (!nonEmpty(ctx.releaseAuthorizationId)) return deny("RELEASE_AUTHORIZATION_REQUIRED", "release needs its own authorization, separate from approval");
    if (ctx.releaseAuthorizationId === task.approvalEventId) return deny("RELEASE_AUTHORIZATION_REUSED", "the approval event cannot double as release authorization");
    if (!delegation) approvalState = "RELEASE_AUTHORIZED";
  }
  if (toState === "RELEASED" && !nonEmpty(task.releaseAuthorizationId)) return deny("RELEASE_AUTHORIZATION_REQUIRED", "no release authorization on record");

  const event = buildAuditEvent({
    id: eventId, taskId: task.id, actor, action: `${task.state}->${toState}`, fromState: task.state, toState,
    tool: ctx.tool, result: "OK", artifact: ctx.artifact, commitSha: evidence?.sha, approvalState, reason, at,
  });
  const next = {
    ...task,
    state: toState,
    previousState: toState === "BLOCKED" ? task.state : null,
    evidence,
    qaResult: qa ?? null,
    approvalEventId: toState === "APPROVED" ? eventId : task.approvalEventId ?? null,
    releaseAuthorizationId: toState === "READY_FOR_RELEASE" ? ctx.releaseAuthorizationId : task.releaseAuthorizationId ?? null,
    mergeSha: toState === "READY_FOR_RELEASE" ? (ctx.mergeSha ?? task.mergeSha ?? null) : task.mergeSha ?? null,
    stateSince: at,
    updatedAt: at,
  };
  return { ok: true, task: next, event };
}

// ───────────────────────── Queue, clock, vigilance ─────────────────────────
export function queueStatus(tasks, config = OFFICE_CONFIG) {
  const waiting = (tasks ?? []).filter((t) => t.state === "WAITING_APPROVAL").length;
  return { waiting, cap: config.queueCap, full: waiting >= config.queueCap };
}

const clockFormat = new Intl.DateTimeFormat("en-US", { timeZone: OFFICE_TIMEZONE, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const DAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function officeClock(date) {
  const parts = Object.fromEntries(clockFormat.formatToParts(date).map((p) => [p.type, p.value]));
  return { day: DAY_INDEX[parts.weekday], hour: Number(parts.hour), minute: Number(parts.minute) };
}

export function isOfficeHours(date = new Date()) {
  const { day, hour } = officeClock(date);
  const h = OFFICE_HOURS;
  return h.days.includes(day) && hour >= h.start && hour < h.end && !(hour >= h.breakStart && hour < h.breakEnd);
}

const STEP_MS = 5 * 60 * 1000;
/** Office minutes between two instants, counted in 5-minute steps. */
export function officeMinutesBetween(from, to) {
  let minutes = 0;
  for (let t = new Date(from).getTime(); t < new Date(to).getTime(); t += STEP_MS) if (isOfficeHours(new Date(t))) minutes += 5;
  return minutes;
}

export const DEFAULT_SLA_MINUTES = Object.freeze({ ASSIGNED: 60, IN_PROGRESS: 240, REVIEW: 120, QA: 120, WAITING_APPROVAL: 480, CHANGES_REQUESTED: 120, BLOCKED: 240 });

/** Tasks sitting too long in a state (office time only), most overdue first. */
export function staleTasks(tasks, now = new Date(), sla = DEFAULT_SLA_MINUTES) {
  return (tasks ?? [])
    .filter((t) => sla[t.state] != null && t.stateSince)
    .map((t) => ({ id: t.id, state: t.state, officeMinutes: officeMinutesBetween(t.stateSince, now), sla: sla[t.state] }))
    .filter((t) => t.officeMinutes > t.sla)
    .sort((a, b) => b.officeMinutes - b.sla - (a.officeMinutes - a.sla));
}

/** Active agents with no report inside the window. Only meaningful during office hours. */
export function missedHeartbeats(lastSeenById, now = new Date(), windowMinutes = 60) {
  if (!isOfficeHours(now)) return [];
  return Object.entries(ROSTER)
    .filter(([, a]) => a.active)
    .filter(([id]) => !lastSeenById?.[id] || officeMinutesBetween(lastSeenById[id], now) > windowMinutes)
    .map(([id]) => id);
}

/** New agents start supervised; repeated rework keeps them there. Under the minimum sample the rate is "NO MEDIDO". */
export function autonomyLevel(outcomes, { minSample = 5, maxReworkRate = 0.4 } = {}) {
  const sample = (outcomes ?? []).length;
  if (sample < minSample) return { level: "supervised", reworkRate: "NO MEDIDO", sample };
  const rework = outcomes.filter((o) => o === "REJECTED" || o === "CHANGES_REQUESTED").length;
  const reworkRate = Number((rework / sample).toFixed(2));
  return { level: reworkRate > maxReworkRate ? "supervised" : "normal", reworkRate, sample };
}

/**
 * Report of the Zona de abordaje: what the owner approved and what is waiting for the deploy order.
 * APPROVED = approved, not merged yet. READY_FOR_RELEASE = merged into main, NOT deployed; it waits for the owner's order.
 */
export function boardingZoneReport(tasks, now = new Date()) {
  const label = { APPROVED: "APROBADA · pendiente de fusionar", READY_FOR_RELEASE: "FUSIONADA · espera tu orden de despliegue" };
  const rows = (tasks ?? [])
    .filter((t) => t.state === "APPROVED" || t.state === "READY_FOR_RELEASE")
    .map((t) => ({
      id: t.id, title: t.title ?? null, kind: t.kind, riskTier: t.riskTier ?? null, state: t.state, stage: label[t.state],
      sha: t.evidence?.sha ?? null, mergeSha: t.mergeSha ?? null, since: t.stateSince ?? null,
      waitingOfficeMinutes: t.stateSince ? officeMinutesBetween(t.stateSince, now) : "NO MEDIDO",
    }))
    .sort((a, b) => (b.riskTier ?? 0) - (a.riskTier ?? 0) || String(a.since).localeCompare(String(b.since)));
  return Object.freeze({
    total: rows.length,
    approvedPendingMerge: rows.filter((r) => r.state === "APPROVED").length,
    mergedWaitingDeploy: rows.filter((r) => r.state === "READY_FOR_RELEASE").length,
    deployPolicy: "Nada se despliega hasta que el propietario lo ordene",
    rows,
  });
}
