import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ROSTER, TASK_STATES, TRANSITIONS, FORBIDDEN_FOR_AGENTS, OFFICE_CONFIG, can, transition, validateEvidence,
  classifyRisk, evaluateTier1AutoAdvance, assertCanSchedule, formatProgress, redactSecrets, queueStatus,
  isOfficeHours, officeMinutesBetween, staleTasks, missedHeartbeats, autonomyLevel,
  DELEGATE_ID, boardingZoneReport, delegateGuard, touchesOfficeControls, ciEvidenceGreen,
} from "../lib/office-agents.mjs";

const SHA = "a".repeat(40);
const OWNER = { kind: "owner", id: "isaac" };
const agent = (id) => ({ kind: "agent", id });
const AT = "2026-10-27T16:00:00.000Z";

const codeEvidence = (tests = { status: "PASS" }) => ({
  branch: "office/demo", sha: SHA, description: "demo change", tests, risks: "low", review: "dwight: PASS",
});
const task = (over = {}) => ({
  id: "t1", kind: "code", state: "IN_PROGRESS", authorId: "jim", assigneeId: "jim", riskTier: 2,
  evidence: { branch: "office/demo", sha: SHA, description: "demo change" }, qaResult: null, ...over,
});
const step = (t, to, actor, ctx = {}) => {
  const r = transition(t, to, actor, { now: AT, ...ctx });
  assert.equal(r.ok, true, `${t.state} -> ${to} should pass: ${r.message ?? ""}`);
  return r.task;
};

test("org chart has 17 positions and only the 6 core agents are active", () => {
  assert.equal(Object.keys(ROSTER).length, 17);
  const active = Object.entries(ROSTER).filter(([, a]) => a.active).map(([id]) => id).sort();
  assert.deepEqual(active, ["darryl", "dwight", "erin", "jim", "kelly", "oscar"]);
  for (const a of Object.values(ROSTER)) assert.equal(a.active, a.tier === "core");
});

test("no agent ever holds a forbidden permission, and every agent has an independent reviewer", () => {
  for (const [id, a] of Object.entries(ROSTER)) {
    for (const p of FORBIDDEN_FOR_AGENTS) assert.equal(can(id, p), false, `${id} must not have ${p}`);
    assert.equal(a.permissions.some((p) => FORBIDDEN_FOR_AGENTS.includes(p)), false, `${id} lists a forbidden permission`);
    assert.ok(a.reviewers.length > 0, `${id} has no reviewer`);
    for (const r of a.reviewers) {
      assert.notEqual(r, id, `${id} reviews itself`);
      assert.ok(ROSTER[r]?.permissions.includes("review:deliverable"), `${r} cannot review`);
    }
  }
  assert.equal(can("dwight", "block:deliverable"), true);
  assert.equal(can("kelly", "block:deliverable"), false);
});

test("full path: only the owner approves, and release needs its own authorization", () => {
  let t = task();
  t = step(t, "REVIEW", agent("jim"));
  t = step(t, "QA", agent("dwight"));
  t = step(t, "WAITING_APPROVAL", agent("dwight"), { evidence: codeEvidence(), qaResult: "PASS" });
  assert.equal(transition(t, "APPROVED", agent("jim"), { now: AT }).code, "OWNER_ONLY");
  assert.equal(transition(t, "APPROVED", agent("dwight"), { now: AT }).code, "OWNER_ONLY");
  t = step(t, "APPROVED", OWNER, { eventId: "ev-approve" });
  assert.equal(t.approvalEventId, "ev-approve");
  assert.equal(transition(t, "READY_FOR_RELEASE", OWNER, { now: AT }).code, "RELEASE_AUTHORIZATION_REQUIRED");
  assert.equal(transition(t, "READY_FOR_RELEASE", OWNER, { now: AT, releaseAuthorizationId: "ev-approve" }).code, "RELEASE_AUTHORIZATION_REUSED");
  assert.equal(transition(t, "READY_FOR_RELEASE", agent("erin"), { now: AT, releaseAuthorizationId: "ev-rel" }).code, "OWNER_ONLY");
  t = step(t, "READY_FOR_RELEASE", OWNER, { releaseAuthorizationId: "ev-rel" });
  assert.equal(transition(t, "RELEASED", agent("darryl"), { now: AT }).code, "OWNER_ONLY");
  t = step(t, "RELEASED", OWNER);
  assert.equal(transition(t, "IN_PROGRESS", OWNER, { now: AT }).code, "TERMINAL");
});

