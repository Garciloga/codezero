import { IntegrationError } from "./core.mjs";

const fail = (code, message) => { throw new IntegrationError(code, message); };
const ID = /^[a-z][a-z0-9_.-]{0,80}$/;
const REF = /^[a-zA-Z0-9_.-]{1,128}$/;
const assertId = (id, field) => {
  if (typeof id !== "string" || !ID.test(id)) fail("INVALID_INPUT", "invalid " + field);
};
const clone = object => structuredClone(object);

export function createConnectorRegistry(definitions) {
  if (!Array.isArray(definitions) || definitions.length > 100) fail("INVALID_CATALOG", "invalid definitions");
  const records = new Map();
  for (const definition of definitions) {
    if (!definition || typeof definition !== "object" || Array.isArray(definition)) fail("INVALID_CATALOG", "invalid connector");
    assertId(definition.id, "connector id");
    if (records.has(definition.id)) fail("DUPLICATE_CONNECTOR", "duplicate connector id");
    if (typeof definition.label !== "string" || definition.label.length > 120 ||
        !["simulated", "external"].includes(definition.kind) ||
        !["none", "api_key", "oauth2", "hmac"].includes(definition.auth) ||
        !Array.isArray(definition.triggers) || !Array.isArray(definition.actions)) {
      fail("INVALID_CATALOG", "invalid connector descriptor");
    }
    const descriptor = { id: definition.id, label: definition.label, kind: definition.kind,
      auth: definition.auth, version: String(definition.version ?? "1"),
      triggers: [], actions: [] };
    for (const field of ["triggers", "actions"]) {
      const ids = new Set();
      for (const item of definition[field]) {
        assertId(item?.id, field + " item");
        if (ids.has(item.id)) fail("INVALID_CATALOG", "duplicate operation");
        if (typeof item.label !== "string" || item.label.length > 120) fail("INVALID_CATALOG", "invalid operation");
        descriptor[field].push({ id: item.id, label: item.label });
        ids.add(item.id);
      }
    }
    records.set(definition.id, descriptor);
  }
  return {
    list() { return [...records.values()].map(clone); },
    get(id) { const record = records.get(id); return record ? clone(record) : null; },
    hasAction(connectorId, actionId) {
      return records.get(connectorId)?.actions.some(item => item.id === actionId) ?? false;
    },
  };
}

/**
 * Development-only connector installation state.
 * Real installations must live in a tenant-isolated durable store; never store a raw secret here.
 */
export function createMemoryTenantConnectorStore() {
  const connections = new Map();
  const key = (tenantId, connectorId) => JSON.stringify([tenantId, connectorId]);
  return {
    async put(record) {
      const k=key(record.tenantId,record.connectorId);
      const generation=(connections.get(k)?.generation??0)+1;
      connections.set(k,{...clone(record),generation});
    },
    async get(tenantId, connectorId) { const data = connections.get(key(tenantId, connectorId)); return data ? clone(data) : null; },
    async list(tenantId) { return [...connections.values()].filter(x => x.tenantId === tenantId).map(clone); },
    async finishVerification(tenantId, connectorId, generation, verified, lastCheckedAt) {
      const k=key(tenantId,connectorId),item=connections.get(k);
      if(!item || !item.enabled || item.generation!==generation)return false;
      connections.set(k,{...item,status:verified?"verified":"verification_failed",
        lastCheckedAt,generation:generation+1});
      return true;
    },
    async disable(tenantId,connectorId) {
      const k=key(tenantId,connectorId),item=connections.get(k);
      if(!item)return false;
      connections.set(k,{...item,enabled:false,status:"disabled",
        generation:item.generation+1});
      return true;
    },
  };
}

