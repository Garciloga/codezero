import { IntegrationError } from "./core.mjs";

/**
 * Store durable sobre funciones RPC de PostgreSQL (migración 20261021130000).
 * Cada método es UNA función SQL = UNA transacción en el servidor, así que el
 * bloqueo por tenant, SKIP LOCKED y el fencing de leases de postgres-store.mjs
 * se conservan sin un driver pg ni credenciales de base de datos nuevas.
 * `client` es un cliente Supabase con service_role (solo servidor).
 */
const fail = (code, message) => { throw new IntegrationError(code, message); };
const TENANT = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const CONNECTOR = /^[a-z][a-z0-9_.-]{0,80}$/;
const REF = /^[a-zA-Z0-9_.-]{1,128}$/;
const STATUSES = new Set(["simulated","unverified","verified","verification_failed","disabled"]);
// Solo estos códigos de la base cruzan la frontera; el resto se reporta como DB_UNAVAILABLE.
const KNOWN = ["RATE_LIMITED","INVALID_WORKFLOW","INVALID_INPUT","INVALID_CREDENTIAL_REF","INVALID_SECRET","LIMIT_REACHED"];
const ms = value => {
  if (!Number.isSafeInteger(value) || value < 0 || value > 8640000000000000) fail("INVALID_CLOCK", "invalid timestamp");
  return value;
};

export function createRpcCaller(client) {
  if (!client || typeof client.rpc !== "function") fail("INVALID_DB", "Supabase RPC client required");
  return async (name, args) => {
    const { data, error } = await client.rpc(name, args);
    if (error) {
      const code = KNOWN.find(k => String(error.message ?? "").includes(k));
      fail(code ?? "DB_UNAVAILABLE", "integration storage operation failed");
    }
    return data;
  };
}

const hydrate = row => ({
  id: row.id, tenantId: row.tenant_id, workflowId: row.workflow_id, event: row.event, action: row.action,
  maxAttempts: row.max_attempts, attempts: row.attempts, status: row.status,
  nextAt: Number(row.next_at), leaseUntil: row.lease_until == null ? null : Number(row.lease_until),
  leaseId: row.lease_id, lastError: row.last_error, history: row.history,
});
const rows = data => {
  if (!Array.isArray(data)) fail("DB_PROTOCOL", "expected JSON array");
  return data;
};

export function createRpcIntegrationStore(client) {
  const call = createRpcCaller(client);
  return {
    async saveWorkflow(w) {
      await call("gi_save_workflow", { p_tenant: w.tenantId, p_id: w.id, p_event_type: w.trigger.eventType, p_enabled: w.enabled, p_body: w });
    },
    async workflowsFor(tenantId, type) {
      return rows(await call("gi_workflows_for", { p_tenant: tenantId, p_type: type }));
    },
    async ingest(event, selected, now, maxEvents, windowMs) {
      for (const w of selected) {
        if (w.tenantId !== event.tenantId || w.trigger.eventType !== event.type || !w.enabled) fail("INVALID_WORKFLOW", "out-of-tenant workflow");
      }
      const result = await call("gi_ingest", { p_tenant: event.tenantId, p_event: event, p_workflow_ids: selected.map(w => w.id),
        p_now_ms: ms(now), p_max_events: maxEvents, p_window_ms: windowMs });
      if (!result || typeof result.accepted !== "boolean" || !Array.isArray(result.runIds)) fail("DB_PROTOCOL", "invalid ingest result");
      return { accepted: result.accepted, runIds: result.runIds };
    },
    async claimDue(tenantId, now, batchSize, leaseMs, excludeRunIds = []) {
      if (!Array.isArray(excludeRunIds) || excludeRunIds.length > 50 ||
          excludeRunIds.some(id => typeof id !== "string" || id.length < 3 || id.length > 257)) {
        fail("INVALID_INPUT", "invalid claimed run exclusions");
      }
      return rows(await call("gi_claim_due", { p_tenant: tenantId, p_now_ms: ms(now), p_batch: batchSize, p_lease_ms: leaseMs, p_exclude: excludeRunIds })).map(hydrate);
    },
    async settle(tenantId, runId, leaseId, outcome, now) {
      return (await call("gi_settle", { p_tenant: tenantId, p_run: runId, p_lease: leaseId, p_ok: outcome.ok === true,
        p_retryable: outcome.ok ? false : outcome.retryable === true, p_error: outcome.ok ? null : String(outcome.error ?? ""),
        p_delay_ms: outcome.ok ? 0 : Math.max(0, Math.min(600000, Number(outcome.delayMs) || 0)), p_now_ms: ms(now) })) === true;
    },
    async listRuns(tenantId) {
      return rows(await call("gi_list_runs", { p_tenant: tenantId })).map(hydrate);
    },
    async retryDead(tenantId, runId, now) {
      return (await call("gi_retry_dead", { p_tenant: tenantId, p_run: runId, p_now_ms: ms(now) })) === true;
    },
  };
}

