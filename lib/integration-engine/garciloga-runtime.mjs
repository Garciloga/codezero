import { randomBytes } from "node:crypto";
import { createIntegrationEngine, IntegrationError } from "./core.mjs";
import { createConnectorRegistry, createConnectorManager, DEVELOPMENT_CONNECTORS } from "./catalog.mjs";
import { createIntegrationAdmin } from "./admin.mjs";
import { createIntegrationAdminHttpHandler } from "./admin-http.mjs";
import { createIntegrationWorker, runIntegrationWorkerTick } from "./worker.mjs";
import { createEventContractRegistry } from "./contracts.mjs";
import { makeHardenedOutboundWebhookHandler } from "./egress.mjs";
import { makeIncomingWebhookConsumer } from "./webhooks.mjs";
import { createRpcCaller, createRpcConnectorStore, createRpcIntegrationStore, createRpcRetention } from "./supabase-rpc-store.mjs";

/**
 * Raíz de composición de Garciloga para el Frente 7 (solo servidor).
 * - Tenant = organizations.id de una compañía activa con contrato vigente.
 * - Identidad: los actores humanos se construyen SOLO desde una membresía verificada
 *   en servidor (companyContext); los actores de servicio solo aquí.
 * - Vault: secretos en Supabase Vault con nombre 'gi.<tenant>.<ref>' (frontera en SQL).
 * - Egress: lista de hosts por compañía + transporte con DNS fijado y solo IPv4 pública.
 */
const fail = (code, message) => { throw new IntegrationError(code, message); };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const PROVIDER = /^[a-z][a-z0-9_-]{0,40}$/;

export const ROLE_PERMISSIONS = Object.freeze({
  owner: Object.freeze(["integrations:read", "integrations:manage", "integrations:retry", "integrations:publish"]),
  admin: Object.freeze(["integrations:read", "integrations:manage", "integrations:retry", "integrations:publish"]),
  manager: Object.freeze(["integrations:read"]),
});

export const PRODUCT_EVENT_CONTRACTS = Object.freeze([
  { type: "integration.test", version: 1, fields: { message: { type: "string", required: true, maxLength: 200 } } },
  { type: "member.joined", version: 1, fields: {
    user_id: { type: "string", required: true, maxLength: 64 },
    invitation_id: { type: "string", required: true, maxLength: 64 } } },
]);

export const GARCILOGA_CONNECTORS = Object.freeze([
  { id: "webhook", label: "Webhook saliente firmado", kind: "external", auth: "hmac", version: "1",
    triggers: [], actions: [{ id: "deliver", label: "Entregar evento firmado (HMAC-SHA256)" }] },
  { id: "inbound", label: "Webhook entrante firmado", kind: "external", auth: "hmac", version: "1",
    triggers: [{ id: "event.received", label: "Evento recibido" }], actions: [] },
  ...DEVELOPMENT_CONNECTORS,
]);

const actor = (tenantId, permissions, extra = {}) => Object.freeze({ tenantId, permissions: Object.freeze([...permissions]), ...extra });

/** Actor humano a partir de una membresía YA verificada en servidor. Nunca desde JSON del cliente. */
export function actorFromMembership({ organizationId, userId, role }) {
  if (!UUID.test(String(organizationId)) || !UUID.test(String(userId))) return null;
  const permissions = ROLE_PERMISSIONS[role];
  return permissions ? actor(organizationId, permissions, { userId, kind: "member" }) : null;
}