test("nobody approves or reviews their own work", () => {
  const t = task({ state: "REVIEW" });
  assert.equal(transition(t, "QA", agent("jim"), { now: AT }).code, "SELF_REVIEW");
  const qa = task({ state: "QA" });
  assert.equal(transition(qa, "WAITING_APPROVAL", agent("jim"), { now: AT, evidence: codeEvidence(), qaResult: "PASS" }).code, "SELF_REVIEW");
  assert.equal(transition(task({ state: "REVIEW", authorId: "dwight", assigneeId: "dwight" }), "QA", agent("dwight"), { now: AT }).code, "SELF_REVIEW");
  assert.equal(transition(task({ state: "REVIEW", authorId: "dwight", assigneeId: "dwight" }), "QA", agent("jim"), { now: AT }).ok, true);
  assert.equal(transition(t, "QA", agent("kelly"), { now: AT }).code, "NOT_AUTHORIZED", "an agent outside the reviewer pair cannot sign");
});

test("no evidence, no progress; QA failures never reach the Sala de espera", () => {
  assert.equal(transition(task({ evidence: {} }), "REVIEW", agent("jim"), { now: AT }).code, "EVIDENCE_MISSING");
  assert.equal(transition(task({ evidence: { branch: "b", sha: "abc", description: "d" } }), "REVIEW", agent("jim"), { now: AT }).code, "EVIDENCE_MISSING");
  const qa = task({ state: "QA" });
  assert.equal(transition(qa, "WAITING_APPROVAL", agent("dwight"), { now: AT, evidence: codeEvidence(), qaResult: "FAIL" }).code, "QA_NOT_PASSED");
  assert.equal(transition(qa, "WAITING_APPROVAL", agent("dwight"), { now: AT, evidence: codeEvidence() }).code, "QA_NOT_PASSED");
  assert.equal(transition(qa, "WAITING_APPROVAL", agent("dwight"), { now: AT, evidence: { branch: "b" }, qaResult: "PASS" }).code, "EVIDENCE_MISSING");
  assert.equal(validateEvidence("code", codeEvidence({ status: "MAYBE" })).ok, false);
  assert.equal(validateEvidence("marketing", { channel: "linkedin", finalText: "texto" }, "review").ok, true);
  assert.equal(validateEvidence("marketing", { channel: "linkedin", finalText: "texto" }).ok, false);
});

test("owner override over a non-PASS QA result needs a written reason and is logged", () => {
  const waiting = task({ state: "WAITING_APPROVAL", qaResult: "BLOCKED", evidence: codeEvidence({ status: "BLOCKED" }) });
  assert.equal(transition(waiting, "APPROVED", OWNER, { now: AT }).code, "QA_OVERRIDE_REASON_REQUIRED");
  const ok = transition(waiting, "APPROVED", OWNER, { now: AT, overrideReason: "riesgo aceptado, ya probado a mano" });
  assert.equal(ok.ok, true);
  assert.match(ok.event.reason, /OWNER OVERRIDE/);
});

test("blocked tasks resume only where they stopped; reasons are mandatory", () => {
  const blocked = step(task({ state: "REVIEW" }), "BLOCKED", agent("erin"), { reason: "CI no corre" });
  assert.equal(blocked.previousState, "REVIEW");
  assert.equal(transition(blocked, "QA", agent("erin"), { now: AT }).code, "WRONG_RESUME_STATE");
  assert.equal(step(blocked, "REVIEW", agent("erin")).state, "REVIEW");
  assert.equal(transition(task(), "BLOCKED", agent("erin"), { now: AT }).code, "REASON_REQUIRED");
  assert.equal(transition(task({ state: "QA" }), "CHANGES_REQUESTED", agent("dwight"), { now: AT }).code, "REASON_REQUIRED");
  assert.equal(transition(task({ state: "BACKLOG" }), "CANCELLED", agent("erin"), { now: AT, reason: "duplicada" }).ok, true);
  assert.equal(transition(task({ state: "IN_PROGRESS" }), "CANCELLED", agent("erin"), { now: AT, reason: "x" }).code, "NOT_AUTHORIZED");
  assert.equal(transition(task(), "RELEASED", OWNER, { now: AT }).code, "ILLEGAL_TRANSITION");
  assert.equal(transition(task(), "REVIEW", null, { now: AT }).code, "NO_ACTOR");
});