const mapConnector = row => ({
  tenantId: row.tenant_id, connectorId: row.connector_id, secretRef: row.secret_ref, enabled: row.enabled,
  status: row.status, lastCheckedAt: row.last_checked_at ?? null, generation: Number(row.generation),
});

export function createRpcConnectorStore(client) {
  const call = createRpcCaller(client);
  const check = (tenantId, connectorId) => {
    if (typeof tenantId !== "string" || !TENANT.test(tenantId) || typeof connectorId !== "string" || !CONNECTOR.test(connectorId)) {
      fail("INVALID_INPUT", "tenant or connector id invalid");
    }
  };
  return {
    async put({ tenantId, connectorId, secretRef = null, enabled, status, lastCheckedAt = null } = {}) {
      check(tenantId, connectorId);
      if ((secretRef !== null && (typeof secretRef !== "string" || !REF.test(secretRef))) || typeof enabled !== "boolean" || !STATUSES.has(status)) {
        fail("INVALID_INPUT", "invalid connector metadata");
      }
      await call("gi_connector_put", { p_tenant: tenantId, p_connector: connectorId, p_secret_ref: secretRef, p_enabled: enabled, p_status: status, p_last_checked: lastCheckedAt });
    },
    async finishVerification(tenantId, connectorId, generation, verified, lastCheckedAt) {
      check(tenantId, connectorId);
      if (!Number.isSafeInteger(generation) || generation < 0 || typeof verified !== "boolean") fail("INVALID_INPUT", "invalid verification fencing parameters");
      return (await call("gi_connector_finish", { p_tenant: tenantId, p_connector: connectorId, p_generation: generation, p_verified: verified, p_checked: lastCheckedAt })) === true;
    },
    async disable(tenantId, connectorId) {
      check(tenantId, connectorId);
      return (await call("gi_connector_disable", { p_tenant: tenantId, p_connector: connectorId })) === true;
    },
    async get(tenantId, connectorId) {
      check(tenantId, connectorId);
      const [row] = rows(await call("gi_connector_list", { p_tenant: tenantId, p_connector: connectorId }));
      return row ? mapConnector(row) : null;
    },
    async list(tenantId) {
      if (typeof tenantId !== "string" || !TENANT.test(tenantId)) fail("INVALID_INPUT", "invalid tenant");
      return rows(await call("gi_connector_list", { p_tenant: tenantId, p_connector: null })).map(mapConnector);
    },
  };
}

/** Misma política que retention.mjs (permiso integrations:maintenance, mínimo 30 días). */
export function createRpcRetention({ client, authorize, clock = () => Date.now() } = {}) {
  const call = createRpcCaller(client);
  if (typeof authorize !== "function") fail("INVALID_CONFIG", "trusted retention dependencies missing");
  const days = n => Number.isInteger(n) && n >= 30 && n <= 3650;
  return {
    async prune({ tenantId, actor, runRetentionDays = 90, eventRetentionDays = 180, batchSize = 100 } = {}) {
      if (typeof tenantId !== "string" || !TENANT.test(tenantId)) fail("INVALID_INPUT", "invalid tenant");
      if (!actor || actor.tenantId !== tenantId || await authorize({ actor, tenantId, permission: "integrations:maintenance" }) !== true) {
        fail("FORBIDDEN", "tenant maintenance denied");
      }
      if (!days(runRetentionDays) || !days(eventRetentionDays) || eventRetentionDays < runRetentionDays ||
          !Number.isInteger(batchSize) || batchSize < 1 || batchSize > 500) fail("INVALID_INPUT", "invalid retention policy");
      const now = clock();
      const result = await call("gi_prune", { p_tenant: tenantId, p_runs_before: new Date(now - runRetentionDays * 86400000).toISOString(),
        p_events_before: new Date(now - eventRetentionDays * 86400000).toISOString(), p_batch: batchSize });
      return { tenantId, deletedRuns: result.deletedRuns, deletedEvents: result.deletedEvents,
        mayHaveMore: result.deletedRuns === batchSize || result.deletedEvents === batchSize };
    },
  };
}
