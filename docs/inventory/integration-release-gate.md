# Inventory 360° — integration and release gate

Status: release candidate pending authenticated QA and independent review. This runbook records the order for an authorized release.

## Evidencia disponible

- El lote de base se cotejó con QA por historial de migraciones, columnas, RLS, índices, restricciones y cuerpos de funciones. Las tres comprobaciones SQL ejecutadas en QA se revirtieron.
- El lote de cierre se reprodujo en PostgreSQL 17 local. La réplica contiene las dependencias mínimas necesarias para probar Inventory. La matriz de [progress-report.md](progress-report.md) identifica los recorridos que requieren Auth, Storage o hardware reales.
- El entorno de aplicación usa sesión autenticada y valida los permisos de inventario por módulo y ubicación. La evidencia usa un bucket privado y las responsivas reusan el archivero y el mecanismo de firma existentes.

## Puertas pendientes para certificar

1. Reproducir el lote sobre una copia limpia y autorizada del esquema completo de QA. Cotejar objetos preexistentes con las huellas registradas.
2. Ejecutar los circuitos de la matriz de certificación con los siete perfiles de QA, incluido el recorrido de evidencia privada y firma. Repetir asesores tras la instalación en esa copia.
3. Validar los dispositivos Android y Pocket, cámara, impresión y alternativa manual. Registrar cada resultado en el informe de avance.
4. Obtener la revisión independiente de Nara y esperar la autorización explícita antes de un merge, despliegue o activación comercial.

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

1. Congelar el SHA que revisó Nara. Verificar que el destino autorizado sea `kwfzhpapvpdatdfwhouf` y reconciliar el inventario de objetos y su historial con el esquema base de Garciloga. Comprobar las dependencias `auth`, organizaciones, membresías, sucursales, licencias, asientos, archivero, firmas, catálogo comercial y Storage. Tomar una copia recuperable y ensayar su restauración en una instancia aislada.
2. Ensayar el lote y la reversión sobre una copia limpia autorizada de **QA** con el esquema base completo, incluido Storage. Ejecutar los checks SQL y los circuitos autenticados de [progress-report.md](progress-report.md) con el mismo SHA.
3. Tras la aprobación explícita, aplicar los pasos 1–43 en orden ascendente y luego los pasos 45–47, que agregan consultas y corrigen el cierre de mantenimiento compatible con el código anterior. El paso 44 se ejecuta después de sustituir la ruta anterior, según el punto siguiente. Ante objetos preexistentes, cotejar cada archivo con el historial y el esquema antes de ejecutar. En QA compartida, usar la conciliación documentada más abajo y conservar la definición final de reposición de 20261125033229. Mantener desactivada la aplicación masiva de migraciones.
4. Verificar esquema, grants, buckets privados y acceso. Mantener las entradas comerciales desactivadas. Publicar el SHA aprobado y verificar en el entorno autorizado que la ruta usa reserva, acreditación y finalización. Aplicar el paso 44 tras confirmar que ninguna instancia sirve la ruta anterior. Repetir las comprobaciones de firma y de revocación. En producción, usar exclusivamente registros autorizados existentes y comprobaciones no destructivas.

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
| 38 | Independent audit: usable inbound and blind-count visibility | [`20261125033229_inventory_360_audit_replenishment.sql`](../../supabase/migrations/20261125033229_inventory_360_audit_replenishment.sql) |
| 39 | Independent audit: event and signature link integrity | [`20261125033733_inventory_360_audit_responsiva_link.sql`](../../supabase/migrations/20261125033733_inventory_360_audit_responsiva_link.sql) |
| 40 | Independent audit: durable responsiva intent and atomic finalize | [`20261125034146_inventory_360_audit_responsiva_intents.sql`](../../supabase/migrations/20261125034146_inventory_360_audit_responsiva_intents.sql) |
| 41 | Independent audit: reviewed group custody | [`20261125034620_inventory_360_audit_group_custody.sql`](../../supabase/migrations/20261125034620_inventory_360_audit_group_custody.sql) |
| 42 | Independent audit: evidence authorization at commit | [`20261125153703_inventory_360_audit_evidence_guard.sql`](../../supabase/migrations/20261125153703_inventory_360_audit_evidence_guard.sql) |
| 43 | Independent audit: restrictive Storage boundary | [`20261125172510_inventory_360_audit_storage_boundary.sql`](../../supabase/migrations/20261125172510_inventory_360_audit_storage_boundary.sql) |
| 44 | Revocación del vínculo legado y firma reservada al servidor | [`20261125195427_inventory_360_responsiva_disable_legacy_link.sql`](../../supabase/migrations/20261125195427_inventory_360_responsiva_disable_legacy_link.sql) |
| 45 | Paginación de incidencias e historial de ajustes | [`20261125213602_inventory_360_incident_and_settings_pagination.sql`](../../supabase/migrations/20261125213602_inventory_360_incident_and_settings_pagination.sql) |
| 46 | Cola de recepciones para operadores sin acceso a costos | [`20261125231400_inventory_360_receiving_without_costs.sql`](../../supabase/migrations/20261125231400_inventory_360_receiving_without_costs.sql) |
| 47 | Registro de la hora real al finalizar mantenimiento anticipado | [`20261125232100_inventory_360_early_maintenance_completion.sql`](../../supabase/migrations/20261125232100_inventory_360_early_maintenance_completion.sql) |

