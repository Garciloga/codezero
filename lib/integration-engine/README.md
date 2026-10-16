# Garciloga · Frente 7 · Integrations & automation engine

**Status:** partial functional implementation, NOT production ready.
**Branch:** `workstream/integration-engine` (isolated from all other workstreams).
**Owned paths:** `lib/integration-engine/*`, `tests/integration-*.test.mjs`.

## Implemented and versioned

- `core.mjs`: multi-tenant workflow registry; event contracts; safe trigger conditions; explicit handler allowlist; bounded JSON input; atomic in-memory event dedup; sliding-window tenant limits; leased execution; bounded exponential backoff; dead-letter state; manual replay; run and attempt history; sanitized error codes.
- `catalog.mjs`: connector metadata and tenant-scoped installation model. States differentiate `simulated`, `unverified`, `verified`, `verification_failed`, and `disabled`.
- `schema.sql`: isolated `garciloga_integrations` private PostgreSQL schema with three domain tables, unique event IDs, due-work indexes, private-access defaults and enabled RLS. This SQL file is NOT automatically run and was NOT applied to QA or production.
- `postgres-store.mjs`: alternate durable store using real PostgreSQL same-connection transactions, per-tenant transaction advisory locks, idempotent ingests, atomic rate limits, row-locked queue claims, fenced lease IDs, bounded run listings and manual dead-letter replay. Requires an injected privileged PostgreSQL driver (such as PGlite for tests).
- `webhooks.mjs`: inbound HMAC SHA-256 signature and timestamp checks; stable provider event IDs for engine dedup; outbound HMAC, allowlisted HTTPS host validation, no redirects, request timeout, secret references, HTTP failure categorization. **DNS/IP blocking must ALSO be enforced at egress** in production.
- Test suites: `tests/integration-engine.test.mjs`, `tests/integration-catalog.test.mjs`, `tests/integration-webhooks.test.mjs`, `tests/integration-postgres-contract.test.mjs` and `tests/integration-postgres.test.mjs`.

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

## QA activation (NOT performed)

1. Review `schema.sql` in the Frente 7 folder. Create a formally numbered migration through the approved Supabase CLI migration workflow **after** QA scope is verified. Do not apply this standalone file against production.
2. Confirm `garciloga_integrations` remains absent from exposed Data API schemas. It has NO tenant-facing grants or RLS policies; the server-side privileged role must be provisioned through separate authorization controls. Public clients must never hold privileged keys.
3. Install a same-connection transaction-capable PostgreSQL driver on the SERVER. The generic Supabase JS HTTP client is NOT a substitute for `db.transaction`.
4. Apply in isolated QA only, then execute `node --test tests/integration-*.test.mjs` and `npm run typecheck`; check RLS denial, duplicate/concurrent delivery, lease expiry, rollback and connector failure paths.
5. Integrate with the identity front ONLY through its published authorization contract. The worker schedule, private DB credential injection, operator UI and external network egress restrictions remain dependencies.

## Verification

- Core: **7/7 tests** executed against the fetched branch source in a separate V8 verification harness.
- Catalog: **4/4 tests** executed against the fetched branch source in a separate V8 verification harness.
- Postgres adapter contract: **4/4 tests** executed against retrieved branch code in a V8 harness with a fake transaction client; SQL not executed.
- Real PGlite/PostgreSQL tests: written in `tests/integration-postgres.test.mjs` but **NOT executed**. The current container cannot reach npm and has no installed PGlite; no privileged QA DB SQL was executed.
- Native Node suite **NOT executed** (private GitHub checkout unavailable in this local container, no CI runs on branch).
- Webhook cryptography/network tests **written but NOT executed**; therefore no production security assertion.
- Suggested native command: `node --test tests/integration-*.test.mjs`, then `npm run typecheck`.

## Pending (required before 100%)

- Apply/review isolated SQL schema against approved Supabase QA; execute live PGlite/PostgreSQL SQL tests and validate lock/RLS behavior. The durable adapter is committed but not yet operationally verified or wired to a worker.
- Production worker scheduling/observability, audited retries and run retention policy.
- Vault-backed credential lifecycle, OAuth callback/rotation flows, verified external connector configuration.
- Real incoming authenticated API endpoint, outbound egress DNS/IP policy and replay-hardening across distributed workers.
- Versioned connector/event contracts, multi-action workflows and safe schema validation.
- Protected tenant administration API and connected admin UI.
- Native tests, integration and security test matrices, cross-workstream integration contracts and production readiness checks.

No edits to identity, CRM, HR, support, billing, email delivery or global infrastructure. No merges, PR, deployments or live external provider connections were initiated.
