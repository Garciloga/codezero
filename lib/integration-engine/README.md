# Frente 7 — Integration engine (isolated increment 1)
Status: foundational, not production-ready. Branch: `workstream/integration-engine`.

## Contracts
- Producers call `publish({id,tenantId,type,occurredAt?,payload}, actor)`, never modify producers.
- Operators call `upsertWorkflow`, `listRuns`, `retryDead`; workers call `processDue`.
- An **external** authorization function MUST check the requested permission and tenant. Deny by default.
- Registered handlers are explicit functions, never evaluated from user input. Each receives `idempotencyKey` stable across retries.
- Conditions support `eq`, `neq`, `in`, `exists` over a restricted `payload.path`.
- The store adapter interface: `saveWorkflow`, `workflowsFor`, atomic `ingest`, `claimDue`, lease-fenced `settle`, `listRuns`, `retryDead`.
- `ingest` MUST transactionally enforce unique `(tenant_id,event_id)`, per-tenant rate and run inserts. `claimDue` MUST lease with a lock (e.g., `FOR UPDATE SKIP LOCKED`). `settle` MUST compare lease token.
- Delivery guarantees: **at least once**, not exactly once. Handlers must deduplicate external side effects via stable idempotency keys.

## Existing limitations and blocked follow-up
- `createMemoryIntegrationStore` is **not** crash-safe, distributed, durable or suitable for production.
- Next: tenant-isolated durable persistence with RLS and privileged worker access, secure webhook ingress/egress with signature verification, protected credentials and egress allowlists, operator endpoints/panel, queue runner scheduling and tracing.
- Do not connect live providers or move production secrets into tests.
- Local scope intentionally excludes CRM, HR, Billing, support, identity, email delivery and global infrastructure changes.

## Test command
`node --test tests/integration-engine.test.mjs`

## Permission strings
`integrations:manage`, `integrations:publish`, `integrations:execute`, `integrations:read`, `integrations:retry`. External identity owns role mappings.
