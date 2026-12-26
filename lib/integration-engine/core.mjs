import { invokeBoundedAction } from "./action-timeout.mjs";

/**
 * Frente 7: event-driven automation core. No DB, identity, billing, email or network assumptions.
 * Storage operations must be atomic in production adapters; MemoryStore is only for tests/dev.
 * Delivery is at-least-once: connector handlers MUST use the supplied idempotencyKey.
 */
export class IntegrationError extends Error {
  constructor(code, message) { super(message); this.name = "IntegrationError"; this.code = code; }
}

const ID = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const RUN_ID = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{2,256}$/;
const TYPE = /^[a-z][a-z0-9_.-]{0,127}$/;
const BLOCKED = new Set(["__proto__", "prototype", "constructor"]);
const fail = (code, reason) => { throw new IntegrationError(code, reason); };
const validId = (value, field) => {
  if (typeof value !== "string" || !ID.test(value)) fail("INVALID_INPUT", field + " is invalid");
  return value;
};
const validType = (value) => {
  if (typeof value !== "string" || !TYPE.test(value)) fail("INVALID_INPUT", "event type is invalid");
  return value;
};
const plainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const serializable = (value, sizeLimit = 32768) => {
  if (!plainObject(value)) fail("INVALID_INPUT", "payload must be an object");
  // JSON.stringify silently drops undefined/functions and converts NaN,
  // Infinity and class instances into other values. Validate the original
  // tree before encoding so those coercions cannot alter workflow policy or
  // event semantics. HTTP JSON callers are unaffected.
  const seen = new WeakSet();
  const check = (item, depth = 0) => {
    if (depth > 20) fail("INVALID_INPUT", "payload nesting exceeds limit");
    if (item === null || typeof item === "string" || typeof item === "boolean") return;
    if (typeof item === "number") {
      if (!Number.isFinite(item)) fail("INVALID_INPUT", "nonfinite JSON number");
      return;
    }
    if (typeof item !== "object" || (!Array.isArray(item) && !plainObject(item))) {
      fail("INVALID_INPUT", "payload must contain plain JSON values");
    }
    if (seen.has(item)) fail("INVALID_INPUT", "shared or circular JSON value");
    seen.add(item);
    for (const [key, child] of Object.entries(item)) {
      if (BLOCKED.has(key)) fail("INVALID_INPUT", "unsafe property");
      check(child, depth + 1);
    }
    seen.delete(item);
  };
  check(value);
  let encoded;
  try { encoded = JSON.stringify(value); } catch { fail("INVALID_INPUT", "payload must be JSON serializable"); }
  if (!encoded || encoded.length > sizeLimit) fail("INVALID_INPUT", "payload exceeds size limit");
  const parsed = JSON.parse(encoded);
  const inspect = (item, depth = 0) => {
    if (depth > 20) fail("INVALID_INPUT", "payload nesting exceeds limit");
    if (item && typeof item === "object") {
      for (const [key, child] of Object.entries(item)) {
        if (BLOCKED.has(key)) fail("INVALID_INPUT", "unsafe property");
        inspect(child, depth + 1);
      }
    }
  };
  inspect(parsed);
  return parsed;
};
const readPath = (payload, field) => {
  if (typeof field !== "string" || !/^payload(?:\.[a-zA-Z_][a-zA-Z0-9_]*){1,8}$/.test(field)) {
    fail("INVALID_INPUT", "invalid condition path");
  }
  const parts = field.split(".").slice(1);
  if (parts.some(part => BLOCKED.has(part))) fail("INVALID_INPUT", "unsafe condition path");
  let current = payload;
  for (const part of parts) {
    if (current == null || !Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = current[part];
  }
  return current;
};

const validComparisonScalar = value =>
  value === null || typeof value === "boolean" ||
  (typeof value === "string" && value.length <= 512) ||
  (typeof value === "number" && Number.isFinite(value));

export function matchesConditions(conditions, payload) {
  if (!Array.isArray(conditions) || conditions.length > 16) fail("INVALID_INPUT", "invalid conditions");
  // Evaluate every condition so invalid later entries cannot be hidden by
  // a legitimate early mismatch (Array.every short-circuits validation).
  const results = conditions.map(condition => {
    if (!plainObject(condition) || !["eq", "neq", "in", "exists"].includes(condition.op)) {
      fail("INVALID_INPUT", "invalid condition operator");
    }
    const actual = readPath(payload, condition.field);
    if (condition.op === "exists") {
      if (typeof condition.value !== "boolean") fail("INVALID_INPUT", "exists needs a boolean");
      return (actual !== undefined) === condition.value;
    }
    if (condition.op === "in") {
      if (!Array.isArray(condition.value) || condition.value.length > 25 ||
          condition.value.some(value => !validComparisonScalar(value))) {
        fail("INVALID_INPUT", "in must use bounded scalar values");
      }
      return condition.value.some(value => value === actual);
    }
    if (!validComparisonScalar(condition.value)) {
      fail("INVALID_INPUT", "comparison must use a bounded scalar");
    }
    return condition.op === "eq" ? actual === condition.value : actual !== condition.value;
  });
  return results.every(Boolean);
}

function normalizeWorkflow(input, handlers) {
  if (!plainObject(input)) fail("INVALID_INPUT", "invalid workflow");
  const tenantId = validId(input.tenantId, "tenantId");
  const id = validId(input.id, "workflow id");
  const eventType = validType(input.trigger?.eventType);
  const version = input.trigger?.version ?? 1;
  if (!Number.isSafeInteger(version) || version < 1 || version > 1000) fail("INVALID_INPUT", "invalid trigger version");
  if (typeof input.enabled !== "boolean") fail("INVALID_INPUT", "enabled must be boolean");
  if (!plainObject(input.action)) fail("INVALID_INPUT", "invalid action");
  const handler = validId(input.action.handler, "handler");
  if (!handlers.has(handler)) fail("UNREGISTERED_ACTION", "unregistered action");
  const maxAttempts = input.maxAttempts ?? 4;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) fail("INVALID_INPUT", "invalid maxAttempts");
  // Validate workflow conditions as bounded, plain JSON before cloning or
  // persisting. Previously an "in" array could contain arbitrary nested
  // objects and huge strings despite the 16/25-item count limits.
  // Validate the original values BEFORE JSON serialization: JSON.stringify
  // silently turns NaN and infinities into null, which could change the
  // meaning of a user-authored filter while appearing valid afterward.
  matchesConditions(input.conditions ?? [], {});
  const conditions = serializable({ conditions: input.conditions ?? [] }, 8192).conditions;
  matchesConditions(conditions, {});
  const configuration = serializable(input.action.configuration ?? {}, 8192);
  // Workflows may store only opaque references (e.g. secretRef), never raw keys.
  // Nested credential fields are denied even when passed through mock handlers.
  const rawSecrets = new Set(["secret","token","accesstoken","refreshtoken",
    "apikey","password","clientsecret","authorization","credential","privatekey"]);
  const inspectConfiguration = value => {
    if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (rawSecrets.has(key.toLowerCase().replace(/[^a-z]/g,""))) {
          fail("SECRET_IN_WORKFLOW", "workflow must use opaque credential references");
        }
        inspectConfiguration(child);
      }
    }
  };
  inspectConfiguration(configuration);
  return { id, tenantId, enabled: input.enabled, trigger: { eventType, version },
    conditions: structuredClone(conditions), action: { handler, configuration }, maxAttempts };
}