test("denied attempts are audited and secrets never reach the log", () => {
  const denied = transition(task({ state: "WAITING_APPROVAL" }), "APPROVED", agent("jim"), { now: AT, reason: "token=ghp_abcdefghijklmnopqrstuvwxyz0123456789" });
  assert.equal(denied.ok, false);
  assert.equal(denied.event.result, "DENIED");
  assert.equal(denied.event.actorId, "jim");
  const text = redactSecrets("password=hunter2 Bearer abcdefghijklmnopqrstuvwxyz sk_live_abcdefghij12 eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.SflKxwRJSMeKKF2QT4fw");
  assert.equal(/hunter2|abcdefghijklmnopqrstuvwxyz|sk_live_|eyJhbGci/.test(text), false);
  const ok = step(task(), "REVIEW", agent("jim"), { artifact: "log con api_key=SECRETO123" });
  assert.equal(ok.state, "REVIEW");
  assert.equal(redactSecrets(null), null);
});

test("risk tiers: sensitive paths and money/publish actions are always tier 3", () => {
  assert.equal(classifyRisk({ kind: "operations", files: ["docs/office/ORGANIGRAMA.md"], additions: 10 }), 3, "office controls are never auto-approvable");
  assert.equal(classifyRisk({ kind: "code", files: ["supabase/migrations/1.sql"] }), 3);
  assert.equal(classifyRisk({ kind: "code", files: [".github/workflows/ci.yml"] }), 3);
  assert.equal(classifyRisk({ kind: "code", files: ["app/billing/page.tsx"] }), 3);
  assert.equal(classifyRisk({ kind: "marketing", actions: ["publish"] }), 3);
  assert.equal(classifyRisk({ kind: "finance", actions: ["spend"] }), 3);
  assert.equal(classifyRisk({ kind: "marketing", files: [] }), 2);
  assert.equal(classifyRisk({ kind: "code", files: ["docs/operations/NOTA.md"], additions: 20 }), 1);
  assert.equal(classifyRisk({ kind: "code", files: ["docs/operations/NOTA.md"], additions: 900 }), 2);
  assert.equal(classifyRisk({ kind: "code", files: ["lib/algo.ts"], additions: 5 }), 2);
});

test("tier-1 auto-advance is off by default and needs a signed policy, green CI and QA PASS", () => {
  const t1 = { riskTier: 1, qaResult: "PASS" };
  const off = evaluateTier1AutoAdvance(t1, { ciGreen: true });
  assert.equal(off.eligible, false);
  const signed = { ...OFFICE_CONFIG, autoAdvanceTier1: true, ownerSignedPolicy: true };
  assert.equal(evaluateTier1AutoAdvance(t1, { ciGreen: true, config: signed }).eligible, true);
  assert.equal(evaluateTier1AutoAdvance(t1, { ciGreen: undefined, config: signed }).eligible, false, "unknown CI is not green");
  assert.equal(evaluateTier1AutoAdvance({ ...t1, riskTier: 2 }, { ciGreen: true, config: signed }).eligible, false);
  const waiting = task({ state: "WAITING_APPROVAL", riskTier: 1, qaResult: "PASS", evidence: codeEvidence() });
  assert.equal(transition(waiting, "APPROVED", { kind: "system", id: "policy" }, { now: AT, ciGreen: true }).code, "AUTO_APPROVAL_NOT_ALLOWED");
  assert.equal(transition(waiting, "APPROVED", { kind: "system", id: "policy" }, { now: AT, ciGreen: true, config: signed }).ok, true);
  assert.equal(transition(waiting, "RELEASED", { kind: "system", id: "policy" }, { now: AT, config: signed }).code, "ILLEGAL_TRANSITION");
});

