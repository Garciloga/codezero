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
    async put(record) { connections.set(key(record.tenantId, record.connectorId), clone(record)); },
    async get(tenantId, connectorId) { const data = connections.get(key(tenantId, connectorId)); return data ? clone(data) : null; },
    async list(tenantId) { return [...connections.values()].filter(x => x.tenantId === tenantId).map(clone); },
  };
}

export function createConnectorManager({ registry, store, authorize, verifyExternal, clock = () => Date.now() } = {}) {
  if (!registry || !store || typeof authorize !== "function") fail("INVALID_CONFIG", "registry, store and authorization required");
  const tenant = (value, actor) => {
    if (typeof value !== "string" || !REF.test(value) || actor?.tenantId !== value) fail("FORBIDDEN", "tenant mismatch");
  };
  async function permit(tenantId, actor, permission) {
    tenant(tenantId, actor);
    if (!(await authorize({ actor, tenantId, permission }))) fail("FORBIDDEN", "access denied");
  }
  return {
    async catalog(tenantId, actor) {
      await permit(tenantId, actor, "integrations:read");
      return registry.list();
    },
    async listInstallations(tenantId, actor) {
      await permit(tenantId, actor, "integrations:read");
      return (await store.list(tenantId)).map(record => ({ ...record, secretRef: record.secretRef ? "(managed reference)" : null }));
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
      record.status = result?.verified === true ? "verified" : "verification_failed";
      record.lastCheckedAt = new Date(clock()).toISOString();
      await store.put(record);
      return { connectorId, status: record.status };
    },
    async disable(tenantId, connectorId, actor) {
      await permit(tenantId, actor, "integrations:manage");
      const record = await store.get(tenantId, connectorId);
      if (!record) return false;
      record.enabled = false;
      record.status = "disabled";
      await store.put(record);
      return true;
    },
  };
}

export const DEVELOPMENT_CONNECTORS = Object.freeze([{
  id: "mock", label: "Demonstration adapter", kind: "simulated", auth: "none", version: "1",
  triggers: [{ id: "event.received", label: "Event received" }],
  actions: [{ id: "record", label: "Record test event" }],
}]);
