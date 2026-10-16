import { createIntegrationEngine, IntegrationError } from "./core.mjs";
import { createPostgresIntegrationStore } from "./postgres-store.mjs";
import { createPostgresPoolClient } from "./pg-pool-client.mjs";
import { createIntegrationWorker, runIntegrationWorkerTick } from "./worker.mjs";

/**
 * Trusted-server composition root. This is deliberately NOT a web route,
 * deployment scheduler, database credential loader, or tenant enumerator.
 *
 * Supabase QA/production connection configuration belongs to infrastructure.
 * Identity and role mappings belong to the identity workstream.
 */
export function createPostgresIntegrationRuntime({
  db = null, pool = null, handlers, authorize,
  resolveWorkerActor, isTenantAllowed, eventContracts = null,
  clock = () => Date.now(), reportMetric = () => {},
  maxEventsPerMinute = 120, leaseMs = 30000,
  maxRounds = 4, batchSize = 10, maxDurationMs = 20000,
} = {}) {
  if ((db === null) === (pool === null)) {
    throw new IntegrationError("INVALID_CONFIG", "provide exactly one DB adapter or pool");
  }
  if (typeof authorize !== "function" ||
      typeof resolveWorkerActor !== "function" ||
      typeof isTenantAllowed !== "function" ||
      typeof reportMetric !== "function" ||
      typeof clock !== "function") {
    throw new IntegrationError("INVALID_CONFIG", "server-side authorization and worker dependencies required");
  }

  const connection = db ?? createPostgresPoolClient(pool);
  const store = createPostgresIntegrationStore(connection);
  const engine = createIntegrationEngine({
    store, handlers, authorize, clock, eventContracts,
    maxEventsPerMinute, leaseMs,
  });
  const worker = createIntegrationWorker({
    engine, resolveWorkerActor, isTenantAllowed, now: clock,
    reportMetric, maxRounds, batchSize, maxDurationMs,
  });
  return Object.freeze({
    engine,
    worker,
    // The trusted scheduler alone supplies the tenant list. Every item is
    // checked again through the injected isTenantAllowed function.
    async runTick(approvedTenantIds, options) {
      return runIntegrationWorkerTick(worker, approvedTenantIds, options);
    },
  });
}
