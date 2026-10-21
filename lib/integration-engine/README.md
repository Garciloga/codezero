# Garciloga · Frente 7 · Integrations & automation engine

**Status (2026-10-21):** production wiring complete behind `GARCILOGA_INTEGRATIONS_ENABLED` (off by default). See "Production runtime" below; the historical log that follows documents earlier cycles.
**Branch:** `workstream/integration-engine` (isolated from all other workstreams).
**Owned paths:** `lib/integration-engine/*`, `tests/integration-*.test.mjs`.

## Implemented and versioned

- `action-timeout.mjs`: bounded abortable action execution, sanitized timeout/cancellation codes and cooperative AbortSignal contract.
- `core.mjs`: multi-tenant workflow registry; event contracts; safe trigger conditions; explicit handler allowlist; bounded JSON input; atomic in-memory event dedup; sliding-window tenant limits; leased execution; bounded exponential backoff; dead-letter state; manual replay; run and attempt history; sanitized error codes.
- `catalog.mjs`: connector metadata and tenant-scoped installation model. States differentiate `simulated`, `unverified`, `verified`, `verification_failed`, and `disabled`.
- `schema.sql`: isolated `garciloga_integrations` private PostgreSQL schema with four domain tables, unique event IDs, due-work indexes, private-access defaults and enabled RLS. Applied **only to Supabase `garciloga-qa`** on 2026-10-16; never to production.
- `postgres-store.mjs`: alternate durable store using real PostgreSQL same-connection transactions, per-tenant transaction advisory locks, idempotent ingests, atomic rate limits, row-locked queue claims, fenced lease IDs, bounded run listings and manual dead-letter replay. Requires an injected privileged PostgreSQL driver (such as PGlite for tests).
- `webhooks.mjs`: inbound HMAC SHA-256 signature and timestamp checks; stable provider event IDs for engine dedup; outbound HMAC, allowlisted HTTPS host validation, no redirects, request timeout, secret references, HTTP failure categorization. Outbound delivery now **requires** an injected `authorizeEgress({tenantId,destination})` policy and fails closed; production policy MUST enforce tenant-specific resolved IP restrictions at the same transport (DNS prechecks alone do not prevent rebinding).
- `egress-addresses.mjs`: independently testable Node public IPv4 and strict DNS record acceptance policy; rejects malformed/private/mixed-private lookup results.
- `egress.mjs`: Node-only hardened HTTPS transport, with strict hostname allowlist, request-level DNS lookup pinned to the TLS socket, public IPv4-only policy, no redirects/proxy/agent reuse, TLS certificate verification, response size limit and bounded timeout. Only `makeHardenedOutboundWebhookHandler` composes policy, vault resolver and pinned network transport; the basic `makeOutboundWebhookHandler` now rejects missing transport rather than silently defaulting to global fetch. IPv6 egress is intentionally disabled pending an audited range policy. **No real HTTPS network test has run yet.**
- `qa-lease-smoke.sql`: QA-only, reversible PostgreSQL transaction using the exact `settle` SQL from `postgres-store.mjs`. Verifies stale/foreign lease rejection, valid success, dead-letter outcome and audit history.
- `worker.mjs`: bounded worker invocation with a trusted server actor resolver, tenant allowlist, per-process concurrency guard, cancellation between batches, max rounds/duration, redacted metrics and explicit `runIntegrationWorkerTick` scheduling boundary. It is NOT a cron scheduler or durable distributed lock.
- `admin.mjs`: protected headless operator facade with trusted actor resolution, tenant-bound commands, connector configuration, limited workflow execution history and diagnostic projections excluding raw payload and action configuration. The HTTP adapter and JSX component are separate domain modules, not yet mounted as authenticated application endpoints.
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

For inbound key rotation, `resolveSecret({tenantId,providerId})` can return either an active key string or ephemeral `{activeSecret,previousSecret,previousValidUntilSeconds}`. Previous key expiry is mandatory and capped at 24 hours. Never store actual keys in workflows or connector installation rows.

For outbound webhooks, `makeOutboundWebhookHandler` refuses creation unless `authorizeEgress` is provided. That function must deny hosts resolving to private/link-local addresses, pin resolution to the transport, block redirects and apply tenant-specific policy. Simply returning `true` is suitable **only for simulated tests**, not for live network use. Keep unverified external connectors disabled until these controls and credential vault dependencies exist.

## Implementation update — bounded PostgreSQL runtime and panel

