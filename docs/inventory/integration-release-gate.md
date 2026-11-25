# Inventory 360° — integration and release gate

Status: release candidate pending authenticated QA and independent review. This runbook records the order for an authorized release.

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

The versioned files are the release input. The candidate files remain as the QA audit reference. Each companion `*-checks.sql` runs inside its own rollback transaction. Several checks share assertions, so the file count is the reproducible result.


## Orden para una futura instalación autorizada

1. Congelar el SHA que revisó Nara. Verificar el proyecto de destino y reconciliar el inventario de objetos y su historial con el esquema base de Garciloga. Comprobar las dependencias `auth`, organizaciones, membresías, sucursales, licencias, asientos, archivero, firmas, catálogo comercial y Storage. Tomar una copia recuperable y ensayar su restauración en una instancia aislada.
2. Ensayar el lote y la reversión sobre una copia limpia autorizada de **QA** con el esquema base completo, incluido Storage. Ejecutar los checks SQL y los circuitos autenticados de [progress-report.md](progress-report.md) con el mismo SHA.
3. Tras la aprobación explícita de merge y despliegue, aplicar los archivos de la tabla en orden ascendente, con transacciones y verificación de errores. En un destino con objetos preexistentes, cotejar versión, firma y huella antes de decidir por cada archivo. QA ya tiene 23 versiones registradas y otros seis candidatos materializados. La migración de historial, las alertas y los restantes cambios de cierre siguen pendientes en QA y producción. Conservar `db.migrations.enabled=false` del repositorio para la ejecución masiva. Registrar la versión y el resultado real del mecanismo de ejecución.
4. Verificar en el destino los objetos, grants, bucket privado y lectura autorizada. Mantener las dos entradas del catálogo desactivadas y conservar los derechos de acceso previos. Publicar el SHA exacto aprobado solo después de la verificación de esquema. La comprobación de producción usa exclusivamente registros autorizados existentes y consultas no destructivas.

