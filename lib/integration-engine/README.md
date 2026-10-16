# Garciloga · Frente 7 · Integrations & automation engine

**Status:** partial functional implementation, NOT production ready.
**Branch:** `workstream/integration-engine` (isolated from all other workstreams).
**Owned paths:** `lib/integration-engine/*`, `tests/integration-*.test.mjs`.

## Implemented and versioned

- `core.mjs`: multi-tenant workflow registry; event contracts; safe trigger conditions; explicit handler allowlist; bounded JSON input; atomic in-memory event dedup; sliding-window tenant limits; leased execution; bounded exponential backoff; dead-letter state; manual replay; run and attempt history; sanitized error codes.
- `catalog.mjs`: connector metadata and tenant-scoped installation model. States differentiate `simulated`, `unverified`, `verified`, `verification_failed`, and `disabled`.
- `schema.sql`: isolated `garciloga_integrations` private PostgreSQL schema with three domain tables, unique event IDs, due-work indexes, private-access defaults and enabled RLS. This SQL file is NOT automatically run and was NOT applied to QA or production.
- `postgres-store.mjs`: alternate durable store using real PostgreSQL same-connection transactions, per-tenant transaction advisory locks, idempotent ingests, atomic rate limits, row-locked queue claims, fenced lease IDs, bounded run listings and manual dead-letter replay. Requires an injected privileged PostgreSQL driver (such as PGlite for tests).
- `webhooks.mjs`: inbound HMAC SHA-256 signature and timestamp checks; stable provider event IDs for engine dedup; outbound HMAC, allowlisted HTTPS host validation, no redirects, request timeout, secret references, HTTP failure categorization. Outbound delivery now **requires** an injected `authorizeEgress({tenantId,destination})` policy and fails closed; production policy MUST enforce tenant-specific resolved IP restrictions at the same transport (DNS prechecks alone do not prevent rebinding).
- `worker.mjs`: bounded worker invocation with a trusted server actor resolver, tenant allowlist, per-process concurrency guard, cancellation between batches, max rounds/duration, redacted metrics and explicit `runIntegrationWorkerTick` scheduling boundary. It is NOT a cron scheduler or durable distributed lock.
- `admin.mjs`: protected headless operator facade with trusted actor resolution, tenant-bound commands, connector configuration, limited workflow execution history and diagnostic projections excluding raw payload and action configuration. It is not yet an HTTP endpoint or visual panel.
- `contracts.mjs`: versioned event schemas with strict scalar, required, enum and max-size constraints, optional engine registration and version-matched workflow triggers. Existing producers remain untouched.
- `core.mjs`: also rejects raw credential fields in workflow configuration, while allowing opaque references; expired in-memory leases cannot be settled by stale workers.
- Test suites: `tests/integration-*.test.mjs`, including engine, worker, admin, catalog, contracts, webhooks and Postgres contract/embedded-DB suites.

## Producer and workflow contracts

```js
const handlers = { "mock.record": async ({ tenantId, event, idempotencyKey, configuration }) => {
  // Inject a tenant-scoped adapter; deduplicate external side effects by idempotencyKey.
}};
const engine = createIntegrationEngine({
  store: createMemoryIntegrationStore(), // TESTS ONLY
  handlers,
  authorize: async ({ actor, tenantId, permission }) => {
    // Delegate permission mapping to the identity workstream; fail closed.
    return actor?.tenantId === tenantId && actor.permissions?.includes(permission);
  },
});
await engine.upsertWorkflow({ id:"flow-1",tenantId:"org-1",enabled:true,
  trigger:{eventType:"customer.created"},conditions:[],
  action:{handler:"mock.record",configuration:{}},maxAttempts:3 }, actor);
await engine.publish({ id:"evt-1",tenantId:"org-1",type:"customer.created",payload:{source:"demo"} }, actor);
await engine.processDue({ tenantId:"org-1",actor }); // worker must be scheduled separately
```

The inbound event contract is `{id,tenantId,type,occurredAt?,payload}`. A workflow contains one trigger, a bounded list of conditions, and a registered action. No arbitrary user-supplied executable code.

