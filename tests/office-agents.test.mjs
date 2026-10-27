import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ROSTER, TASK_STATES, TRANSITIONS, FORBIDDEN_FOR_AGENTS, OFFICE_CONFIG, can, transition, validateEvidence,
  classifyRisk, evaluateTier1AutoAdvance, assertCanSchedule, formatProgress, redactSecrets, queueStatus,
  isOfficeHours, officeMinutesBetween, staleTasks, missedHeartbeats, autonomyLevel,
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