- `pg-pool-client.mjs` wraps a node-postgres-compatible pool: it reserves one connection for an entire transaction, commits/rolls back explicitly and discards connections after uncertain COMMIT/ROLLBACK outcomes. The connection string and pool setup are NOT managed here.
- `runtime.mjs` composes `createPostgresIntegrationStore`, `createIntegrationEngine`, `createIntegrationWorker`, and optionally a tenant-authorized connector manager/admin facade. It requires server-provided permission, worker actor and tenant allowlist functions. No cron or external API route is created.
- `postgres-connectors.mjs` stores connector **installation metadata** in the private SQL schema; only a vault reference is persisted, never the token/credential itself. The schema includes an RLS-enabled `connector_installations` table.
- `operator-panel.tsx` is a client-side React **component** for a future authenticated integrations-admin route. Its data loader and retry callback MUST be bound to server-side authorization; no standalone route, credential fetching or automatic public access is provided.
- `admin-http.mjs` exposes a framework-neutral HTTP **handler contract** with fail-closed server session and CSRF/origin verification hooks, bounded JSON parsing, command allowlist, no-store responses and sanitized error codes. No public route is mounted.
- `qa-smoke.sql` is a reversible QA-only SQL script testing tenant isolation, event deduplication, leasing, opaque secret-ref checks and role restrictions. It finishes with `ROLLBACK`.
- Extra contract tests: `integration-pg-pool.test.mjs`, `integration-runtime.test.mjs`, `integration-postgres-connectors.test.mjs`, and static SQL safety assertions in `integration-schema.test.mjs`.

### Integration boundary before mounting the operator panel

The identity workstream must provide a trusted tenant-scoped actor resolver and enforce `integrations:read`, `integrations:manage`, and `integrations:retry` on every call. The frontend workstream does **not** need modification: the scoped panel can be embedded later by the authorized application route, with server-side callbacks. Do NOT expose the admin facade directly to unauthenticated browser JSON or a client-provided tenant ID.

### Connection-mode requirements

Use a trusted PostgreSQL driver capable of transaction-bound client checkout. The transaction-scoped advisory lock inside `postgres-store.mjs` and `FOR UPDATE SKIP LOCKED` must run within one database transaction. For hosted Supabase, choose an approved connection mode and verify pooler compatibility and TLS settings. For serverless transaction pooling, disable prepared statements and avoid session-level state or pipelining. Connections and credentials are provisioned only by the infra workstream. The runtime intentionally does not guess a Supabase project or apply migrations.

## QA verification — executed 2026-10-16

- Target: independent Supabase project **`garciloga-qa`** only; the main `codezero` database was not touched.
- Applied migration: **`integration_engine_private_qa`** using the corrected, branch-owned `schema.sql`.
- The initial corrupted connector DDL was caught before any schema changes; it was fixed at commit `3e5be90`. A complete reversible 4-table DDL dry-run subsequently passed before the migration.
- After application, PostgreSQL catalog inspection confirmed **four private, RLS-enabled tables** (`workflows`, `events`, `runs`, `connector_installations`). Both `anon` and `authenticated` lack schema USAGE and table SELECT.
- Executed the branch-owned `qa-smoke.sql` against real PostgreSQL 17.11: result **PASS**, testing tenant-specific duplicate delivery, one-tenant-only queue claim/lease, rejected invalid secret reference, and deny-by-default API roles. Confirmed **zero fixture rows remained** in all four tables after rollback.
- Supabase security advisor reports `rls_enabled_no_policy` INFO for the four tables. **This is intentional deny-by-default** for the unexposed private schema, not permission to add open policies. [Supabase advisor guidance](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).
- Not executed: native Node/PGlite suite, application-to-QA server database connection, concurrent multi-client contention, live outbound requests and frontend production build. Do not treat the SQL smoke test as proof of end-to-end runtime readiness.

For rollout: use a trusted PostgreSQL server client and the `createPostgresIntegrationRuntime` composition function. This environment currently has a schema but **no running worker, cron job, authenticated public endpoint or live connector**. Production remains unchanged.


## Reliability hardening — queue contention cycle (2026-10-16)

- In `postgres-store.mjs`, exhausted-lease dead-letter cleanup now uses
  `FOR UPDATE SKIP LOCKED LIMIT 200` inside the transaction. This prevents
  a tenant's cleanup operation from scanning/locking an unlimited backlog or
  waiting for rows held by another active worker.
- In `worker.mjs`, `runIntegrationWorkerTick` isolates failures per tenant,
  returns sanitized `{tenantId,outcome:"failed",code}` results, and continues
  servicing other authorized tenants without exposing connector messages.