External permission strings: `integrations:manage`, `integrations:publish`, `integrations:execute`, `integrations:read`, `integrations:retry`. The identity workstream owns role mappings.

## Production adapter contract

A durable store must implement `saveWorkflow`, `workflowsFor`, transactionally-atomic `ingest`, `claimDue`, compare-and-set `settle`, `listRuns`, and `retryDead`. It MUST:
1. Enforce tenant scoping in every operation and access policy; avoid public Supabase exposure of worker secrets.
2. Enforce unique `(tenant_id,event_id)` and enqueue events and runs in one transaction.
3. Claim with database row locks and fenced lease tokens; recover expired leases.
4. Apply abuse limits atomically and retain bounded diagnostics without secret bodies.
5. Route permanent failures to a recoverable dead-letter queue.
6. Give connectors **at-least-once**, not exactly-once, delivery guarantees; handlers must enforce idempotency externally.

## Trusted adapter composition

```js
import { createIntegrationWorker, runIntegrationWorkerTick } from "./worker.mjs";
import { createIntegrationAdmin } from "./admin.mjs";
import { createEventContractRegistry } from "./contracts.mjs";

// Backend only: the identity workstream resolves authorization and active tenant.
// Never derive actors, privileges, tenant context, or worker allowlists from client JSON.
// Run a periodic tick only through a separately approved scheduler.
const registry = createEventContractRegistry([{
  type:"external.alert", version:1,
  fields:{ status:{ type:"string", required:true, enum:["ready","failed"] } },
}]);
// Pass registry through createIntegrationEngine({ ..., eventContracts:registry }).
const worker = createIntegrationWorker({
  engine, resolveWorkerActor:trustedWorkerActor, isTenantAllowed:trustedTenantAllowlist,
});
const admin = createIntegrationAdmin({ engine, connectors, resolveActor:trustedRequestActor });
// WARNING: none of these interfaces is an authenticated public HTTP route.
// runIntegrationWorkerTick(worker, approvedTenantIds) is invoked by a trusted scheduler.
```

For outbound webhooks, `makeOutboundWebhookHandler` refuses creation unless `authorizeEgress` is provided. That function must deny hosts resolving to private/link-local addresses, pin resolution to the transport, block redirects and apply tenant-specific policy. Simply returning `true` is suitable **only for simulated tests**, not for live network use. Keep unverified external connectors disabled until these controls and credential vault dependencies exist.

## Implementation update — bounded PostgreSQL runtime and panel

- `pg-pool-client.mjs` wraps a node-postgres-compatible pool: it reserves one connection for an entire transaction, commits/rolls back explicitly and discards connections after uncertain COMMIT/ROLLBACK outcomes. The connection string and pool setup are NOT managed here.
- `runtime.mjs` composes `createPostgresIntegrationStore`, `createIntegrationEngine`, `createIntegrationWorker`, and optionally a tenant-authorized connector manager/admin facade. It requires server-provided permission, worker actor and tenant allowlist functions. No cron or external API route is created.
- `postgres-connectors.mjs` stores connector **installation metadata** in the private SQL schema; only a vault reference is persisted, never the token/credential itself. The schema includes an RLS-enabled `connector_installations` table.
- `operator-panel.tsx` is a client-side React **component** for a future authenticated integrations-admin route. Its data loader and retry callback MUST be bound to server-side authorization; no standalone route, credential fetching or automatic public access is provided.
- Extra contract tests: `integration-pg-pool.test.mjs`, `integration-runtime.test.mjs`, `integration-postgres-connectors.test.mjs`, and static SQL safety assertions in `integration-schema.test.mjs`.

### Integration boundary before mounting the operator panel

The identity workstream must provide a trusted tenant-scoped actor resolver and enforce `integrations:read`, `integrations:manage`, and `integrations:retry` on every call. The frontend workstream does **not** need modification: the scoped panel can be embedded later by the authorized application route, with server-side callbacks. Do NOT expose the admin facade directly to unauthenticated browser JSON or a client-provided tenant ID.

### Connection-mode requirements