test("schedules cannot be activated without budget cap, interval, signed policy and working CI", () => {
  assert.throws(() => assertCanSchedule(), /monthlyBudgetCapUsd.*checkIntervalMinutes.*ownerSignedPolicy.*ciVerified/);
  assert.equal(OFFICE_CONFIG.schedulesActive, false);
  assert.equal(assertCanSchedule({ monthlyBudgetCapUsd: 50, checkIntervalMinutes: 30, ownerSignedPolicy: true, ciVerified: true }), true);
  assert.throws(() => assertCanSchedule({ monthlyBudgetCapUsd: 50, checkIntervalMinutes: 7, ownerSignedPolicy: true, ciVerified: true }), /checkIntervalMinutes/);
});

test("progress is never invented", () => {
  assert.equal(formatProgress({ current: 5, total: 10 }), "NO MEDIDO");
  assert.equal(formatProgress({ current: 5, total: 10, baselineValidated: true }), "50%");
  assert.equal(formatProgress({ current: 5, total: 0, baselineValidated: true }), "NO MEDIDO");
  assert.equal(formatProgress(), "NO MEDIDO");
});

test("office clock follows America/Mexico_City: weekdays 09-18 without the 13-14 break", () => {
  assert.equal(isOfficeHours(new Date("2026-10-26T15:00:00Z")), true, "Mon 09:00 local");
  assert.equal(isOfficeHours(new Date("2026-10-26T14:55:00Z")), false, "Mon 08:55 local");
  assert.equal(isOfficeHours(new Date("2026-10-26T19:30:00Z")), false, "Mon 13:30 local is the break");
  assert.equal(isOfficeHours(new Date("2026-10-26T23:59:00Z")), true, "Mon 17:59 local");
  assert.equal(isOfficeHours(new Date("2026-10-27T00:00:00Z")), false, "Mon 18:00 local");
  assert.equal(isOfficeHours(new Date("2026-10-25T16:00:00Z")), false, "Sunday");
  assert.equal(officeMinutesBetween("2026-10-26T15:00:00Z", "2026-10-26T21:00:00Z"), 300);
});

test("stale tasks and missed heartbeats only count office time", () => {
  const now = new Date("2026-10-26T21:00:00Z");
  const stale = staleTasks([
    { id: "a", state: "IN_PROGRESS", stateSince: "2026-10-26T15:00:00Z" },
    { id: "b", state: "IN_PROGRESS", stateSince: "2026-10-26T20:30:00Z" },
    { id: "c", state: "BACKLOG", stateSince: "2026-10-20T15:00:00Z" },
  ], now);
  assert.deepEqual(stale.map((s) => s.id), ["a"]);
  assert.equal(staleTasks([{ id: "w", state: "WAITING_APPROVAL", stateSince: "2026-10-23T23:00:00Z" }], new Date("2026-10-26T15:30:00Z")).length, 0, "the weekend does not count");

  const recent = Object.fromEntries(["erin", "jim", "oscar", "dwight", "darryl", "kelly"].map((id) => [id, "2026-10-26T20:30:00Z"]));
  assert.deepEqual(missedHeartbeats(recent, now, 60), []);
  assert.deepEqual(missedHeartbeats({ ...recent, oscar: undefined }, now, 60), ["oscar"]);
  assert.deepEqual(missedHeartbeats({}, new Date("2026-10-25T16:00:00Z"), 60), [], "silent outside office hours");
  assert.equal(missedHeartbeats({}, now, 60).length, 6, "only the 6 active agents are watched");
});

test("new agents start supervised; repeated rework keeps them supervised", () => {
  assert.deepEqual(autonomyLevel(["ACCEPTED", "ACCEPTED"]), { level: "supervised", reworkRate: "NO MEDIDO", sample: 2 });
  assert.equal(autonomyLevel(Array(6).fill("ACCEPTED")).level, "normal");
  assert.equal(autonomyLevel(["ACCEPTED", "REJECTED", "CHANGES_REQUESTED", "ACCEPTED", "REJECTED"]).level, "supervised");
});