- `qa-contention.mjs` provides `verifyQaQueueLocking({pool,confirmQa})`.
  The explicitly QA-gated function requires **two distinct PostgreSQL
  connections** and deterministically verifies a single row cannot be claimed
  while held by another transaction, then confirms it can be claimed after
  rollback. Fixtures are scoped and cleaned in `finally`. It is NOT
  scheduled, mounted, connected to a database pool, or executed against QA yet.
- Contract testing: **5/5** PostgreSQL adapter tests, **6/6** worker
  tests and **3/3** QA contention harness tests passed against retrieved
  branch sources in isolated V8 test harnesses with mocked DB or timers.
- Against the real PostgreSQL 17 QA database, `PREPARE`/`EXPLAIN`
  succeeded for the adapter's row-claim, settlement, manual replay and
  new bounded dead-letter SQL, without mutating user records.
- Two different PostgreSQL QA sessions completed a transaction-level advisory
  lock test; however, their observed timing did not prove overlap. A second
  attempt to claim one fixture run via two connector calls yielded claims
  **at separate times**. That is INCONCLUSIVE as a competing-worker test.
  All fixtures were subsequently deleted; an audit found **0 remaining
  `qa-front7-%` fixture rows** in the four private tables.
- Still required: execute the deterministic harness with an approved
  long-lived QA `pg.Pool` or equivalent that preserves simultaneous client
  transactions. Do not count that E2E concurrency criterion as passed.

## Reliability update — retention and signing rotation (2026-10-16)

- `retention.mjs` adds a **separate trusted-server** cleanup function with
  `integrations:maintenance` authorization. Default limits retain completed or
  dead runs for **90 days** and deduplicated event IDs for **180 days**, with
  allowed policy days 30–3650 and an event retention period no shorter than
  the run retention period. It deletes at most **500** final runs and **500**
  unreferenced events per transaction, using `FOR UPDATE SKIP LOCKED` and
  parameterized tenant predicates. Queued/running jobs and referenced events
  cannot be purged. Actual scheduling remains unimplemented and intentionally
  requires independent operational approval.
- `runtime.mjs` exposes a `retention` service, **not** an automatic
  call on `runTick` or an HTTP endpoint. The identity domain must explicitly
  map the new `integrations:maintenance` privilege to a trusted operator.
- The QA PostgreSQL 17 database **successfully prepared and planned** both
  retention statements. A real rolled-back QA SQL transaction returned
  **PASS**, proving old completed runs and orphaned events were removed inside
  the test transaction while an older queued run, its referenced event, and a
  second tenant's event were preserved. These tests leave **no persistent
  fixture data**.
- `tests/integration-retention.test.mjs` passed **4/4** isolated contract
  tests and runtime composition passed **4/4** isolated tests against the
  actual fetched branch source, both with mocked database objects.
  `tests/integration-retention-postgres.test.mjs` adds PGlite regression
  coverage but has **not yet been executed** in a native Node environment.
- `webhooks.mjs` now accepts an ephemeral vault resolver response
  `{activeSecret, previousSecret, previousValidUntilSeconds}` in addition
  to the legacy single secret string. Previous keys require an explicit expiry
  no more than 24 hours ahead; after expiry old signatures fail. Neither
  plaintext signing key nor token is persisted as a connector configuration.
  Signing rotation passed **8/8** behavior checks in a JS harness with mock
  crypto. Actual Node crypto tests remain pending.
- **Operational tradeoff:** deleting old deduplication event rows permits replay of those IDs outside the retention window. The signed-occurrence timestamp check now rejects old inbound events by default (24 hours), while other producer integrations must apply equivalent safeguards. At-least-once delivery remains the guarantee; downstream handlers must be idempotent.

## Egress and webhook replay hardening — 2026-10-16

