import { IntegrationError } from "./core.mjs";

const fail = (code, message) => { throw new IntegrationError(code, message); };
const TENANT = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const RUN = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{2,256}$/;
const STATES = new Set(["queued","running","succeeded","dead"]);
const scrubRun = r => Object.freeze({
  id:r.id, workflowId:r.workflowId, status:r.status,
  attempts:r.attempts,maxAttempts:r.maxAttempts,nextAt:r.nextAt,
  leaseUntil:r.leaseUntil,lastError:r.lastError,
  history:Array.isArray(r.history) ? r.history.slice(-15).map(h => ({
    type:h.type,at:h.at,attempt:h.attempt ?? null,errorCode:h.errorCode ?? null,
  })) : [],
});
/**
 * Framework-independent admin facade. The caller MUST inject a server-side,
 * trusted actor resolver (e.g. authenticated request context). NEVER construct
 * the actor from client JSON and NEVER expose the execute permission through
 * the operator endpoints. Identity mappings remain in Frente 1.
 */
export function createIntegrationAdmin({ engine, connectors, resolveActor } = {}) {
  if (!engine || typeof engine.listRuns !== "function" || typeof engine.retryDead !== "function" ||
      typeof engine.upsertWorkflow !== "function" || !connectors ||
      typeof connectors.catalog !== "function" || typeof resolveActor !== "function") {
    fail("INVALID_CONFIG", "admin dependencies missing");
  }
  const identify = async context => {
    const actor = await resolveActor(context);
    if (!actor || typeof actor.tenantId !== "string" || !TENANT.test(actor.tenantId)) {
      fail("UNAUTHORIZED", "authentication required");
    }
    return actor;
  };
  return {
    async overview(context, { status = "all", page = 1, pageSize = 25 } = {}) {
      const actor = await identify(context);
      if (status !== "all" && !STATES.has(status)) fail("INVALID_INPUT", "invalid run filter");
      if (!Number.isInteger(page) || page < 1 || page > 20 ||
          !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
        fail("INVALID_INPUT", "invalid page parameters");
      }
      // Engine enforces integrations:read and tenant access on every call.
      const [runs, catalog] = await Promise.all([
        engine.listRuns(actor.tenantId,actor), connectors.catalog(actor.tenantId,actor),
      ]);
      const states = {queued:0,running:0,succeeded:0,dead:0};
      for(const r of runs) if(Object.hasOwn(states,r.status))states[r.status]++;
      const matching = status === "all" ? runs : runs.filter(r => r.status === status);
      const start = (page-1)*pageSize;
      return { tenantId:actor.tenantId, counts:states, total:matching.length,
        runs:matching.slice(start,start+pageSize).map(scrubRun),
        catalog:catalog.map(x=>({
          id:x.id,label:x.label,kind:x.kind,auth:x.auth,version:x.version,
          triggers:x.triggers.map(t=>({id:t.id,label:t.label})),
          actions:x.actions.map(a=>({id:a.id,label:a.label})),
        })),
        // Store's currently supported 200-run window; do not advertise full history.
        hasMore: start+pageSize<matching.length, partialWindow:runs.length===200,
      };
    },
    async retryRun(context, runId) {
      const actor = await identify(context);
      if(typeof runId!=="string" || !RUN.test(runId))fail("INVALID_INPUT","invalid run id");
      return { retried: await engine.retryDead(actor.tenantId,runId,actor) };
    },
    async upsertWorkflow(context, workflow) {
      const actor = await identify(context);
      if(!workflow || typeof workflow!=="object" || Array.isArray(workflow) ||
         workflow.tenantId!==actor.tenantId)fail("FORBIDDEN","cross-tenant workflow denied");
      return engine.upsertWorkflow(workflow,actor);
    },
    async installations(context) {
      const actor = await identify(context);
      if(typeof connectors.listInstallations!=="function")fail("UNAVAILABLE","not configured");
      return connectors.listInstallations(actor.tenantId,actor);
    },
    async configureConnector(context, {connectorId, secretRef} = {}) {
      const actor = await identify(context);
      if(typeof connectors.configure!=="function")fail("UNAVAILABLE","not configured");
      return connectors.configure({tenantId:actor.tenantId,connectorId,secretRef},actor);
    },
    async disableConnector(context, connectorId) {
      const actor = await identify(context);
      if(typeof connectors.disable!=="function")fail("UNAVAILABLE","not configured");
      return connectors.disable(actor.tenantId,connectorId,actor);
    },
  };
}