export function createMemoryIntegrationStore() {
  const workflows = new Map(), events = new Map(), runs = new Map(), rates = new Map();
  let leaseSequence = 0;
  const key = (tenant, id) => tenant + ":" + id;
  return {
    async saveWorkflow(item) { workflows.set(key(item.tenantId, item.id), structuredClone(item)); },
    async workflowsFor(tenantId, type) {
      return [...workflows.values()].filter(w => w.tenantId === tenantId && w.enabled && w.trigger.eventType === type)
        .map(w => structuredClone(w));
    },
    // Production store MUST enforce unique (tenantId,eventId) and rate limit within one transaction.
    async ingest(event, selected, now, maxEvents, windowMs) {
      const eventKey = key(event.tenantId, event.id);
      if (events.has(eventKey)) return { accepted: false, runIds: [] };
      const prior = (rates.get(event.tenantId) ?? []).filter(t => t > now - windowMs);
      if (prior.length >= maxEvents) fail("RATE_LIMITED", "tenant event limit exceeded");
      const runIds = selected.map(w => w.id + ":" + event.id);
      if (runIds.some(id => runs.has(key(event.tenantId, id)))) fail("RUN_CONFLICT", "run id already exists");
      for (const [index, workflow] of selected.entries()) {
        const id = runIds[index];
        const runKey = key(event.tenantId, id);
        runs.set(runKey, { id, tenantId: event.tenantId, workflowId: workflow.id,
          event: structuredClone(event), action: structuredClone(workflow.action), maxAttempts: workflow.maxAttempts,
          attempts: 0, status: "queued", nextAt: now, leaseUntil: null, leaseId: null, lastError: null,
          history: [{ type: "enqueued", at: now }] });
      }
      events.set(eventKey, structuredClone(event));
      rates.set(event.tenantId, [...prior, now]);
      return { accepted: true, runIds };
    },
    async claimDue(tenantId, now, batchSize, leaseMs, excludeRunIds = []) {
      const skipped = new Set(excludeRunIds);
      const results = [];
      for (const run of runs.values()) {
        if (run.tenantId !== tenantId || results.length >= batchSize || skipped.has(run.id)) continue;
        const due = run.status === "queued" && run.nextAt <= now;
        const expired = run.status === "running" && run.leaseUntil <= now;
        if (!due && !expired) continue;
        if (run.attempts >= run.maxAttempts) {
          run.status = "dead"; run.lastError = "LEASE_EXPIRED";
          run.leaseUntil = null; run.leaseId = null;
          run.history.push({ type: "dead", at: now, attempt: run.attempts, errorCode: "LEASE_EXPIRED" });
          continue;
        }
        run.attempts++; run.status = "running"; run.leaseUntil = now + leaseMs;
        run.leaseId = ++leaseSequence;
        run.history.push({ type: expired ? "lease_recovered" : "started", at: now, attempt: run.attempts });
        results.push(structuredClone(run));
      }
      return results;
    },
    async settle(tenantId, runId, leaseId, outcome, now) {
      const run = runs.get(key(tenantId, runId));
      if (!run || run.status !== "running" || run.leaseId !== leaseId || run.leaseUntil <= now) return false;
      if (outcome.ok) {
        run.status = "succeeded"; run.lastError = null; run.leaseUntil = null;
      } else {
        run.lastError = String(outcome.error).slice(0, 64);
        run.status = !outcome.retryable || run.attempts >= run.maxAttempts ? "dead" : "queued";
        run.nextAt = now + (outcome.delayMs ?? 0); run.leaseUntil = null;
      }
      run.history.push({ type: run.status, at: now, attempt: run.attempts,
        errorCode: run.lastError });
      return true;
    },
    async listRuns(tenantId) { return [...runs.values()].filter(r => r.tenantId === tenantId).map(r => structuredClone(r)); },
    async retryDead(tenantId, runId, now) {
      const run = runs.get(key(tenantId, runId));
      if (!run || run.status !== "dead") return false;
      run.status = "queued"; run.attempts = 0; run.nextAt = now; run.lastError = null; run.leaseId = null;
      run.history.push({ type: "manual_retry", at: now });
      return true;
    },
  };
}