- `tests/integration-egress.test.mjs`: **6/6** isolated harness checks passed for private/reserved IPv4 denial, DNS answer validation, pinned public address, TLS validation flags, response size bounds, policy-first secret access and redirect classification. DNS, HTTPS and crypto were **simulated** in these checks; this is not proof of secure live outbound delivery.
- `tests/integration-webhooks.test.mjs`: **9/9** checks passed in a separate JS harness with mocked HMAC/URL objects, including required transport, key rotation, strict signed `occurredAt` and age controls. Native Node HMAC testing is still pending.
- `makeIncomingWebhookConsumer` now requires a signed `occurredAt` string. Events older than **24 hours** or more than **5 minutes in the future** are rejected by default, with bounded provider-specific configuration. This limits replay risk after event deduplication retention expires. Provider adapters must supply an accurate occurrence timestamp, or delivery will fail closed.
- Ran `qa-lease-smoke.sql` against the independent PostgreSQL 17 Supabase **`garciloga-qa`** database: **PASS**. An incorrect lease or tenant could not settle a run; valid lease succeeded and nonretryable failure entered the dead-letter state with bounded history. A separate read confirmed **zero fixture rows** after `ROLLBACK`.
- No external network calls, live secrets, public routes, migrations to production, merges or deployments were performed.

## Native-Node DNS policy hardening — 2026-10-16

- The IP-address filter is now isolated in `egress-addresses.mjs` and consumed
  by `egress.mjs`. It rejects non-public IPv4, IPv6-only DNS, malformed
  answers, DNS responses containing **any** private IPv4, and more than 32
  answers. It selects a single vetted public IPv4 that must be pinned to the
  HTTPS socket lookup; certificate verification still uses the original host.
- **2/2 Node 22 native tests passed locally** for an equivalent, self-contained
  policy implementation before it was committed to GitHub. The GitHub branch's
  `tests/integration-egress-addresses.test.mjs` contains the corresponding
  tests, but the complete private checkout was not run locally.
- A second boundary bug was corrected in `webhooks.mjs`: previous generic
  exception handling converted permanent DNS/oversized-response denials back
  into retryable network errors. Now `EGRESS_DENIED`,
  `EGRESS_RESPONSE_LIMIT` and `EGRESS_ABORTED` remain non-retryable from
  the HTTPS transport **through** the workflow handler. Temporary DNS failures
  remain retryable without exposing resolver internals.
- The latest **8/8 isolated V8 egress behavior checks passed**, including
  permanent denial propagation through the hardened webhook handler; mocks
  replaced DNS, TLS, and HTTP, so no real network security certification has
  occurred. Changes remain confined to Frente 7.
- Still required before production: native end-to-end HTTPS/TLS certificate
  and DNS-pinning tests using controlled network fixtures; no external
  connector should be enabled solely from mock-based evidence.

## Action execution deadlines — verified 2026-10-16

- `action-timeout.mjs` enforces a **real wall-clock limit** for every connector
  action. An `AbortSignal` is passed to handlers for cooperative cancellation.
  Late promises are safely observed; timeout or cancellation produces sanitized
  `ACTION_TIMEOUT` / `ACTION_CANCELLED` codes and retryable outcomes.
- The engine defaults to `actionTimeoutMs = min(20000, floor(leaseMs * 0.75))`
  and rejects action timeouts not shorter than the lease. The trusted
  `runtime.mjs` allows explicitly configuring `actionTimeoutMs`.
- `worker.mjs` now passes an absolute wall deadline and cancellation signal
  into `processDue`. The engine reduces a running action's timeout to fit
  that deadline and refuses to start a further action when the remaining budget
  is too small. Any already-claimed but unstarted job is recovered after its
  lease expires, not incorrectly settled.
- **Important:** a timed-out handler may still execute code if it ignores its
  `AbortSignal`. A live provider might therefore receive a late duplicate.
  Stable idempotency keys and provider-side deduplication remain mandatory;
  this is not a process kill and does not guarantee exactly-once side effects.
  Database queries likewise require independent per-query timeouts.
- The engine now reports `unsettled` if a worker's storage settlement fails
  (for example after lease expiry), rather than reporting success. Workflow
  condition validation is exhaustive even if an earlier condition mismatches.
- **Native execution:** `node --test` with Node 22 passed **5/5** tests for
  the exact `action-timeout.mjs` source. The local source Git blob SHA
  `e0a75e5540ee9514daf8ad1677193ff463acee21` matched the GitHub blob.
- **Behavioral checks:** **21/21** current engine and worker tests passed in
  a V8 harness with real timers and an AbortController polyfill. The
  runtime's PostgreSQL composition passed **4/4** further tests with a fake
  transaction client. The complete private repository's native Node suite
  is still NOT run.
- **Real QA database:** `qa-action-timeout-smoke.sql` executed against
  PostgreSQL on `garciloga-qa`: **PASS** for timeout going back to `queued`,
  code `ACTION_TIMEOUT`, lease reset and rejection of stale settlement.
  After `ROLLBACK`, an independent query confirmed **zero** fixture rows.