## Reversión

1. Si falla una migración, preservar los logs y abortar su transacción. Verificar que la versión fallida quedó sin aplicar y cotejar las versiones anteriores antes de reintentar.
2. Si el despliegue de la aplicación falla tras una instalación válida, revertir la aplicación al último SHA operativo. Conservar las tablas, los movimientos, los documentos y las evidencias privadas. Si ya se ejecutó el paso 44, usar un SHA que conserve la ruta de reserva y finalización. Cuando el único SHA de respaldo todavía llama al vínculo legado, mantener indisponible esa operación hasta corregirlo y conservar restringido el RPC. No se requiere deshacer escrituras válidas.
3. Si una RPC modificada debe revertirse, restaurar su definición y sus permisos desde el archivo de migración anterior, mediante una migración correctiva aprobada. Para un problema en evidencia, volver a la aplicación anterior y retirar el acceso al endpoint afectado. Conservar el bucket privado y reconciliar los objetos huérfanos mediante un procedimiento aprobado y verificable.
4. Conservar la restricción de resultado del paso 47 al regresar a un SHA anterior. Recrear la comparación con la fecha programada rechazaría mantenimientos anticipados ya registrados.
5. Evitar borrados masivos, cambios ficticios de historial y restauraciones in situ. Si fuera indispensable recuperar datos, validar la copia primero en otro entorno y conciliar las escrituras posteriores en el procedimiento de recuperación.

## Auditoría independiente: responsivas

QA: corrección del vínculo aplicada y registrada como 20261125033733. `qa-audit-responsiva-link-checks.sql` reemplaza la expectativa anterior de vincular archivos no bloqueados; 19 comprobaciones con rollback, incluyendo los 12 casos previos adaptados. No asignar eventos inventados a vínculos históricos. La unicidad por evento y tipo bloquea duplicados de vínculo; para actas de daños múltiples se requiere un identificador de incidencia propio. Todavía falta que la ruta de servidor conserve el identificador del evento desde la generación del PDF, registre la intención antes de subir bytes y reanude la misma carga/solicitud tras fallos. El RPC legado aún admite archivos con metadatos compatibles sin demostrar que su contenido provenga del generador. No certificar integridad extremo a extremo ni abrir el acceso hasta completar ese contrato y pruebas Auth/Storage reales.

### Diseño del nuevo flujo de responsivas en QA

Migración 20261125034146 aplicada en QA. `qa-audit-responsiva-intents-checks.sql`: 15 aserciones PASS con roles simulados y rollback. La ruta debe reservar usando sesión autenticada, generar bytes determinísticos con `source`, `issued_at` y `damage_note` persistidos, subir al `object_path` fijo sin upsert, descargar y comparar bytes/hash, acreditar con `inventory_responsiva_attest` exclusivamente desde servidor service_role, y finalizar con sesión autenticada usando `inventory_responsiva_finalize`. Reintento recupera IDs reservados y estado real. No utilizar el flujo anterior de `prepareUpload`/`requestSignature` para Inventory tras conectar el nuevo contrato. Revocar ejecución directa del RPC legado de link a authenticated en esa transición (la función privada sigue siendo invocable desde finalize por su dueño); revisar notificaciones, casos de abandono/recuperación de objetos privados y conflictos de snapshot. La acreditación SQL de bytes es simulada: no se verificó Storage real. El entorno de edición actual carece del checkout y documentación Next instalada requerida por AGENTS.md, por lo que la ruta HTTP permanece sin modificar. Bloquear liberación hasta conectar y probar extremo a extremo.

