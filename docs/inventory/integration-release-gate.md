# Inventory 360° — integration and release gate

Status: draft. No production merge, deployment, Stripe change or production SQL is authorized by this document.

## Verified in QA
- Search and cursor pagination for asset and stock registers, including custody, serial, physical/reserved/available quantities, permission checks.
- Existing RPCs for operational workflows and workspace access; SQL checks run with rollback fixtures and simulated authenticated claims.
- Direct table access intentionally closed. Recheck security advisors before release.

## Required before release
1. Obtain a real checkout of the branch and reconcile main without replacing newer changes. Install the locked dependencies with npm ci. Read the relevant installed Next.js documentation in node_modules/next/dist/docs/ as required by AGENTS.md.
2. Wire InventoryWorkspace to the existing authenticated browser client and organization context. Do not pass a server function across a React server/client boundary. Do not use a service-role client. Gate access on plan, membership and location; use the existing navigation and commercial capability catalog, not duplicate subscription logic.
3. Connect initial setup, all remaining operation queues and forms, personal Pocket assets and offboarding, evidence storage and document signatures, printable QR and camera scan. Register and test lot creation, lot selection and decimal-unit conversion. The initial stock register includes physical quantities from expired lots; its availability is not a promise of sellable stock.
4. Add the route's public guide using the final actual screen labels, map it in docs/nara/usage-guide-routes.json and add grounded questions. Do not publish a guide for a route that does not exist.
5. Convert the QA SQL candidates to correctly generated versioned migrations using the project's Supabase CLI workflow. Keep checks separate. Apply in dependency order to a disposable QA database and compare with the currently installed QA schema. Never run the rollback fixture scripts against production.
6. Run the inventory logic tests using node --test tests/inventory-*.test.mjs, the Nara guide tests required by AGENTS.md, the repo typecheck and build. Run real authenticated browser/API tests and concurrent stock/transfer/count tests. Document actual PASS/FAIL/NOT RUN. The isolated JS callbacks already executed are not a substitute for the Node runner or Next build.
7. Obtain explicit owner approval before merging/deploying or enabling customer plans. No production credentials in tests or logs.

## SQL candidate dependency order
All paths relative to docs/inventory. Apply only to a clean QA environment, not a database where they are already installed.

1. qa-foundation.sql
2. qa-ledger.sql
3. qa-purchasing-counts-maintenance.sql
4. qa-consumption-summary.sql
5. qa-authorization-dashboard.sql
6. qa-command-rpc.sql
7. qa-catalog-accessory-rpc.sql
8. qa-asset-read-rpc.sql
9. qa-evidence-responsibility.sql
10. qa-insights-rpc.sql
11. qa-purchase-command-rpc.sql
12. qa-lookup-rpc.sql
13. qa-setup-rpc.sql
14. qa-setup-read-rpc.sql
15. qa-transfer-count-rpc.sql
16. qa-flow-read-rpc.sql
17. qa-lifecycle-rpc.sql
18. qa-lifecycle-read-rpc.sql
19. qa-retirement-rpc.sql
20. qa-warranty-rpc.sql
21. qa-workspace-rpc.sql
22. qa-register-read-rpc.sql
23. qa-custody-options-rpc.sql
24. qa-lot-rpc.sql (lot FEFO read and idempotent lot registration; installed in QA 2026-11-24, qa-lot-rpc-checks.sql 11/11 PASS)
25. qa-purchase-multiline-rpc.sql (multi-line orders, draft line edits, order read with receipt history, supplier terms; installed in QA 2026-11-24, qa-purchase-multiline-rpc-checks.sql 15/15 PASS)
26. qa-asset-document-rpc.sql (asset documents linked to employee archive and simple signatures; installed in QA 2026-11-25, qa-asset-document-rpc-checks.sql 12/12 PASS)
27. qa-employee-assets-rpc.sql (employee incident reports, incident resolution, per-person equipment dossier for onboarding/offboarding; installed in QA 2026-11-25, qa-employee-assets-rpc-checks.sql 12/12 PASS)
28. qa-replenishment-rpc.sql (deterministic replenishment: demand 30/90 d, trend, cover vs lead time, safety stock, inbound, supplier terms, transfer-before-purchase, low rotation, warranties, pending transfers, count differences, ledger inconsistencies; installed in QA 2026-11-25, qa-replenishment-rpc-checks.sql 10/10 PASS)
29. qa-settings-rpc.sql (location edit/deactivation guarded, current grants review, alert parameters, immutable trigger-based settings audit; installed in QA 2026-11-25, qa-settings-rpc-checks.sql 11/11 PASS)

The candidates are not production migrations and have not been replay-certified together against a clean database. Each companion *-checks.sql is an independent rollback test; several later tests extend earlier fixtures, so avoid adding their repeated assertions to unique test counts.