## Just-in-time PostgreSQL leasing — verified 2026-10-16

- Fixed a correctness defect: `processDue` previously claimed a whole
  `batchSize` of runs and then invoked handlers **sequentially**. A slow
  first handler could expire leases on unstarted later jobs, allowing duplicate
  execution by other workers. It now claims **one run immediately before
  each action**, up to the same configured batch size.
- To prevent a second defect, the engine sends `excludeRunIds` containing
  earlier attempts in the current batch. Both memory and PostgreSQL stores
  exclude these IDs from new claims. PostgreSQL applies a bounded,
  parameterized `AND NOT (id = ANY($6::text[]))` filter **before** acquiring
  `FOR UPDATE SKIP LOCKED` leases, with a maximum of 50 excluded IDs.
  This avoids retrying one newly expired job multiple times within a single
  batch and prematurely exhausting its attempt budget.
- The engine now subtracts actual **DB claim round-trip time** from its
  action/lease budget and declines to launch a handler if fewer than 50 ms
  safely remain. A claimed but unstarted job remains recoverable after the
  lease expires; it is never marked successful without executing.
- **32/32** refreshed isolated V8 behavioral/contract tests passed against
  the current fetched GitHub branch sources: **26** core/worker and **6**
  PostgreSQL adapter tests. The checks used fake database clients and
  polyfilled cancellation where necessary; not the complete native Node suite.
- **Real PostgreSQL QA:** the reversible `qa-jit-claim-smoke.sql` executed
  against `garciloga-qa` and returned **PASS**. With two queued jobs and an
  expired first lease, the bound exclusion prevented re-claiming the first
  job; the second was claimed instead, and each job had exactly one attempt.
  The script ends in `ROLLBACK`; it does not modify production.
- Remaining requirement: execute the native Node/PGlite suite and run
  `qa-contention.mjs` on **two simultaneously held PostgreSQL sessions**.
  This QA query-level check does not by itself prove two-worker contention,
  remote-provider idempotency, or exactly-once delivery.

## PostgreSQL transaction limits and true-contention preparation — 2026-10-16

- `pg-pool-client.mjs` applies transaction-local PostgreSQL
  `statement_timeout` (default **15s**) and `lock_timeout` (default
  **3s**) using parameterized `set_config(...,true)` on the checked-out
  connection. Settings do not escape a committed/rolled-back transaction or
  alter the global database, role or another tenant's session.
- The adapter now routes **standalone queries through a bounded transaction**,
  not bare `pool.query()`. This covers settlement, reads and updates as well
  as atomic ingest and queue operations. `runtime.mjs` exposes the
  `postgresTimeouts` option to trusted callers and rejects attempts to
  apply that option to an unrelated injected DB adapter.
- **8/8** adapter tests and **5/5** runtime tests passed in an isolated V8
  verification harness using the exact fetched branch code and mocked
  connection clients. Real PostgreSQL QA independently confirmed that
  `set_config('statement_timeout','15000ms',true)` and
  `set_config('lock_timeout','3000ms',true)` yielded **15s / 3s** within a
  reversible transaction. These are not native Node end-to-end tests.
- `qa-contention.mjs` now tests the **actual production atomic
  `WITH due ... UPDATE ... FOR UPDATE SKIP LOCKED ... RETURNING` claim**
  rather than a simplified SELECT. It opens two distinct PostgreSQL
  sessions, binds tenant IDs, uses transaction-local 6s/2s safeguards and
  rolls back/deletes QA fixtures. `tests/integration-qa-contention.test.mjs`
  passed **4/4** isolated tests, including a strict source-level assertion
  preventing divergence from `postgres-store.mjs`. PostgreSQL QA accepted
  and planned the exact six-parameter claim query with `PREPARE/EXPLAIN`.
- **Still not proven:** two truly simultaneous external PostgreSQL
  connections and the full native `node --test` suite. The connected SQL
  interface does not retain independent session transactions across calls;
  no unrestricted production credentials or hosted QA connection string
  were accessed. Do not enable live connectors or certify the module until
  the authenticated QA runtime supplies an approved pool of at least two
  connections and executes the concurrency probe.
- Connection acquisition timeout and `pg.Pool` configuration are owned by
  the infrastructure workstream; statement timeouts begin only after a
  checked-out client runs the bounded SQL. The current repository package
  does **not** declare `pg` as a dependency; an approved driver integration
  is still outstanding. No global dependency files were changed.

## Input validation and pool checkout hardening — 2026-10-16