### Custodia conjunta revisada

QA: 20261125034620 instalada; `qa-audit-group-custody-checks.sql` 11/11 PASS. Esta migración ya crea o sustituye ambas funciones `inventory_group_custody`; en QA no ejecutar la versión base 20261125024718 de forma ciega, pues aún no estaba instalada y queda supersedida funcionalmente. Conciliar historial y verificar huellas sin revertir la protección. En replay limpio ejecutar ambas en orden normal. La UI debe consultar `inventory_group_snapshot` y mostrar todos sus miembros para confirmación física; enviar el JSON exacto como `reviewed_members` con la versión raíz. Ante conflicto, recargar y solicitar nueva revisión, no refrescar automáticamente al enviar. El RPC rechaza grupos mayores a 100 miembros, cambios de versión y composición, accesos fuera de ubicación y ausencia de revisión. La UI anterior todavía no envía el snapshot, por lo que la custodia conjunta falla de forma segura hasta conectar la interfaz. No abrir acceso ni declarar cierre integral antes de ello.

### Registro seguro de evidencias

QA: 20261125153703 instalado. `qa-audit-evidence-guard-checks.sql` 10/10 PASS bajo roles SQL y rollback; se simula temporalmente el grant INSERT de service_role que concederá la migración 20261125024922. El trigger bloquea las filas de custodia, organización, membresía, ubicación, sucursal, licencia/asiento y permiso aplicables hasta terminar la inserción; valida costos para facturas y máximo 4 MiB. No concede acceso a usuarios del navegador. No hay todavía bucket de evidencias ni RPC de descarga instalados en QA; verificar Storage real y concurrencia con sesiones simultáneas al completar la conciliación. Los checks históricos de evidencia que insertan directamente sin licencias deben adaptar sus fixtures, no omitir el nuevo trigger. El archivo privado que quede sin metadatos tras una revocación necesita conciliación segura; no se certifica esa limpieza. No se modificó la ruta HTTP ni producción.


### Conciliación QA — 2026-11-25

Siete cambios de cierre instalados en QA; versiones originales → versiones registradas: purchase_history 20261125024408 → 20261125161623; configurable_alerts (preservando el guard de reposición) 20261125024409 → 20261125161626; movement_history 20261125024803 → 20261125161628; private_evidence 20261125024922 → 20261125161630; commercial_capabilities 20261125025548 → 20261125161632; asset_detail_followups 20261125030018 → 20261125161635; lot_search 20261125030256 → 20261125161636. Custodia base supersedida por 20261125034620, no reaplicar. 35 entradas de historial de Inventory; seis candidatos materializados sin entrada y una base supersedida. Reconciliación canónica aún pendiente: no inventar historial ni repetir DDL. 33/33 tablas RLS, 10 RPC de cierre presentes, bucket privado de 4 MiB (JPEG/PNG/PDF), dos entradas comerciales inactivas. 11 suites SQL con rollback PASS: las cinco de auditoría, reposición, compras multilínea, lotes, configuración, activos de empleados y closeout adaptado (da62fa67ccc8044db7bb0186f8ac4e7a088fa911). Advisor 33 INFO RLS sin política directa; modelo cerrado. Falta integrar UI y ruta responsiva, certificar Auth/Storage real y build. No se tocó producción ni Stripe.


### Regresión ampliada — 2026-11-25

34 suites SQL vigentes PASS en QA, siempre con rollback: 11 del cierre anterior + 23 restantes. La suite antigua qa-asset-document-rpc-checks.sql queda supersedida por qa-audit-responsiva-link-checks.sql (19 aserciones); no contar ambas como cobertura distinta. qa-evidence-responsibility-checks.sql inicialmente falló por licencia ausente en el fixture; se añadió licencia y asiento al administrador (commit 6361c61795f3a73dc1c5c3f4d8dc5a43dcfcd08b), manteniendo las 10 aserciones y el trigger, y pasó. No se alteró la seguridad para aprobar pruebas. No equivale a replay limpio, navegador autenticado, Storage físico ni pruebas de concurrencia real.

### Contratos que quedaron pendientes en el corte de auditoría