Use a trusted PostgreSQL driver capable of transaction-bound client checkout. The transaction-scoped advisory lock inside `postgres-store.mjs` and `FOR UPDATE SKIP LOCKED` must run within one database transaction. For hosted Supabase, choose an approved connection mode and verify pooler compatibility and TLS settings. For serverless transaction pooling, disable prepared statements and avoid session-level state or pipelining. Connections and credentials are provisioned only by the infra workstream. The runtime intentionally does not guess a Supabase project or apply migrations.

## QA activation (NOT performed)

1. Review `schema.sql` in the Frente 7 folder. Create a formally numbered migration through the approved Supabase CLI migration workflow **after** QA scope is verified. Do not apply this standalone file against production.
2. Confirm `garciloga_integrations` remains absent from exposed Data API schemas. It has NO tenant-facing grants or RLS policies; the server-side privileged role must be provisioned through separate authorization controls. Public clients must never hold privileged keys.
3. Install a same-connection transaction-capable PostgreSQL driver on the SERVER. The generic Supabase JS HTTP client is NOT a substitute for `db.transaction`.
4. Apply in isolated QA only, then execute `node --test tests/integration-*.test.mjs` and `npm run typecheck`; check RLS denial, duplicate/concurrent delivery, lease expiry, rollback and connector failure paths.
5. Integrate with the identity front ONLY through its published authorization contract. The worker schedule, private DB credential injection, operator UI and external network egress restrictions remain dependencies.

## Verification

- Core: **9/9 tests** executed against current branch source in a separate V8 behavioral verification harness.
- Catalog: **4/4 tests** executed against the fetched branch source in a separate V8 verification harness.
- Postgres adapter contract: **4/4 tests** executed against retrieved branch code in a V8 harness with a fake transaction client; SQL not executed.
- New bounded-runtime/pool adapter contract tests: **7/7** executed in isolated V8 verification (mocked PostgreSQL connection).
- Connector persistence adapter: **3/3** contract tests executed in isolated V8 verification.
- Isolated SQL static policy checks: **3/3** passed; these are NOT actual PostgreSQL DDL executions.
- Operator panel JSX/TypeScript and native Next.js build are **NOT verified**; the component is not mounted and must not be presented as live.
- Real PGlite/PostgreSQL tests: written in `tests/integration-postgres.test.mjs` but **NOT executed**. The current container cannot reach npm and has no installed PGlite; no privileged QA DB SQL was executed.
- Additional isolated V8 behavioral suites executed from GitHub source: worker **4/4**, admin **3/3**, versioned contracts **2/2**, webhooks **6/6** (with mocked crypto, Buffer and URL; **not** a native cryptographic test). The verified behaviors must be rerun under Node before security approval.
- Native Node suite **NOT executed** (private GitHub checkout unavailable in this local container; no CI runs on branch as last checked).
- Webhook cryptography/network tests **written but NOT executed**; therefore no production security assertion.
- Suggested native command: `node --test tests/integration-*.test.mjs`, then `npm run typecheck`.

## Pending (required before 100%)

- Apply/review isolated SQL schema against approved Supabase QA; execute live PGlite/PostgreSQL SQL tests, validate row-level security and lease locks under real concurrency. The durable adapter and runtime composition exist but no QA DB connection has been established.
- Wire the bounded worker into an approved scheduler and durable Postgres QA store; audit concurrent workers, lease expiry, retention/archival and external observability (worker module is in place).
- Vault-backed credential lifecycle, OAuth callback/rotation flows, verified external connector configuration.
- Real incoming authenticated API endpoint and a production network transport that enforces tenant outbound egress DNS/IP policy. The injected policy gate is implemented but cannot independently guarantee network security.
- Integrate versioned event contracts across producers and consumers, expand validation to nested object schema and multi-action workflows.
- Bind an authenticated tenant API to the isolated headless admin service and mount/typecheck the scoped React operator panel after the identity workstream publishes its authorization adapter.
- Native tests, integration and security test matrices, cross-workstream integration contracts and production readiness checks.

No edits to identity, CRM, HR, support, billing, email delivery or global infrastructure. No merges, PR, deployments or live external provider connections were initiated.