test("queue cap stops production when the owner's waiting room is full", () => {
  const waiting = Array.from({ length: 10 }, (_, i) => ({ id: String(i), state: "WAITING_APPROVAL" }));
  assert.equal(queueStatus(waiting).full, true);
  assert.equal(queueStatus(waiting.slice(1)).full, false);
});

// ───────── Owner delegation to Michael (owner decision 2026-10-27) ─────────
const DELEGATION = Object.freeze({
  id: 7, delegateId: "michael", signedByOwner: true, signedAt: "2026-10-27T15:00:00.000Z",
  expiresAt: "2026-11-10T15:00:00.000Z", maxTier: 3, requireCi: true,
});
const MICHAEL = agent(DELEGATE_ID);
const waiting = (over = {}) => task({
  state: "WAITING_APPROVAL", riskTier: 3, qaResult: "PASS",
  evidence: { ...codeEvidence(), files: ["app/billing/page.tsx"], ci: { status: "success", sha: SHA, by: "darryl" } }, ...over,
});

const MERGE = "c".repeat(40);
test("a signed delegation lets Michael approve, authorize and merge a tier-3 task; deploying waits for the owner's order", () => {
  assert.equal(can("michael", "merge:main"), false, "the roster itself still grants nothing forbidden");
  let t = step(waiting(), "APPROVED", MICHAEL, { delegation: DELEGATION });
  assert.equal(t.approvalEventId !== null, true);
  t = step(t, "READY_FOR_RELEASE", MICHAEL, { delegation: DELEGATION, releaseAuthorizationId: "rel-1", mergeSha: MERGE });
  assert.equal(t.mergeSha, MERGE);
  assert.equal(transition(t, "RELEASED", MICHAEL, { now: AT, delegation: DELEGATION }).code, "DELEGATE_DEPLOY_NEEDS_OWNER_ORDER");
  const done = transition(t, "RELEASED", MICHAEL, { now: AT, delegation: DELEGATION, releaseOrderId: "orden-isaac-1" });
  assert.equal(done.ok, true);
  assert.match(done.event.reason, /DELEGATED by owner \(delegation 7\)/);
  const approve = transition(waiting(), "APPROVED", MICHAEL, { now: AT, delegation: DELEGATION });
  assert.equal(approve.event.approvalState, "APPROVED_BY_DELEGATE");
});

test("without a delegation, or as anyone but the delegate, the owner's states stay owner-only", () => {
  assert.equal(transition(waiting(), "APPROVED", MICHAEL, { now: AT }).code, "OWNER_ONLY");
  assert.equal(transition(waiting(), "APPROVED", agent("jim"), { now: AT, delegation: DELEGATION }).code, "DELEGATION_INVALID");
  assert.equal(transition(waiting(), "APPROVED", agent("dwight"), { now: AT, delegation: DELEGATION }).code, "DELEGATION_INVALID");
});

test("delegation must be signed, unexpired, unrevoked and short-lived", () => {
  const deny = (d) => transition(waiting(), "APPROVED", MICHAEL, { now: AT, delegation: d }).code;
  assert.equal(deny({ ...DELEGATION, signedByOwner: false }), "DELEGATION_INVALID");
  assert.equal(deny({ ...DELEGATION, revokedAt: "2026-10-27T15:30:00.000Z" }), "DELEGATION_INVALID");
  assert.equal(deny({ ...DELEGATION, expiresAt: "2026-10-27T15:59:00.000Z" }), "DELEGATION_INVALID");
  assert.equal(deny({ ...DELEGATION, expiresAt: "2027-06-01T00:00:00.000Z" }), "DELEGATION_INVALID", "more than 90 days must be re-signed");
  assert.equal(deny({ ...DELEGATION, delegateId: "jim" }), "DELEGATION_INVALID");
  assert.equal(deny(undefined), "OWNER_ONLY");
});

