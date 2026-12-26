import { IntegrationError } from "./core.mjs";

/**
 * One bounded worker invocation, not a scheduler.
 * Supply a trusted service actor resolver and tenant allowlist (never from event payload).
 * Durable at-least-once execution and cross-process leases belong to the injected store.
 */
const fail = (code, message) => { throw new IntegrationError(code, message); };
const TENANT = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
// Await an untrusted resolver without letting it outlive the worker deadline or
// cancellation. Late results or rejections are observed and ignored.
function bounded(promise, deadlineAtMs, signal) {
  const pending = Promise.resolve(promise);
  pending.catch(() => {});
  return new Promise((resolve, reject) => {
    const stop = (code) => { cleanup(); reject(new IntegrationError(code, "worker resolver did not finish")); };
    const onAbort = () => stop("WORKER_CANCELLED");
    const timer = setTimeout(() => stop("WORKER_TIMEOUT"), Math.max(0, deadlineAtMs - Date.now()));
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener?.("abort", onAbort); };
    signal?.addEventListener?.("abort", onAbort, { once: true });
    pending.then(value => { cleanup(); resolve(value); }, error => { cleanup(); reject(error); });
  });
}
const positive = (n, max, label) => {
  if (!Number.isSafeInteger(n) || n < 1 || n > max) fail("INVALID_CONFIG", "invalid " + label);
  return n;
};

export function createIntegrationWorker({
  engine, resolveWorkerActor, isTenantAllowed, now = () => Date.now(),
  reportMetric = () => {}, maxRounds = 4, batchSize = 10, maxDurationMs = 20000,
} = {}) {
  if (!engine || typeof engine.processDue !== "function" ||
      typeof resolveWorkerActor !== "function" || typeof isTenantAllowed !== "function" ||
      typeof now !== "function" || typeof reportMetric !== "function") {
    fail("INVALID_CONFIG", "missing trusted worker dependencies");
  }
  positive(maxRounds, 50, "maxRounds");
  positive(batchSize, 50, "batchSize");
  positive(maxDurationMs, 300000, "maxDurationMs");
  // tenant -> token of the run holding it; a run only releases its own claim.
  const runningTenants = new Map();
  const emit = (metric) => {
    try {
      const result = reportMetric(Object.freeze({ ...metric }));
      // An async metrics provider must neither delay delivery nor crash the process.
      if (result && typeof result.then === "function") result.then(undefined, () => {});
    } catch { /* telemetry must not disrupt delivery */ }
  };
  return {
    async runOnce({ tenantId, signal } = {}) {
      if (typeof tenantId !== "string" || !TENANT.test(tenantId)) fail("INVALID_INPUT", "invalid tenant id");
      if (signal?.aborted) return { tenantId, outcome: "cancelled", processed: 0, rounds: 0 };
      // One real wall-clock deadline covers policy, actor resolution and batches,
      // not only a potentially synthetic/test clock supplied to the workflow store.
      const deadlineAtMs = Date.now() + maxDurationMs;
      // Do not expose arbitrary tenant IDs as a worker orchestration privilege.
      if ((await bounded(isTenantAllowed(tenantId), deadlineAtMs, signal)) !== true) fail("FORBIDDEN", "worker tenant denied");
      if (runningTenants.has(tenantId)) fail("BUSY", "tenant is already being processed");
      const claim = Symbol(tenantId);
      runningTenants.set(tenantId, claim);
      let rounds = 0, processed = 0, failures = 0;
      const start = now();
      try {
        const actor = await bounded(resolveWorkerActor(tenantId), deadlineAtMs, signal);
        if (!actor || actor.tenantId !== tenantId) fail("FORBIDDEN", "worker actor is invalid");
        while (rounds < maxRounds && now() - start < maxDurationMs &&
               Date.now() < deadlineAtMs && !signal?.aborted) {
          rounds++;
          const results = await engine.processDue({
            tenantId, actor, batchSize, signal, deadlineAtMs,
          });
          if (!Array.isArray(results)) fail("WORKER_PROTOCOL", "invalid engine result");
          processed += results.length;
          failures += results.filter(r => r.status === "dead" || r.settled === false).length;
          emit({ kind: "worker.batch", tenantId, count: results.length, failed: failures, rounds });
          if (results.length < batchSize) break;
        }
        const outcome = signal?.aborted ? "cancelled" : "completed";
        emit({ kind: "worker.finish", tenantId, processed, failures, outcome });
        return { tenantId, outcome, processed, failures, rounds };
      } catch (error) {
        const code = typeof error?.code === "string" && /^[A-Z][A-Z0-9_]{1,47}$/.test(error.code)
          ? error.code : "WORKER_FAILURE";
        emit({ kind: "worker.error", tenantId, code });
        // Do not return raw error messages: handlers can throw tokens or PII.
        if (error instanceof IntegrationError) throw error;
        throw new IntegrationError(code, "worker iteration failed");
      } finally {
        if (runningTenants.get(tenantId) === claim) runningTenants.delete(tenantId);
      }
    },
  };
}

/**
 * Periodic scheduler integration point. The caller, not this module, controls
 * cron, queue wake-ups and lifecycle. Prevent accidental scheduling via this API.
 */
export async function runIntegrationWorkerTick(worker, tenantIds, { signal } = {}) {
  if (!worker || typeof worker.runOnce !== "function" || !Array.isArray(tenantIds) ||
      tenantIds.length > 100 || tenantIds.some(id => typeof id !== "string" || !TENANT.test(id))) {
    fail("INVALID_INPUT", "invalid scheduler tick");
  }
  if (new Set(tenantIds).size !== tenantIds.length) fail("INVALID_INPUT", "duplicate tenants in tick");
  const results = [];
  for (const tenantId of tenantIds) {
    if (signal?.aborted) break;
    try {
      results.push(await worker.runOnce({ tenantId, signal }));
    } catch (error) {
      // One tenant's failing connector/database operation must never starve
      // other approved organizations in the same scheduler tick. The caller
      // receives only a sanitized error code, not raw connector exceptions.
      const code = typeof error?.code === "string" && /^[A-Z][A-Z0-9_]{1,47}$/.test(error.code)
        ? error.code : "WORKER_FAILURE";
      results.push({ tenantId, outcome: "failed", processed: 0, rounds: 0, failures: 1, code });
    }
  }
  return results;
}
