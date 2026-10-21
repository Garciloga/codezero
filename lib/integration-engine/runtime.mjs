import { createIntegrationEngine, IntegrationError } from "./core.mjs";
import { createPostgresIntegrationStore } from "./postgres-store.mjs";
import { createPostgresPoolClient } from "./pg-pool-client.mjs";
import { createIntegrationWorker, runIntegrationWorkerTick } from "./worker.mjs";
import { createPostgresConnectorStore } from "./postgres-connectors.mjs";
import { createConnectorManager } from "./catalog.mjs";
import { createIntegrationAdmin } from "./admin.mjs";
import { createIntegrationRetention } from "./retention.mjs";

/**
 * Trusted-server composition root. This is deliberately NOT a web route,
 * deployment scheduler, database credential loader, or tenant enumerator.
 *
 * Supabase QA/production connection configuration belongs to infrastructure.
 * Identity and role mappings belong to the identity workstream.
 */
export function createPostgresIntegrationRuntime({
  db = null, pool = null, postgresTimeouts = null, handlers, authorize,
  resolveWorkerActor, isTenantAllowed, eventContracts = null,
  connectorRegistry = null, resolveAdminActor = null, verifyExternal = null,
  clock = () => Date.now(), reportMetric = () => {},
  maxEventsPerMinute = 120, leaseMs = 30000, actionTimeoutMs = Math.min(20000, Math.floor(leaseMs * 0.75)),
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

  // Explicitly reject ignored safety settings. An injected DB adapter owns
  // its own transaction limits; only a Pool can be wrapped here.
  if (db !== null && postgresTimeouts !== null) {
    throw new IntegrationError("INVALID_CONFIG", "PostgreSQL timeouts require a pool");
  }
  const connection = db ?? createPostgresPoolClient(pool,postgresTimeouts ?? undefined);
  const store = createPostgresIntegrationStore(connection);
  const engine = createIntegrationEngine({
    store, handlers, authorize, clock, eventContracts,
    maxEventsPerMinute, leaseMs, actionTimeoutMs,
  });
  if ((connectorRegistry === null) !== (resolveAdminActor === null)) {
    throw new IntegrationError("INVALID_CONFIG", "connector registry and trusted admin resolver are required together");
  }
  // Keep auth optional at construction time, but never instantiate an admin
  // facade without a trusted identity resolution boundary.
  const connectors = connectorRegistry === null ? null : createConnectorManager({
    registry: connectorRegistry,
    store: createPostgresConnectorStore(connection),
    authorize, verifyExternal,
  });
  const admin = connectors === null ? null : createIntegrationAdmin({
    engine, connectors, resolveActor: resolveAdminActor,
  });
  const worker = createIntegrationWorker({
    engine, resolveWorkerActor, isTenantAllowed, now: clock,
    reportMetric, maxRounds, batchSize, maxDurationMs,
  });
  // Retention is a separate privileged server operation, NEVER invoked
  // automatically by runTick or by an HTTP request.
  const retention = createIntegrationRetention({ db: connection, authorize, clock, reportMetric });
  return Object.freeze({
    engine,
    worker,
    retention,
    // The headless admin API is always tenant-authorized before any DB read.
    connectors,
    admin,
    // The trusted scheduler alone supplies the tenant list. Every item is
    // checked again through the injected isTenantAllowed function.
    async runTick(approvedTenantIds, options) {
      return runIntegrationWorkerTick(worker, approvedTenantIds, options);
    },
  });
}