**Custodia** — components/inventory/InventoryCustodyPanel.tsx: consultar inventory_group_snapshot al abrir o actualizar el formulario, nunca al pulsar confirmar; validar y mostrar todos los integrantes (id, tag, name, serial, condition, status, version, parent_id, custodian_id), sin filtrar elementos del JSON enviado. Mostrar revisión explícita del conjunto; incluir reviewed_members en p_fields únicamente para inventory_group_custody. Mantener el mismo fingerprint y request ID ante fallo de transporte. Ante 23514 o 40001 exigir nueva revisión; no refrescar silenciosamente y reenviar. Si falla snapshot, bloquear el modo conjunto, preservar el modo individual explícito. Cubrir pruebas de lista modificada, versión de hijo modificada, retorno, préstamo, reintento y conflicto. No aumentar permisos.

**Responsivas** — app/api/v1/inventory/responsiva/route.ts: mantener validación de sesión, Origin, rate limit, rol y archive scope. Reservar con inventory_responsiva_reserve usando la sesión; validar contrato (id, file_id, request_id, object_path, source, issued_at, damage_note, sha256, completed). Generar PDF determinista con responsivaBlocks a partir de snapshot persistido, sin nuevo timestamp. Si completed, usar finalize para consultar resultado real sin subir ni crear otra firma. Si no, almacenar bajo object_path exacto sin upsert en BUCKET privado, descargar objeto y comparar tamaño, firma PDF y SHA-256 con los bytes generados, incluidos conflictos de subida. Acreditar únicamente mediante inventory_responsiva_attest desde servidor con service_role, finalizar con sesión mediante inventory_responsiva_finalize. No usar prepareUpload, completeUpload ni requestSignature del circuito antiguo para esta ruta. Tratar respuestas perdidas, reintentos, estado/custodia cambiados, roles revocados y conflictos de contenido; nunca borrar bytes ante respuesta ambigua. Revisar notificaciones existentes sin duplicarlas y registrar estados COMPLETED/CANCELLED correctamente en UI. Revocar EXECUTE de los dos RPC legados inventory_asset_document_link a authenticated en una migración coordinada con la ruta (finalize privado sigue funcionando como propietario); probar que no se puede vincular directamente. Mantener archivos históricos sin provenance no verificada; no inventar eventos. El identificador de actas de daño múltiples y limpieza de cargas abandonadas siguen siendo limitaciones explícitas.

En ese corte el contenedor de Nara carecía de checkout, documentación Next.js 16.4.6 instalada ni resolución DNS de registry.npmjs.org/github.com; AGENTS.md exige leer documentación instalada antes de escribir código. No se han cambiado TS/TSX ni se ha ejecutado build. Ejecutar estos dos cambios desde el entorno donde npm ci ya funcionó, luego typecheck, lint, suites de Inventory/Nara, build directo y prebuild con comparación de main, pruebas Auth/Storage y dispositivos. Sin merge, despliegue, producción, Stripe ni gasto adicional.


### Frontera Storage, licencias y conciliación ampliada — 2026-11-25

QA exclusivamente: migración 20261125172510 registrada, política RESTRICTIVE ALL para anon/authenticated de storage.objects circunscrita a inventory-asset-evidence. No altera otros buckets. qa-audit-storage-commercial-checks.sql: 12/12 PASS con rollback, incluidos intentos de inserción directa aun con política permisiva temporal, configuración privada, privilegios de metadatos y acreditación, catálogo inactivo, acceso del propietario interno existente de QA a ambos módulos sin depender de asiento comercial, aislamiento de empresa, licencias independientes, asiento obligatorio y revocación. No se crearon objetos físicos ni se comprobó descarga por URL firmada. 35 suites SQL vigentes PASS (34 previas + esta).

Se cotejaron los cuerpos pg_proc.prosrc de las 36 definiciones inventory_* de las seis migraciones base 20261125024358 a 20261125024403 sin entrada histórica: 33 coinciden directamente; las tres diferencias esperadas (inventory_responsiva_source, inventory_asset_document_link, inventory_replenishment) coinciden con sus correcciones registradas 20261125033733 y 20261125033229. No se encontraron funciones faltantes en ese cotejo. Esta comprobación de cuerpos no certifica igualdad de todos los índices, constraints, grants y triggers ni autoriza marcar migraciones aplicadas artificialmente. El historial canónico queda pendiente de reparación mediante herramienta soportada y replay limpio; conservar db.migrations.enabled=false. No ejecutar DDL duplicado. Sin producción, merge ni despliegue. Los dos contratos de interfaz y la certificación Auth/Storage/build siguen pendientes.