export function createGarcilogaIntegrationRuntime({
  client, clock = () => Date.now(), resolveHost, requestImpl, reportMetric = () => {},
  leaseMs = 30000, maxDurationMs = 40000,
} = {}) {
  const call = createRpcCaller(client);
  const tenantEnabled = async tenantId => UUID.test(String(tenantId)) && (await call("gi_tenant_enabled", { p_tenant: tenantId })) === true;
  // Permiso explícito del actor + compañía habilitada en cada llamada (falla cerrado).
  const authorize = async ({ actor: who, tenantId, permission }) =>
    !!who && who.tenantId === tenantId && Array.isArray(who.permissions) && who.permissions.includes(permission) && await tenantEnabled(tenantId);
  const connectorStore = createRpcConnectorStore(client);
  const egressHosts = async tenantId => {
    const hosts = await call("gi_egress_hosts", { p_tenant: tenantId });
    return Array.isArray(hosts) ? hosts.filter(h => typeof h === "string" && HOST.test(h)) : [];
  };
  const readSecret = async (tenantId, ref) => {
    if (!UUID.test(String(tenantId))) fail("FORBIDDEN", "tenant invalid");
    const secret = await call("gi_secret_read", { p_tenant: tenantId, p_ref: ref });
    if (typeof secret !== "string") fail("INVALID_SECRET", "secret not available");
    return secret;
  };

  const handlers = {
    // Política por llamada: la lista de hosts de la compañía es la allowlist del transporte.
    async "webhook.deliver"(input) {
      const hosts = await egressHosts(input.tenantId);
      if (!hosts.length) throw Object.assign(new IntegrationError("EGRESS_DENIED", "no approved destinations"), { retryable: false });
      const deliver = makeHardenedOutboundWebhookHandler({
        allowHosts: hosts, timeoutMs: 8000,
        resolveSecret: ({ tenantId, secretRef }) => readSecret(tenantId, secretRef),
        authorizeEgress: async ({ tenantId, destination }) => {
          if (tenantId !== input.tenantId || !hosts.includes(new URL(destination).hostname)) return false;
          const installation = await connectorStore.get(tenantId, "webhook");
          return installation?.enabled === true;
        },
        ...(resolveHost ? { resolveHost } : {}), ...(requestImpl ? { requestImpl } : {}),
      });
      return deliver(input);
    },
    // Conector simulado: permite probar workflows sin red.
    async "mock.record"() {},
  };

  const engine = createIntegrationEngine({ store: createRpcIntegrationStore(client), handlers, authorize, clock, leaseMs,
    actionTimeoutMs: Math.min(20000, Math.floor(leaseMs * 0.75)) });
  const contracts = createEventContractRegistry(PRODUCT_EVENT_CONTRACTS);
  const connectors = createConnectorManager({
    registry: createConnectorRegistry(GARCILOGA_CONNECTORS), store: connectorStore, authorize, clock,
    // Verificación real: el secreto existe en Vault y, para salientes, hay al menos un destino aprobado.
    verifyExternal: async ({ tenantId, connectorId, secretRef }) => {
      try { await readSecret(tenantId, secretRef); } catch { return { verified: false }; }
      return { verified: connectorId !== "webhook" || (await egressHosts(tenantId)).length > 0 };
    },
  });
  const admin = createIntegrationAdmin({ engine, connectors, resolveActor: async context => context?.actor ?? null });
  const adminHttp = createIntegrationAdminHttpHandler({
    admin,
    // El contexto lo arma la ruta con la sesión verificada; jamás del cuerpo de la petición.
    resolveContext: async request => (request?.context?.actor ? request.context : null),
    verifyMutationRequest: async ({ request }) => request?.trustedOrigin === true,
  });
  const workerActor = tenantId => actor(tenantId, ["integrations:execute"], { kind: "service:worker" });
  const worker = createIntegrationWorker({ engine, resolveWorkerActor: async tenantId => workerActor(tenantId),
    isTenantAllowed: tenantEnabled, now: clock, reportMetric, maxRounds: 4, batchSize: 10, maxDurationMs });
  const retention = createRpcRetention({ client, authorize, clock });

  const manage = async (who, permission = "integrations:manage") => {
    if (!who || !(await authorize({ actor: who, tenantId: who.tenantId, permission }))) fail("FORBIDDEN", "access denied");
  };

  return Object.freeze({
    engine, admin, connectors, adminHttp, tenantEnabled,

    /** Un ciclo del planificador: tenants con trabajo vencido (desde la base), worker acotado y latido. */
    async runScheduledTick({ signal } = {}) {
      const started = Date.now();
      let results = [], error = null;
      try {
        const due = await call("gi_due_tenants", { p_limit: 25 });
        results = await runIntegrationWorkerTick(worker, Array.isArray(due) ? due.filter(t => UUID.test(t)) : [], { signal });
        // Retención acotada: hasta 3 compañías por ciclo, 90/180 días.
        const old = await call("gi_retention_tenants", { p_limit: 3 });
        for (const tenantId of Array.isArray(old) ? old.filter(t => UUID.test(t)) : []) {
          if (signal?.aborted) break;
          if (!(await tenantEnabled(tenantId))) continue;
          await retention.prune({ tenantId, actor: actor(tenantId, ["integrations:maintenance"], { kind: "service:retention" }) });
        }
      } catch (e) { error = typeof e?.code === "string" ? e.code : "WORKER_FAILURE"; }
      const processed = results.reduce((n, r) => n + (r.processed ?? 0), 0);
      const failures = results.reduce((n, r) => n + (r.failures ?? 0), 0);
      await call("gi_record_tick", { p_started_ms: started, p_tenants: results.length, p_processed: processed, p_failures: failures, p_error: error });
      return { tenants: results.length, processed, failures, error, results };
    },

    /** Eventos del producto (p. ej. member.joined). Valida contrato; compañías sin contrato se omiten. */
    async publishProductEvent({ tenantId, type, id, payload }) {
      if (!(await tenantEnabled(tenantId))) return { accepted: false, skipped: "TENANT_NOT_ENABLED" };
      const event = { id, tenantId, type, version: 1, payload };
      await contracts.validateEvent(event);
      return engine.publish(event, actor(tenantId, ["integrations:publish"], { kind: "service:producer" }));
    },

    /** Webhook entrante: la compañía sale de la URL y se autentica con SU secreto en Vault. */
    async consumeInbound({ tenantId, providerId, signature, rawBody, nowSeconds }) {
      if (!UUID.test(String(tenantId)) || !PROVIDER.test(String(providerId))) fail("NOT_FOUND", "unknown source");
      if (!(await tenantEnabled(tenantId))) fail("NOT_FOUND", "unknown source");
      const installation = await connectorStore.get(tenantId, "inbound");
      if (installation?.enabled !== true) fail("NOT_FOUND", "unknown source");
      const consume = makeIncomingWebhookConsumer({ engine, providerId,
        resolveSecret: ({ tenantId: t, providerId: p }) => readSecret(t, "inbound." + p) });
      return consume({ tenantId, actor: actor(tenantId, ["integrations:publish"], { kind: "service:inbound" }), signature, rawBody, nowSeconds });
    },

    /** Genera un secreto de firma, lo guarda en Vault y lo devuelve UNA vez. */
    async createSigningSecret(who, ref) {
      await manage(who);
      if (typeof ref !== "string" || !/^(webhook|inbound)\.[a-z0-9_-]{1,40}$/.test(ref)) fail("INVALID_CREDENTIAL_REF", "invalid reference");
      const secret = "whsec_" + randomBytes(32).toString("base64url");
      await call("gi_secret_store", { p_tenant: who.tenantId, p_ref: ref, p_secret: secret });
      return { secretRef: ref, secret };
    },

    async setEgressHost(who, hostname, allowed) {
      await manage(who);
      const host = String(hostname ?? "").toLowerCase();
      if (!HOST.test(host) || host.length > 253 || host === "localhost" || host.endsWith(".localhost")) fail("INVALID_INPUT", "invalid host");
      await call("gi_egress_set", { p_tenant: who.tenantId, p_host: host, p_actor: who.userId, p_allowed: allowed === true });
      return { hosts: await egressHosts(who.tenantId) };
    },

    async listEgressHosts(who) {
      await manage(who, "integrations:read");
      return egressHosts(who.tenantId);
    },

    async health() { return call("gi_health", {}); },
  });
}