test("a delegate never signs its own work, never overrides QA, and never needs the owner's override path", () => {
  assert.equal(transition(waiting({ authorId: "michael", assigneeId: "michael" }), "APPROVED", MICHAEL, { now: AT, delegation: DELEGATION }).code, "DELEGATE_SELF_APPROVAL");
  for (const qaResult of ["FAIL", "BLOCKED", null]) {
    const r = transition(waiting({ qaResult }), "APPROVED", MICHAEL, { now: AT, delegation: DELEGATION, overrideReason: "urgente" });
    assert.equal(r.code, "DELEGATE_QA_NOT_PASS");
  }
  assert.equal(transition(waiting({ qaResult: "FAIL" }), "APPROVED", OWNER, { now: AT, overrideReason: "lo asumo" }).ok, true, "the owner can still override");
});

test("code needs independent CI evidence for the exact commit; the owner can waive it only by signing requireCi=false", () => {
  const noCi = (ci) => waiting({ evidence: { ...codeEvidence(), files: ["app/page.tsx"], ci } });
  for (const ci of [undefined, { status: "failure", sha: SHA }, { status: "success", sha: "b".repeat(40) }, { status: "pending", sha: SHA }]) {
    assert.equal(transition(noCi(ci), "APPROVED", MICHAEL, { now: AT, delegation: DELEGATION }).code, "DELEGATE_CI_REQUIRED");
  }
  assert.equal(transition(noCi(undefined), "APPROVED", MICHAEL, { now: AT, delegation: { ...DELEGATION, requireCi: false } }).ok, true);
  assert.equal(ciEvidenceGreen({ sha: SHA, ci: { status: "success", sha: SHA } }), true);
  assert.equal(ciEvidenceGreen({ sha: SHA }), false);
  const marketing = task({ kind: "marketing", state: "WAITING_APPROVAL", riskTier: 2, qaResult: "PASS", evidence: {} });
  assert.equal(transition(marketing, "APPROVED", MICHAEL, { now: AT, delegation: DELEGATION }).ok, true, "CI applies to code only");
});

test("the office's own controls, its migrations and the CI workflows are signed by the owner only", () => {
  for (const files of [["lib/office-agents.mjs"], ["docs/office/ORGANIGRAMA.md"], ["tests/office-agents.test.mjs"], ["supabase/migrations/20261101_office_x.sql"], [".github/workflows/ci.yml"], ["app/page.tsx", "lib/office-agents.d.mts"]]) {
    const t = waiting({ evidence: { ...codeEvidence(), files, ci: { status: "success", sha: SHA } } });
    assert.equal(transition(t, "APPROVED", MICHAEL, { now: AT, delegation: DELEGATION }).code, "DELEGATE_CONTROLS_OWNER_ONLY", files.join());
    assert.equal(transition(t, "APPROVED", OWNER, { now: AT, overrideReason: "x" }).ok, true);
  }
  const noFiles = waiting({ evidence: { ...codeEvidence(), ci: { status: "success", sha: SHA } } });
  assert.equal(transition(noFiles, "APPROVED", MICHAEL, { now: AT, delegation: DELEGATION }).code, "DELEGATE_FILES_REQUIRED");
  assert.equal(touchesOfficeControls(["app/page.tsx", "README.md"]), false);
});

test("the delegated tier is a ceiling the owner can lower", () => {
  const d2 = { ...DELEGATION, maxTier: 2 };
  assert.equal(transition(waiting({ riskTier: 3 }), "APPROVED", MICHAEL, { now: AT, delegation: d2 }).code, "DELEGATE_TIER_EXCEEDED");
  assert.equal(transition(waiting({ riskTier: 2 }), "APPROVED", MICHAEL, { now: AT, delegation: d2 }).ok, true);
  assert.equal(transition(waiting({ riskTier: undefined }), "APPROVED", MICHAEL, { now: AT, delegation: DELEGATION }).code, "DELEGATE_TIER_UNKNOWN");
  assert.equal(delegateGuard(waiting(), "APPROVED", MICHAEL, DELEGATION, { now: AT }), null);
});

test("release authorization stays separate from approval even for the delegate", () => {
  const approved = step(waiting(), "APPROVED", MICHAEL, { delegation: DELEGATION });
  assert.equal(transition(approved, "READY_FOR_RELEASE", MICHAEL, { now: AT, delegation: DELEGATION, mergeSha: MERGE }).code, "RELEASE_AUTHORIZATION_REQUIRED");
  assert.equal(transition(approved, "READY_FOR_RELEASE", MICHAEL, { now: AT, delegation: DELEGATION, releaseAuthorizationId: approved.approvalEventId, mergeSha: MERGE }).code, "RELEASE_AUTHORIZATION_REUSED");
});