| Orden | Candidato QA o cambio | Archivo |
|---|---|---|
| 1 | `qa-foundation.sql` | [`20261124135609_inventory_360_closed_catalog_foundation.sql`](../../supabase/migrations/20261124135609_inventory_360_closed_catalog_foundation.sql) |
| 2 | `qa-ledger.sql` | [`20261124143309_inventory_360_closed_ledger.sql`](../../supabase/migrations/20261124143309_inventory_360_closed_ledger.sql) |
| 3 | `qa-purchasing-counts-maintenance.sql` | [`20261124165537_inventory_360_closed_purchasing_counts_maintenance.sql`](../../supabase/migrations/20261124165537_inventory_360_closed_purchasing_counts_maintenance.sql) |
| 4 | `qa-consumption-summary.sql` | [`20261124165614_inventory_360_closed_consumption_summary.sql`](../../supabase/migrations/20261124165614_inventory_360_closed_consumption_summary.sql) |
| 5 | `qa-authorization-dashboard.sql` | [`20261124170212_inventory_360_closed_authorization_dashboard.sql`](../../supabase/migrations/20261124170212_inventory_360_closed_authorization_dashboard.sql) |
| 6 | `qa-command-rpc.sql` | [`20261124170611_inventory_360_scoped_command_rpc.sql`](../../supabase/migrations/20261124170611_inventory_360_scoped_command_rpc.sql) |
| 7 | `qa-catalog-accessory-rpc.sql` | [`20261124171010_inventory_360_catalog_accessory_rpc.sql`](../../supabase/migrations/20261124171010_inventory_360_catalog_accessory_rpc.sql) |
| 8 | `qa-asset-read-rpc.sql` | [`20261124173347_inventory_360_asset_read_rpc.sql`](../../supabase/migrations/20261124173347_inventory_360_asset_read_rpc.sql) |
| 9 | `qa-evidence-responsibility.sql` | [`20261124174819_inventory_360_closed_evidence_responsibility.sql`](../../supabase/migrations/20261124174819_inventory_360_closed_evidence_responsibility.sql) |
| 10 | `qa-insights-rpc.sql` | [`20261124190016_inventory_360_insights_rpc.sql`](../../supabase/migrations/20261124190016_inventory_360_insights_rpc.sql) |
| 11 | `qa-purchase-command-rpc.sql` | [`20261124190356_inventory_360_purchase_command_rpc.sql`](../../supabase/migrations/20261124190356_inventory_360_purchase_command_rpc.sql) |
| 12 | `qa-lookup-rpc.sql` | [`20261124190418_inventory_360_lookup_rpc.sql`](../../supabase/migrations/20261124190418_inventory_360_lookup_rpc.sql) |
| 13 | `qa-setup-rpc.sql` | [`20261124190632_inventory_360_setup_rpc.sql`](../../supabase/migrations/20261124190632_inventory_360_setup_rpc.sql) |
| 14 | `qa-setup-read-rpc.sql` | [`20261124190700_inventory_360_setup_read_rpc.sql`](../../supabase/migrations/20261124190700_inventory_360_setup_read_rpc.sql) |
| 15 | `qa-transfer-count-rpc.sql` | [`20261124190825_inventory_360_transfer_count_rpc.sql`](../../supabase/migrations/20261124190825_inventory_360_transfer_count_rpc.sql) |
| 16 | `qa-flow-read-rpc.sql` | [`20261124190857_inventory_360_flow_read_rpc.sql`](../../supabase/migrations/20261124190857_inventory_360_flow_read_rpc.sql) |
| 17 | `qa-lifecycle-rpc.sql` | [`20261124191129_inventory_360_lifecycle_rpc.sql`](../../supabase/migrations/20261124191129_inventory_360_lifecycle_rpc.sql) |
| 18 | `qa-lifecycle-read-rpc.sql` | [`20261124191200_inventory_360_lifecycle_read_rpc.sql`](../../supabase/migrations/20261124191200_inventory_360_lifecycle_read_rpc.sql) |
| 19 | `qa-retirement-rpc.sql` | [`20261124191357_inventory_360_retirement_rpc.sql`](../../supabase/migrations/20261124191357_inventory_360_retirement_rpc.sql) |
| 20 | `qa-warranty-rpc.sql` | [`20261124191431_inventory_360_warranty_rpc.sql`](../../supabase/migrations/20261124191431_inventory_360_warranty_rpc.sql) |
| 21 | `qa-workspace-rpc.sql` | [`20261124191617_inventory_360_workspace_rpc.sql`](../../supabase/migrations/20261124191617_inventory_360_workspace_rpc.sql) |
| 22 | `qa-register-read-rpc.sql` | [`20261124192037_inventory_360_register_read_rpc.sql`](../../supabase/migrations/20261124192037_inventory_360_register_read_rpc.sql) |
| 23 | `qa-custody-options-rpc.sql` | [`20261124210523_inventory_360_custody_options_rpc.sql`](../../supabase/migrations/20261124210523_inventory_360_custody_options_rpc.sql) |
| 24 | `qa-lot-rpc.sql` | [`20261125024358_inventory_360_lot_rpc.sql`](../../supabase/migrations/20261125024358_inventory_360_lot_rpc.sql) |
| 25 | `qa-purchase-multiline-rpc.sql` | [`20261125024359_inventory_360_purchase_multiline_rpc.sql`](../../supabase/migrations/20261125024359_inventory_360_purchase_multiline_rpc.sql) |
| 26 | `qa-asset-document-rpc.sql` | [`20261125024400_inventory_360_asset_document_rpc.sql`](../../supabase/migrations/20261125024400_inventory_360_asset_document_rpc.sql) |
| 27 | `qa-employee-assets-rpc.sql` | [`20261125024401_inventory_360_employee_assets_rpc.sql`](../../supabase/migrations/20261125024401_inventory_360_employee_assets_rpc.sql) |
| 28 | `qa-replenishment-rpc.sql` | [`20261125024402_inventory_360_replenishment_rpc.sql`](../../supabase/migrations/20261125024402_inventory_360_replenishment_rpc.sql) |
| 29 | `qa-settings-rpc.sql` | [`20261125024403_inventory_360_settings_rpc.sql`](../../supabase/migrations/20261125024403_inventory_360_settings_rpc.sql) |
| 30 | Cierre | [`20261125024408_inventory_360_purchase_history.sql`](../../supabase/migrations/20261125024408_inventory_360_purchase_history.sql) |
| 31 | Cierre | [`20261125024409_inventory_360_configurable_alerts.sql`](../../supabase/migrations/20261125024409_inventory_360_configurable_alerts.sql) |
| 32 | Cierre | [`20261125024718_inventory_360_group_custody.sql`](../../supabase/migrations/20261125024718_inventory_360_group_custody.sql) |
| 33 | Cierre | [`20261125024803_inventory_360_movement_history.sql`](../../supabase/migrations/20261125024803_inventory_360_movement_history.sql) |
| 34 | Cierre | [`20261125024922_inventory_360_private_evidence.sql`](../../supabase/migrations/20261125024922_inventory_360_private_evidence.sql) |
| 35 | Cierre | [`20261125025548_inventory_360_commercial_capabilities.sql`](../../supabase/migrations/20261125025548_inventory_360_commercial_capabilities.sql) |
| 36 | Cierre | [`20261125030018_inventory_360_asset_detail_followups.sql`](../../supabase/migrations/20261125030018_inventory_360_asset_detail_followups.sql) |
| 37 | Cierre | [`20261125030256_inventory_360_lot_search.sql`](../../supabase/migrations/20261125030256_inventory_360_lot_search.sql) |

## Reversión

1. Si falla una migración, preservar los logs y abortar su transacción. Verificar que la versión fallida quedó sin aplicar y cotejar las versiones anteriores antes de reintentar.
2. Si el despliegue de la aplicación falla tras una instalación válida, revertir la aplicación al último SHA operativo. Conservar las tablas, los movimientos, los documentos y las evidencias privadas. La reversión del código deja de llamar a las RPC nuevas y no requiere deshacer escrituras válidas.
3. Si una RPC modificada debe revertirse, restaurar su definición y sus permisos desde la versión versionada anterior, mediante una migración correctiva aprobada. Para un problema en evidencia, volver a la aplicación anterior y retirar el acceso al endpoint afectado. Conservar el bucket privado y reconciliar los objetos huérfanos mediante un procedimiento aprobado y verificable.
4. Evitar borrados masivos, cambios ficticios de historial y restauraciones in situ. Si fuera indispensable recuperar datos, validar la copia primero en otro entorno y conciliar las escrituras posteriores en el procedimiento de recuperación.