### Cierre de verificación de catálogo e historial — 2026-11-25

Se cotejaron las siete entradas de historial 20261125161623, 20261125161626, 20261125161628, 20261125161630, 20261125161632, 20261125161635 y 20261125161636 con los archivos originales; el SQL registrado coincide en las siete, comparando el cambio de alertas con el SQL compuesto real que preserva la corrección. Para las seis migraciones base sin entrada se verificaron adicionalmente cuatro tablas (inventory_asset_documents, inventory_asset_incidents, inventory_settings, inventory_settings_audit), sus cinco índices explícitos y siete triggers originales habilitados. El cotejo de cuerpos de 36 funciones documentado antes sigue siendo válido. No es una comparación exhaustiva del esquema desde replay limpio.

qa-audit-schema-boundary-checks.sql: 10/10 PASS en QA. 33/33 tablas RLS, cero permisos directos de lectura/escritura por tabla o columna para anon/authenticated, 106 funciones inventory_* (40 públicas invoker y 66 privadas, de las cuales 47 definer con search_path vacío), cero EXECUTE anon. 36 suites SQL vigentes PASS incluyendo la nueva. Los conteos corresponden al esquema de QA de este corte. El check del candidato actual espera 110 funciones tras agregar las cuatro de paginación.

**Reparación canónica pendiente**: existen 36 entradas de historial para 43 archivos versionados; siete de esas entradas tienen timestamp alternativo documentado, seis archivos base están materializados sin registro y uno fue supersedido. No ejecutar db push ni reinsertar filas directamente. Desde el entorno con CLI, respaldar el historial completo, verificar que el proyecto enlazado sea exclusivamente garciloga-qa (lfbviwinvgcydgcpfezp), comparar contra un replay limpio y usar el procedimiento soportado supabase migration repair --status applied/reverted únicamente sobre las versiones aprobadas, conservando la evidencia de la transformación SQL de alertas. Verificar después migration list y dry-run sin cambios inesperados. La herramienta CLI no está disponible aquí; no se modificó historial.

En el corte de catálogo, las dos interfaces y la compilación seguían pendientes. La comprobación del contenedor registró Node 22.16.0 y npm 10.9.2, sin Next instalado, sin Supabase CLI, sin resolución DNS de github.com/registry.npmjs.org. No se crearon ramas Supabase con costo. Mantener PR borrador y producción intacta.


### Integración de custodia y responsivas — 2026-11-25

La interfaz de custodia muestra el conjunto antes de confirmar, exige revisar los accesorios y envía el snapshot íntegro. Ante conflicto de custodia pide una actualización explícita. La ruta de responsivas usa la reserva persistida, genera bytes deterministas, comprueba el PDF guardado, acredita desde el servidor y finaliza una sola carta y solicitud. Conserva el aviso en la bandeja de la app con la clave idempotente del archivero.

En PostgreSQL 17.12 desechable, con GoTrue, PostgREST y Storage, se aplicó el lote de 44 migraciones de Inventory con las dependencias de laboratorio. Una sesión de empleado descargó el PDF privado con URL firmada, se verificó su SHA-256 y la firma persistió. El reintento devolvió los mismos identificadores y el estado COMPLETED. La API devolvió 404 a la otra organización. En QA compartida se confirmó por consulta que `service_role` tiene EXECUTE de la firma y `authenticated` carece de él. El paso 44 queda preparado y se conserva el historial existente.

La limpieza de cargas abandonadas y la identificación de varias actas de daños de un mismo evento siguen pendientes. El laboratorio no reemplaza el replay sobre el esquema base completo de Garciloga, las sesiones del proyecto QA ni la inspección con dispositivos físicos.


### Paginación de incidencias y ajustes — 2026-11-25

El paso 45 agrega dos RPC de lectura, sus funciones privadas y tres índices. Los cursores ordenan por fecha e identificador. Cada consulta conserva el ámbito de persona, ubicación u organización y vuelve a verificar permisos. Las RPC anteriores conservan su firma y comportamiento. Una reversión del código de interfaz puede dejar instalado el paso 45.

Las 45 migraciones se aplicaron desde cero en una base local nueva con dependencias mínimas de Garciloga y los esquemas base de Auth y Storage. Se usaron bases desechables. La suite de paginación recuperó registros anteriores a los primeros 100, verificó empates de fecha sin duplicados y rechazó cursores de otros ámbitos. El historial compartido de QA conserva su estado.