test("the delegate merges but never deploys on its own: the merge must be recorded and the deploy needs the owner's order", () => {
  const approved = step(waiting(), "APPROVED", MICHAEL, { delegation: DELEGATION });
  for (const bad of [undefined, "abc", "z".repeat(40)]) {
    assert.equal(transition(approved, "READY_FOR_RELEASE", MICHAEL, { now: AT, delegation: DELEGATION, releaseAuthorizationId: "rel-1", mergeSha: bad }).code, "DELEGATE_MERGE_NOT_RECORDED");
  }
  const merged = step(approved, "READY_FOR_RELEASE", MICHAEL, { delegation: DELEGATION, releaseAuthorizationId: "rel-1", mergeSha: MERGE });
  assert.equal(transition(merged, "RELEASED", MICHAEL, { now: AT, delegation: DELEGATION }).code, "DELEGATE_DEPLOY_NEEDS_OWNER_ORDER");
  assert.equal(transition(merged, "RELEASED", MICHAEL, { now: AT, delegation: DELEGATION, releaseOrderId: "  " }).code, "DELEGATE_DEPLOY_NEEDS_OWNER_ORDER");
  assert.equal(transition(merged, "RELEASED", OWNER, { now: AT }).ok, true, "the owner can always deploy");
  assert.equal(transition(merged, "RELEASED", agent("jim"), { now: AT, delegation: DELEGATION, releaseOrderId: "x" }).code, "DELEGATION_INVALID");
});

test("the Zona de abordaje report lists approved and merged-but-not-deployed work, riskiest and oldest first", () => {
  const t = (id, state, riskTier, since, extra = {}) => task({ id, title: `Tarea ${id}`, state, riskTier, stateSince: since, evidence: { sha: SHA }, ...extra });
  const r = boardingZoneReport([
    t("a", "APPROVED", 2, "2026-10-26T16:00:00.000Z"), t("b", "READY_FOR_RELEASE", 3, "2026-10-26T17:00:00.000Z", { mergeSha: MERGE }),
    t("c", "WAITING_APPROVAL", 3, AT), t("d", "RELEASED", 1, AT), t("e", "APPROVED", 3, "2026-10-26T15:00:00.000Z"),
  ], new Date("2026-10-27T16:00:00.000Z"));
  assert.deepEqual(r.rows.map((x) => x.id), ["e", "b", "a"]);
  assert.equal(r.approvedPendingMerge, 2);
  assert.equal(r.mergedWaitingDeploy, 1);
  assert.equal(r.rows[1].mergeSha, MERGE);
  assert.match(r.deployPolicy, /propietario/);
  assert.equal(boardingZoneReport([]).total, 0);
  assert.equal(boardingZoneReport([t("z", "APPROVED", 1, undefined)]).rows[0].waitingOfficeMinutes, "NO MEDIDO");
});

const delegateGuardSource = readFileSync(new URL("../lib/office-agents.mjs", import.meta.url), "utf8");

// The database draft must say exactly what the code says; drift fails the suite.
const sql = readFileSync(new URL("../docs/office/draft-migrations/20261027000000_office_agents_base.sql", import.meta.url), "utf8");

test("SQL draft mirrors the states, forbidden permissions and transitions in code", () => {
  const states = /state text not null default 'BACKLOG'\s+check \(state in \(([^)]*)\)\)/.exec(sql)?.[1].match(/'([A-Z_]+)'/g)?.map((s) => s.slice(1, -1));
  assert.deepEqual(states, [...TASK_STATES]);
  const forbidden = /office_agents_no_forbidden_permissions[\s\S]*?array\[([^\]]*)\]/.exec(sql)?.[1].match(/'([a-z_:]+)'/g)?.map((s) => s.slice(1, -1));
  assert.deepEqual([...forbidden].sort(), [...FORBIDDEN_FOR_AGENTS].sort());
  const block = /-- BEGIN GENERATED TRANSITIONS([\s\S]*?)-- END GENERATED TRANSITIONS/.exec(sql)?.[1] ?? "";
  const rows = [...block.matchAll(/\('([A-Z_]+)',\s*'([A-Z_]+)',\s*'([a-z]+)'\)/g)].map((m) => `${m[1]}>${m[2]}:${m[3]}`);
  assert.deepEqual(rows.sort(), TRANSITIONS.map((e) => `${e.from}>${e.to}:${e.role}`).sort());
});