- Workflow filter JSON is now bounded to **8 KiB total**, not just the
  existing maximum of **16 clauses / 25 list values**. Comparison values
  are limited to null, boolean, finite number or a string up to 512 UTF-16
  code units. Arrays for `in` contain only those scalar types; nested
  objects and oversized values are rejected before saving the workflow.
- Crucially, filter values are validated **before** JSON serialization:
  `NaN` or `Infinity` no longer silently convert to `null`. The general
  event/configuration JSON validator likewise rejects non-finite numbers,
  unsupported object types (Date, Map, typed arrays), undefined/function/
  symbol values, and cyclic data before serializing. API JSON-compatible
  payloads continue working.
- `pg-pool-client.mjs` adds an explicit **5s default connection acquisition
  deadline**, configurable as `acquireTimeoutMs` (50–30000 ms). When a pool
  checkout resolves after this deadline, the late client is released with
  `release(true)` without executing any SQL. The check complements — but
  does **not** replace — the transaction-local statement/lock timeouts or
  the underlying PostgreSQL driver's transport timeouts.
- **Verification:** 29/29 isolated engine+worker behavior checks,
  10/10 isolated PostgreSQL pool adapter checks, and 5/5 isolated runtime
  composition checks passed against the exact GitHub branch sources with
  mocked DB clients. The tests exercise real timer behavior where supported.
  These are **not** a native execution of the complete repository suite,
  nor evidence of independent live PostgreSQL worker connections.
- No production or QA schema migrations were introduced in this cycle.
  Native CI remains unavailable on this branch; retain the two-session QA
  contention and authenticated server/vault integration gates as pending.

## Fenced external connector verification — executed 2026-10-16

- A real race existed: `createConnectorManager.verify` took a snapshot,
  awaited a remote check, then used unconditional `store.put`. A delayed
  result could resurrect a connector that an administrator disabled or
  reconfigured while the network request was in flight.
- Both stores now maintain a monotonic per-installation `generation`.
  `configure` advances it, `disable` is a single atomic state update, and
  `finishVerification` is **compare-and-swap** against the observed
  generation and `enabled=true`. Stale results fail with
  `VERIFICATION_STALE`, including when the new installation uses the same
  opaque vault reference.
