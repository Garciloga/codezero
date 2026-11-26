# Pricing 360 v2 — preparación financiera QA · 26 noviembre 2026

## Evidencia real de lectura
Proyecto garciloga-qa (lfbviwinvgcydgcpfezp): existen commercial_plan_catalog, commercial_plan_entitlements, commercial_plan_test_orders y organization_contracts. Catálogo empresa vigente en QA: core 19/25, workforce 29/39, growth 45/59, complete 59/79 MXN (equivalente anual/mensual); empresa_free 0. Catálogo personal independiente. Entitlements registrados: core = performance_reviews, screening, time_off, time_tracking; growth = academy, learning, talent; las inclusiones por herencia requieren revisión adicional. No equiparar estos planes a los nuevos, ni modificar referencias históricas.
La conexión Stripe disponible expone únicamente la cuenta Live; no existe acceso Test verificable en esta sesión. No se ha creado ni consultado ningún precio real, sesión de checkout o suscripción. No se ejecutó DDL ni se modificó QA o producción.

## Manifiesto candidato
Seis precios por empleado, solo MXN base, sin impuestos, modo Test:
| Plan | Mensual por seat | Anual por seat (cobro total del año) |
|---|---:|---:|
| essential | 59 | 566.40 |
| professional | 99 | 950.40 |
| 360 | 149 | 1430.40 |
Free no necesita Stripe; Enterprise y 1000+ seats requieren cotización. Complementos, descuentos de volumen e internacionalización siguen fuera del checkout. Se usan lookup keys nuevas gc_360_v2_1_* con metadatos v2.1; se rechaza la versión de precios anterior. No se infieren Price IDs. Verificar precio, producto, moneda, intervalo, unidad, cantidad, metadata, modo y comportamiento fiscal exclusive. El manifiesto no crea precios. Referencias: https://docs.stripe.com/api/prices/object ; https://docs.stripe.com/keys ; https://docs.stripe.com/billing/subscriptions/webhooks .

## Diseño de migración pendiente (no SQL ejecutable)
1. Crear catálogo y enlaces de precio v2 independientes, con claves versionadas; no reutilizar core/workforce/growth/complete ni reescribir organization_contracts. Acordar modelo de contratos y versionado de entitlements antes de generar migración.
2. Tabla de catálogo inmutable por versión, clave de plan, moneda, intervalo; binding único por lookup key y entorno; RLS activada y permisos de escritura solo a servicio controlado. Tabla de pedidos con actor, organización, idempotencia, snapshot de precio y estado; eventos únicos por entorno e ID. No aceptar importe ni permisos del cliente.
3. QA exacto, clave Test y flag por defecto desactivado. Confirmar roles y organización interna exenta; bloquear contratos y suscripciones preexistentes hasta migración explícita. Provisionar los seis precios exclusivamente en Test y verificar readback; no usar Stripe Live.
4. Nuevo checkout y webhook dedicado, sin reutilizar el webhook legacy para v2. Validar firma, livemode false, metadata de orden, precio, cantidad, cliente y suscripción. Confirmar invoice.paid y periodo facturado mediante lectura del proveedor; no conceder derechos solo por redirect, subscription.updated o trialing. Reconciliar eventos duplicados y fuera de orden; cambios y cancelación nunca alteran otra suscripción.
5. Ejecutar QA de pagos, errores, repetición, permisos, tenant, prorrateo, impuestos y acceso efectivo; revisar RLS/advisors. Preparar rollback mediante flags y mantener catálogo y contratos anteriores para clientes existentes. No activar checkout hasta revisión de costos, fiscalidad, límites y entitlements.
6. Crear migración formal con CLI y verificar en QA antes de cualquier autorización de release. El SQL adjunto es únicamente auditoría de lectura.

## Pruebas
La revisión original tuvo 26 comprobaciones simuladas satisfactorias. La revisión v2.1 actualiza importes y fixtures; la certificación de ejecución del repositorio sigue pendiente. Pruebas de repositorio añadidas. No es certificación de Stripe Test ni del webhook; build, TypeScript, npm test, migración y transacciones reales de prueba pendientes.