test("SQL draft seeds the same 17 agents, permissions and reviewers as the roster", () => {
  const block = /-- BEGIN GENERATED AGENTS[^\n]*\n([\s\S]*?)-- END GENERATED AGENTS/.exec(sql)?.[1] ?? "";
  const list = (s) => (s.match(/'([^']+)'/g) ?? []).map((x) => x.slice(1, -1));
  const rows = [...block.matchAll(/^\s*\('([a-z_]+)',\s*'[^']*',\s*'[^']*',\s*'(core|bench)',\s*(true|false),\s*'(light|strong)',\s*array\[([^\]]*)\]::text\[\],\s*(?:array\[([^\]]*)\]::text\[\]|'\{\}'::text\[\])\)/gm)];
  assert.equal(rows.length, Object.keys(ROSTER).length);
  for (const [, id, tier, active, model, perms, reviewers] of rows) {
    const a = ROSTER[id];
    assert.ok(a, `${id} is not in the roster`);
    assert.equal(tier, a.tier);
    assert.equal(active === "true", a.active);
    assert.equal(model, a.modelTier);
    assert.deepEqual(list(perms ?? ""), [...a.permissions], `${id} permissions drifted`);
    assert.deepEqual(list(reviewers ?? ""), [...a.reviewers], `${id} reviewers drifted`);
  }
});

test("SQL draft stays a draft: append-only audit, no direct writes, no production switches", () => {
  assert.match(sql, /DRAFT — NOT APPLIED/);
  assert.match(sql, /office_task_events_immutable/);
  assert.match(sql, /revoke (insert, update, delete|all) on .*office_tasks.* from (anon, authenticated|authenticated, anon|public)/is);
  assert.match(sql, /security definer/i);
  assert.equal(/\bservice_role\b/i.test(sql.replace(/--.*$/gm, "")), false, "no function or policy may depend on a shared service key");
});

test("SQL draft encodes the same delegation gates as the code: owner-signed, short-lived, append-only, no CI from the author", () => {
  assert.match(sql, /create table if not exists public\.office_delegations/);
  assert.match(sql, /delegate_id text not null check \(delegate_id = 'michael'\)/);
  assert.match(sql, /expires_at <= signed_at \+ interval '90 days'/);
  assert.match(sql, /only the owner signs a delegation/);
  assert.match(sql, /only the owner revokes a delegation/);
  assert.match(sql, /office_delegations are append-only/);
  assert.match(sql, /evidence \|\| \(coalesce\(p_evidence, '\{\}'::jsonb\) - 'ci'\)/, "an author cannot inject CI evidence");
  for (const code of ["DELEGATION_INVALID", "DELEGATE_SELF_APPROVAL", "DELEGATE_TIER_EXCEEDED", "DELEGATE_FILES_REQUIRED", "DELEGATE_CONTROLS_OWNER_ONLY", "DELEGATE_QA_NOT_PASS", "DELEGATE_CI_REQUIRED", "DELEGATE_MERGE_NOT_RECORDED", "DELEGATE_DEPLOY_NEEDS_OWNER_ORDER"]) {
    assert.ok(sql.includes(code), `${code} is missing from the SQL guard`);
    assert.ok(delegateGuardSource.includes(code), `${code} is missing from the JS guard`);
  }
  for (const frag of ["^(lib|tests|docs)/office", "^supabase/.*office", "^\\.github/workflows/"]) assert.ok(sql.includes(frag), `control path ${frag} drifted`);
  assert.equal(/\bservice_role\b/i.test(sql.replace(/--.*$/gm, "")), false);
  assert.match(sql, /office_order_release[\s\S]*?only the owner orders a deploy/);
  assert.match(sql, /create or replace view public\.office_boarding_zone with \(security_invoker = true\)/);
});