export function createConnectorManager({ registry, store, authorize, verifyExternal, clock = () => Date.now() } = {}) {
  if (!registry || !store || typeof authorize !== "function" ||
      typeof store.finishVerification !== "function" || typeof store.disable !== "function") {
    fail("INVALID_CONFIG", "atomic connector state transitions and authorization required");
  }
  const tenant = (value, actor) => {
    if (typeof value !== "string" || !REF.test(value) || actor?.tenantId !== value) fail("FORBIDDEN", "tenant mismatch");
  };
  async function permit(tenantId, actor, permission) {
    tenant(tenantId, actor);
    if ((await authorize({ actor, tenantId, permission })) !== true) fail("FORBIDDEN", "access denied");
  }
  return {
    async catalog(tenantId, actor) {
      await permit(tenantId, actor, "integrations:read");
      return registry.list();
    },
    async listInstallations(tenantId, actor) {
      await permit(tenantId, actor, "integrations:read");
      // Strict response projection: a future connector/vault store may add
      // internal token, refresh or provider-metadata fields. Spreading a DB
      // record into the admin API would leak them across this trust boundary.
      return (await store.list(tenantId)).map(record => ({
        connectorId:record.connectorId,enabled:record.enabled,
        status:record.status,lastCheckedAt:record.lastCheckedAt ?? null,
        secretRef:record.secretRef ? "(managed reference)" : null,
      }));
    },
    async configure({ tenantId, connectorId, secretRef }, actor) {
      await permit(tenantId, actor, "integrations:manage");
      assertId(connectorId, "connector");
      const descriptor = registry.get(connectorId);
      if (!descriptor) fail("UNKNOWN_CONNECTOR", "connector not registered");
      if (descriptor.kind === "external" && descriptor.auth !== "none" &&
          (typeof secretRef !== "string" || !REF.test(secretRef))) {
        fail("INVALID_CREDENTIAL_REF", "external connector needs a secret reference");
      }
      if (secretRef !== undefined && secretRef !== null && (typeof secretRef !== "string" || !REF.test(secretRef))) {
        fail("INVALID_CREDENTIAL_REF", "only opaque credential references allowed");
      }
      const record = { tenantId, connectorId, secretRef: secretRef ?? null, enabled: true,
        status: descriptor.kind === "simulated" ? "simulated" : "unverified", lastCheckedAt: null };
      await store.put(record);
      return { connectorId, status: record.status };
    },
    async verify(tenantId, connectorId, actor) {
      await permit(tenantId, actor, "integrations:manage");
      const descriptor = registry.get(connectorId);
      const record = await store.get(tenantId, connectorId);
      if (!descriptor || !record || !record.enabled) fail("UNKNOWN_CONNECTOR", "connector not configured");
      if (descriptor.kind === "simulated") return { connectorId, status: "simulated" };
      if (typeof verifyExternal !== "function") fail("VERIFICATION_UNAVAILABLE", "external verification not configured");
      const result = await verifyExternal({ tenantId, connectorId, secretRef: record.secretRef });
      // Vault checks may take seconds. An intervening disable, reconfigure
      // or another verification must never be overwritten by this stale
      // result. Store does the compare-and-swap atomically.
      const verified = result?.verified === true;
      const lastCheckedAt = new Date(clock()).toISOString();
      const applied=await store.finishVerification(
        tenantId,connectorId,record.generation,verified,lastCheckedAt);
      if(!applied) fail("VERIFICATION_STALE","connector changed while verifying");
      return { connectorId, status:verified?"verified":"verification_failed" };
    },
    async disable(tenantId, connectorId, actor) {
      await permit(tenantId, actor, "integrations:manage");
      // Atomic state transition avoids restoring stale credential references
      // when a concurrent verification/configuration is still in flight.
      return store.disable(tenantId,connectorId);
    },
  };
}

export const DEVELOPMENT_CONNECTORS = Object.freeze([{
  id: "mock", label: "Demonstration adapter", kind: "simulated", auth: "none", version: "1",
  triggers: [{ id: "event.received", label: "Event received" }],
  actions: [{ id: "record", label: "Record test event" }],
}]);