export function createIntegrationEngine({ store, authorize, handlers, clock = () => Date.now(),
  maxEventsPerMinute = 120, leaseMs = 30000, baseDelayMs = 1000, maxDelayMs = 60000,
  eventContracts = null, actionTimeoutMs = Math.min(20000, Math.floor(leaseMs * 0.75)) } = {}) {
  if (!store || typeof authorize !== "function" || !plainObject(handlers) || !Object.keys(handlers).length) {
    fail("INVALID_CONFIG", "store, authorizer and handlers are required");
  }
  if (eventContracts !== null && typeof eventContracts.validateEvent !== "function") {
    fail("INVALID_CONFIG", "invalid event contract registry");
  }
  const actions = new Map(Object.entries(handlers));
  if ([...actions.values()].some(fn => typeof fn !== "function")) fail("INVALID_CONFIG", "handlers must be functions");
  if (![maxEventsPerMinute, leaseMs, baseDelayMs, maxDelayMs].every(x => Number.isSafeInteger(x) && x > 0) ||
      !Number.isSafeInteger(actionTimeoutMs) || actionTimeoutMs < 50 ||
      actionTimeoutMs >= leaseMs || actionTimeoutMs > 120000) {
    fail("INVALID_CONFIG", "invalid limits");
  }
  async function permit(actor, tenantId, permission) {
    validId(tenantId, "tenantId");
    if (!actor || actor.tenantId !== tenantId ||
        (await authorize({ actor, tenantId, permission })) !== true) {
      fail("FORBIDDEN", "access denied");
    }
  }
  return {
    async upsertWorkflow(input, actor) {
      const item = normalizeWorkflow(input, actions);
      await permit(actor, item.tenantId, "integrations:manage");
      await store.saveWorkflow(item);
      return { id: item.id, tenantId: item.tenantId };
    },
    async publish(input, actor) {
      if (!plainObject(input)) fail("INVALID_INPUT", "invalid event");
      const tenantId = validId(input.tenantId, "tenantId");
      await permit(actor, tenantId, "integrations:publish");
      const version = input.version ?? 1;
      if (!Number.isSafeInteger(version) || version < 1 || version > 1000) fail("INVALID_INPUT", "invalid event version");
      const event = { id: validId(input.id, "event id"), tenantId, type: validType(input.type), version,
        occurredAt: input.occurredAt ?? new Date(clock()).toISOString(), payload: serializable(input.payload) };
      if (typeof event.occurredAt !== "string" || !Number.isFinite(Date.parse(event.occurredAt))) fail("INVALID_INPUT", "invalid occurredAt");
      if (eventContracts) await eventContracts.validateEvent(event);
      const candidates = await store.workflowsFor(tenantId, event.type);
      const selected = candidates.filter(w => (w.trigger.version ?? 1) === version &&
        matchesConditions(w.conditions, event.payload));
      return store.ingest(event, selected, clock(), maxEventsPerMinute, 60000);
    },
    async processDue({ tenantId, actor, batchSize = 10, signal, deadlineAtMs } = {}) {
      await permit(actor, tenantId, "integrations:execute");
      if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 50) fail("INVALID_INPUT", "invalid batch size");
      if (signal?.aborted) fail("ACTION_CANCELLED", "worker cancellation requested");
      if (deadlineAtMs !== undefined &&
          (!Number.isSafeInteger(deadlineAtMs) || deadlineAtMs < 0)) {
        fail("INVALID_INPUT", "invalid worker deadline");
      }
      if (deadlineAtMs !== undefined && Date.now() >= deadlineAtMs) return [];
      const output = [];
      const processedRunIds = new Set();
      // Claim only ONE run immediately before executing it. Preclaiming the
      // entire batch and executing sequentially can expire all later leases
      // while the first handler is still running, creating duplicate actions.
      // The per-call batchSize remains an upper bound, not a prefetch count.
      for (let index = 0; index < batchSize; index++) {
        if (signal?.aborted) break;
        const availableBeforeClaim = deadlineAtMs === undefined ? actionTimeoutMs :
          Math.min(actionTimeoutMs, deadlineAtMs - Date.now() - 25);
        if (availableBeforeClaim < 50) break;
        const claimStartedAt = Date.now();
        const claimed = await store.claimDue(tenantId, clock(), 1, leaseMs, [...processedRunIds]);
        if (!Array.isArray(claimed) || claimed.length > 1) {
          fail("STORE_PROTOCOL", "claim must return up to one execution");
        }
        if (claimed.length === 0) break;
        const [run] = claimed;
        // DB checkout, row locks and transport can consume the lease budget.
        // Recompute AFTER the round-trip; never start an expired action.
        const remainingMs = Math.min(actionTimeoutMs,
          leaseMs - (Date.now() - claimStartedAt) - 25,
          deadlineAtMs === undefined ? actionTimeoutMs : deadlineAtMs - Date.now() - 25);
        if (remainingMs < 50 || signal?.aborted) break;
        if (!run || typeof run.id !== "string" || processedRunIds.has(run.id)) {
          fail("STORE_PROTOCOL", "duplicate or invalid claimed execution");
        }
        // Exclusion is applied in storage before claiming a new lease.
        processedRunIds.add(run.id);
        let outcome;
        try {
          const fn = actions.get(run.action.handler);
          if (!fn) fail("UNREGISTERED_ACTION", "action was removed");
          await invokeBoundedAction(fn, { tenantId, workflowId: run.workflowId, runId: run.id,
            idempotencyKey: tenantId + ":" + run.id, event: structuredClone(run.event),
            configuration: structuredClone(run.action.configuration) },
          { timeoutMs: remainingMs, signal });
          outcome = { ok: true };
        } catch (error) {
          const retryable = error?.retryable !== false;
          const delayMs = Math.min(maxDelayMs, baseDelayMs * 2 ** Math.max(0, run.attempts - 1));
          const safeCode = typeof error?.code === "string" && /^[A-Z][A-Z0-9_]{1,47}$/.test(error.code)
            ? error.code : "HANDLER_FAILED";
          outcome = { ok: false, retryable, delayMs, error: safeCode };
        }
        const settled = await store.settle(tenantId, run.id, run.leaseId, outcome, clock());
        output.push({ runId: run.id, settled, status: !settled ? "unsettled" : outcome.ok ? "succeeded" :
          (!outcome.retryable || run.attempts >= run.maxAttempts ? "dead" : "queued") });
      }
      return output;
    },
    async listRuns(tenantId, actor) {
      await permit(actor, tenantId, "integrations:read");
      return store.listRuns(tenantId);
    },
    async retryDead(tenantId, runId, actor) {
      await permit(actor, tenantId, "integrations:retry");
      if (typeof runId !== "string" || !RUN_ID.test(runId)) fail("INVALID_INPUT", "invalid runId");
      return store.retryDead(tenantId, runId, clock());
    },
  };
}