- `schema.sql` includes `generation bigint NOT NULL DEFAULT 0` plus an
  idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` for existing QA
  installations. Applied the **single additive column change in Supabase
  `garciloga-qa` only**, not production. The private schema and RLS
  protections remain unchanged.
- `qa-connector-fencing-smoke.sql` was executed on real PostgreSQL QA
  and returned **PASS**. It checked stale verification after disabling,
  reconfiguration with an identical credential reference, successful
  current-generation verification and tenant isolation. It ended with
  `ROLLBACK`; a separate audit confirmed **0 fixture rows**.
- **10/10** isolated catalog and PostgreSQL connector contract tests passed.
  **6/6** static schema tests passed. New native PGlite regression tests in
  `tests/integration-connector-fencing-postgres.test.mjs` are committed but
  **have not been executed** in the full repository Node environment.
- This hardens connector-state management; it is **not** completion of the
  external vault resolver, authenticated UI, or live provider verification.

## Fail-closed authorization and admin response hardening — 2026-10-17

- Two separate authorizers (`createIntegrationEngine` and
  `createConnectorManager`) previously accepted any truthy result.
  The permission boundary now requires the callback to return **exactly
  the boolean `true`**, matching the worker, egress and retention
  contracts. Results such as `{allow:false}`, strings or other objects
  are rejected as `FORBIDDEN`.
- `createConnectorManager.listInstallations` previously spread arbitrary
  DB/vault records into the administrative response. It now uses a strict
  allowlist: `connectorId`, `enabled`, `status`, `lastCheckedAt`, and
  a masked `secretRef`. Unexpected future columns such as token, key,
  credential or internal metadata **cannot** appear in the response.
- The framework-neutral `admin-http.mjs` now maps **only explicitly
  declared public error codes**. Unknown upstream error codes, including
  connector/vault internal identifiers, become `INTERNAL_ERROR` (500).
  `VERIFICATION_STALE` is an expected non-secret conflict (409); known
  invalid input errors map to 400.
- Against current GitHub branch source, **44/44** V8 behavioral tests for
  core, workers, catalog and admin HTTP passed with injected fake
  dependencies. Regression cases exercise a truthy object authorizer,
  additional secret-like fields injected into an installation, and
  arbitrary upstream error codes.
- Read-only QA verification confirmed four private integration tables
  with RLS on all four, no schema USAGE for `anon` or `authenticated`,
  and no leftover `qa-f7-%` or `qa-front7-%` run/connector fixtures.
  No database migration, production deployment, merge, or live
  credential access occurred in this cycle.
- Full native Node / real two-session PostgreSQL concurrency / authenticated
  route and vault E2E gates remain open.

## Webhook cancellation and strict outbound request boundary — 2026-10-17

- `makeOutboundWebhookHandler` now accepts the `AbortSignal` supplied
  by the integration engine and combines it with a bounded per-request
  timeout using Node 22 `AbortSignal.any`. Before any policy, vault or
  network interaction, already-cancelled work is rejected. Cancellation
  arriving while authorization/secret resolution is pending is checked
  again before the next privileged operation.
- For an in-flight request the combined signal is passed to the HTTPS
  transport. Cancellation is reported as sanitized `ACTION_CANCELLED`
  with `retryable:true`; late successful responses do **not** turn
  cancelled work into a successful settlement. This is cooperative
  cancellation, not a guarantee that a remote provider did not already
  process the request; downstream idempotency remains mandatory.
- `makeIncomingWebhookConsumer` now rejects malformed tenant IDs or an
  actor/tenant mismatch **before** loading tenant signing keys from the
  resolver. The trusted host must still supply and authenticate the actor.
- The Node-only pinned HTTPS transport allows exactly the application
  JSON content type, a valid Garciloga signature header, idempotency key,
  and optional bounded event ID. It refuses unknown headers including
  Authorization, Cookie, Proxy-Authorization and X-Forwarded-For, as well
  as duplicate names, CRLF/control bytes and malformed signature
  values. The connection and DNS safeguards remain in place.
- An isolated header-validation regression initially failed because of
  over-escaped regular expressions; the code was corrected and the
  **entire affected behavioral harnesses re-ran PASS: 14/14 webhook and
  9/9 HTTPS tests** against the latest GitHub sources. HMAC, URL, TLS and
  HTTP transport were simulated in those harnesses; **not a native full
  Node or live TLS integration certification**.
- A separate **native Node 22 API check passed** confirming that
  `AbortSignal.any` propagates an aborted worker signal. It did not
  execute the private repository's entire test suite.
- No production/live credential access, connector deployment, other
  workstream edits, or QA schema mutation occurred in this cycle.

## Verification

- Core: **15/15 tests** currently verified in the V8 behavioral harness (historical suite plus newly added deadlines, cancellation and condition validation).
- Catalog: **4/4 tests** executed against the fetched branch source in a separate V8 verification harness.
- Postgres adapter contract: **4/4 tests** executed against retrieved branch code in a V8 harness with a fake transaction client; SQL not executed.
- New bounded-runtime/pool adapter contract tests: **7/7** executed in isolated V8 verification (mocked PostgreSQL connection).
- Connector persistence adapter: **3/3** contract tests executed in isolated V8 verification.
- Isolated SQL static policy checks: **5/5** passed, now including a lexical check that rejects unterminated strings, malformed parentheses and repeated RLS declarations. **Additionally, real PostgreSQL QA DDL and transactional smoke tests passed** (independent of the static suite).
- Operator panel JSX/TypeScript and native Next.js build are **NOT verified**; the component is not mounted and must not be presented as live.
- Real standalone PostgreSQL QA schema and `qa-smoke.sql`: **executed successfully** via the Supabase QA connection. The PGlite Node test suite in `tests/integration-postgres.test.mjs` is **still NOT executed** (private checkout and local PGlite installation unavailable).
- Additional isolated V8 behavioral suites executed from GitHub source: worker **6/6**, admin **3/3**, versioned contracts **2/2**, webhooks **9/9** (with mocked crypto, Buffer and URL; **not** a native cryptographic test). The verified behaviors must be rerun under Node before security approval.
- Native Node suite **NOT executed** (private GitHub checkout unavailable in this local container; no CI runs on branch as last checked).
- HTTP administration contract: **5/5 isolated V8 tests** passed (session, CSRF/origin verification, input limits, forgery rejection and sanitized responses). This is **not** an integration test against a mounted real HTTP endpoint.
- Webhook native cryptography/network tests **written but NOT executed**; therefore no production security assertion.
- Suggested native command: `node --test tests/integration-*.test.mjs`, then `npm run typecheck`.

## Pending (required before 100%)

- SQL schema is now provisioned and smoke-tested **in QA only**. Still run native PGlite/Node and multi-client transaction/lock tests, then wire the actual server-side driver to the QA database. A schema alone is not a running integration service.
- Wire the bounded worker into an approved scheduler and durable Postgres QA store; audit concurrent workers, lease expiry, retention/archival and external observability (worker module is in place).
- The incoming webhook **signing-key overlap** is implemented at the interface level; still needs an actual tenant-scoped vault resolver, native HMAC tests, OAuth callback/token lifecycle, and verified external connector configuration.
- Real incoming authenticated API endpoint and native Node/HTTPS tests of the new `egress.mjs` pinned-address transport, including actual TLS verification and DNS rebinding under controlled test infrastructure. The implementation is present but unvalidated on a live network; do not enable external connectors until verified.
- Integrate versioned event contracts across producers and consumers, expand validation to nested object schema and multi-action workflows.
- Mount the new `admin-http.mjs` handler and `operator-panel.tsx` **only after** receiving the identity workstream's session and CSRF/origin adapters. Then typecheck/build the React panel and run E2E authorization tests.
- Finish native Node integration/security suites and the HTTPS/TLS E2E network harness; integrate the identity, vault and cross-workstream contracts before production readiness.

No edits to identity, CRM, HR, support, billing, email delivery or global infrastructure. No merges, PR, deployments or live external provider connections were initiated.


## Production runtime — completed 2026-10-21

All "Pending (required before 100%)" items above are resolved as follows:

| Pending item | Resolution |
| --- | --- |
| Durable store wired to a real server driver | `supabase-rpc-store.mjs` implements the exact store, connector-store and retention contracts over PostgreSQL functions (`supabase/migrations/20261021130000_integration_engine_f7_runtime.sql`). Each store operation is ONE SQL function = ONE transaction, preserving the per-tenant advisory lock, `FOR UPDATE SKIP LOCKED`, fenced lease IDs and bounded DLQ fencing of `postgres-store.mjs`. No pg driver, pooler or extra DB credential is needed; only `service_role` can execute the functions and the schema stays unexposed. |
| Native Node / PGlite suites | Executed natively: `node --test tests/integration-*.test.mjs` (all pass), plus `tests/integration-rpc-store-postgres.test.mjs` running the original engine end-to-end on real PostgreSQL. |
| Approved scheduler | `/api/integrations/worker` (Bearer `CRON_SECRET` or `INTEGRATIONS_WORKER_SECRET`, ≥32 chars) runs `runIntegrationWorkerTick` for tenants returned by `gi_due_tenants` (database-derived, enabled companies only) and bounded retention. Every minute via `pg_cron` + `pg_net` (`supabase/templates/integration_worker_schedule.sql`); daily Vercel Cron fallback (Hobby plan limit). New product/inbound events also trigger an immediate bounded tick. |
| Identity integration | Tenant = `organizations.id` of an active company with a valid contract. Human actors come only from the server-verified membership (`companyContext`): owner/admin → read, manage, retry, publish; manager → read; learners none. Service actors (worker/producer/inbound/retention) are built only in `garciloga-runtime.mjs`. |
| Tenant-scoped vault resolver | Supabase Vault via `gi_secret_read/gi_secret_store` with fixed names `gi.<tenant uuid>.<ref>`: a reference can never reach another company or platform secrets. Signing secrets are generated server-side and shown once. |
| Egress policy + HTTPS/TLS E2E | Per-company `egress_allowlist` (managed by company owner/admin) is the transport allowlist; `authorizeEgress` also requires the `webhook` connector enabled. `tests/integration-garciloga-runtime.test.mjs` performs real HTTPS/TLS deliveries to a local server: valid signed delivery, untrusted certificate rejected (retryable), private DNS answer denied (DLQ), unapproved host denied, 5xx retried. |
| Mounted admin endpoint and panel | `/api/company/[org]/integrations/[operation]` mounts `admin-http.mjs` with server context and origin verification (+ rate limit and audit log). `/teams/[org]/integrations` embeds `operator-panel.tsx` and setup forms; translated EN/PT/FR. |
| Event contracts across producers | `member.joined` (IDs only) and `integration.test` are validated against `contracts.mjs` before publishing. Inbound events are bounded by core limits. |
| Observability | `garciloga_integrations.worker_ticks` heartbeat and `/api/integrations/health` (503 on backlog >10 min, stuck leases, or worker silent >15 min). |

Still out of scope: OAuth connectors and native SaaS connectors (integrate via signed webhooks); IPv6 egress (intentionally disabled).
