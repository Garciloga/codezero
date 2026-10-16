# Billing · contrato de reducción diferida de licencias · 2026-10-16

Estado: **BORRADOR, NO ACTIVADO**. Rama propia `workstream/billing-stripe`. Sin merge, despliegue, migración ni operaciones de cobro.

## Decisión comercial vigente

- Starter MXN 249 por usuario/mes, Pro MXN 699 por usuario/mes; mínimo **5** seats para equipos.
- La baja de un empleado no reembolsa el periodo ya facturado. Una reducción **expresamente autorizada** de capacidad puede surtir efecto en la próxima renovación **elegible** sin prorrateo.
- Si la factura siguiente ya está finalizada, la fecha efectiva debe ser la renovación posterior que el adaptador de Stripe compruebe sin inventar fechas.
- Reducciones por debajo de cinco: **bloqueadas** hasta otra decisión comercial; no trasladar silenciosamente a un plan de tres.
- Todos los importes se cotizan como base MXN. El impuesto aplicable es una decisión fiscal separada: si no está resuelto, no se debe fingir un total final.
- MXN 5 por evaluación es **costo interno**, nunca cargo automático por evaluación.

## Frontera entre Recursos Humanos / Identidad y Billing

El productor de RH entrega un evento verificable (no instrucciones directas a Stripe) con `event_id`, `organization_id`, `employee_id`, `employment_status`, `effective_at`, `organization_revision` y `emitted_at`. El backend de Billing consulta la fuente de verdad y contabiliza la ocupación de seats **después de materializada** la baja. Identidad decide suspensión/revocación del acceso desde la fecha efectiva; Billing no administra credenciales.

Requisito indispensable para el consumidor (a implementar): comprobar firma/autenticación del origen, rol organizacional autorizado para la solicitud de reducción, pertenencia de empresa a suscripción/customer Stripe, orden del evento por revisión, idempotencia persistente con `UNIQUE(organization_id,event_id)`, bloqueo/compare-and-swap de cantidad, y auditoría. No confiar en un `occupiedSeats` recibido de un cliente ni en un `employee_id` sin pertenencia verificada. Prohibido añadir campos de RH a Billing por modificación del módulo ajeno.

## Implementación actual en esta rama

- `lib/billing/renewal-seats.ts`: planificador puro para reducción diferida, cotización base, impuesto explícito y costo interno de evaluaciones. Exige mínimo de cinco, no menos de ocupados, no pago pendiente, no aumentar por flujo de bajas; jamás ejecuta Stripe.
- `tests/billing-renewal-seats.test.mjs`: regresiones de 7→5 Starter/Pro, 5→3 rechazado, autorización pendiente, fechas de factura ya cerrada, pagos pendientes, tenant inválido, presupuestos, costos e idempotencia determinista.
- Prueba local aislada Node v22.16.0 con `--experimental-strip-types` y **constantes de referencia que coinciden con el repositorio principal**: 10/10 PASS. Typecheck del módulo aislado con `tsc` PASS. **Esto NO certifica npm test sobre el checkout existente, base PostgreSQL, Stripe ni E2E.**

## Stripe Test · inventario consultado en modo lectura

- Contexto `acct_1UNXye2M1CexOW4y`, `livemode=false`.
- Precios de prueba activos: Starter 24900 centavos MXN `price_1UR0uN2M1CexOW4ywCNnhKB2` y Pro 69900 `price_1UR0uX2M1CexOW4ys8HHMDD3`, ambos mensuales y licenciados.
- Tres suscripciones de prueba registradas antes de esta prueba (dos activas y una `incomplete_expired`). Había tres Checkout Sessions de prueba abiertas; este frente creó **una cuarta sesión de prueba**, sin cliente ni pago.
- Webhook endpoints registrados en Stripe Test: **0**. Una sesión inspeccionada tiene `status=open`, `payment_status=unpaid`, un seat Pro; no evidencia pago.
- **Una sesión Checkout Test creada y verificada**: `cs_test_a1TJrDRDy56jh0kSMk7CVIsMr0K3cNo64J1GCBV1aI8dEXw8kfo3HJ80oq`; precio `price_1UR0uN2M1CexOW4ywCNnhKB2`, cantidad 5, subtotal y total `124500` centavos (MXN 1,245), `status=open`, `payment_status=unpaid`, `subscription=null`, `automatic_tax.enabled=false`. URLs de retorno locales, sin acceso a producción. **0** pagos procesados, **0** cargos, **0** cambios de precio, **0** suscripciones creadas por este frente y **0** webhooks firmados recibidos/comprobados. El total mostrado todavía no prueba el desglose fiscal aprobado.

## Puertas pendientes para integrar el contrato

1. Adaptador server-side exclusivo Billing que valide autorización e identidad organizacional; una petición de baja de RH **no** debe reducir cupos por sí sola.
2. Persistir solicitud/fecha/estado en SQL propio de Billing con outbox, unicidad y concurrencia; probar en PostgreSQL desechable independiente, sin Supabase QA compartido.
3. Reconciliar con el endpoint actual `/api/stripe/seats` (hoy rechaza reducción y usa prorrateo inmediato) y los borradores PR #59, #80, #82 **sin editar sus ramas ni tocar #76**.
4. Implementar una mutación Stripe Test con `proration_behavior=none` efectivamente programada para el periodo elegible; comparar previews/invoices con el cálculo antes de autorizar.
5. Ejecutar Checkout + webhook **firmado** en preview aislada con Stripe Test, retries, eventos atrasados, errores, pagos fallidos, renovaciones, dos tenants, y rollback.
6. Resolver impuestos/CFDI y revisar visualmente el precio total previo a autorizar un cobro. No activar venta Live hasta QA integral y autorización explícita.

**Checkpoint**: continuar exclusivamente en `workstream/billing-stripe`; ver el último commit de esa rama. No declarar 100 % de Billing con los tests de este paquete.


## Checkpoint de continuación · segundo ciclo · 2026-10-16

**Resultado real:** 7 archivos de Billing propios desde main, sin editar archivos de otros frentes. SQL solo como borrador no desplegable en docs/billing/sql/renewal-seats-queue.draft.sql. Ninguna migración aplicada. No PR, cambios en #76 ni despliegue.

- lib/billing/renewal-seats.ts: snapshotVerifiedAt obligatorio para rechazar renovaciones vencidas; rechazo de fechas calendario imposibles normalizadas por Date.parse. No hay endpoint activado.
- lib/billing/stripe-verified-seat-intent.ts: evaluador puro exclusivo Stripe Test; falla ante cliente o suscripción ajenos, precio incorrecto, estatus no renovable, schedule preexistente, cobro pendiente, factura pagada fuera de banda, múltiples ítems y cantidades inconsistentes. Requiere datos verificados por backend y no por el navegador/RH.
- docs/billing/sql/renewal-seats-queue.draft.sql: nuevas tablas propuestas, RLS fail closed, mínimo y ocupación incluyendo invitaciones, deduplicación, único intento no resuelto por suscripción, claim por token, conciliación obligatoria de resultados Stripe inciertos y recibos de webhook sin PII. Exige contrato sincronizado antes de marcar como aplicado. Funciones security invoker con acceso solo service_role. Pendiente QA PostgreSQL y revisión de seguridad.
- tests/billing-renewal-queue-db.test.mjs: suite PGlite escrita con organizaciones sintéticas, permisos de base, tenant ajeno, reservas, repetición, token del worker y recibos. **No ejecutada**: PGlite no instalado en copia local, y no se activó GitHub Actions por restricción de cuota. No certificar SQL ni transacciones.
- Pruebas locales realmente ejecutadas en copia aislada con Node 22.16.0: node --experimental-strip-types --test tests/billing-renewal-seats.test.mjs tests/billing-stripe-verified-seat-intent.test.mjs → **22/22 PASS, 0 FAIL**. Constantes comerciales y validador de Price ID replicados del repositorio actual para pruebas locales, sin modificar archivos compartidos. TypeScript aislado de ambos módulos: tsc --noEmit --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions → PASS. **No equivale a npm test del repositorio, build Next, CI ni E2E de Stripe**.
- Stripe Test: se conserva la evidencia del Checkout abierto/impago documentado en el ciclo anterior. **Este ciclo: 0 operaciones Stripe, 0 cargos, 0 webhooks firmados, 0 nuevas suscripciones, 0 escrituras a QA o producción**.

**P0 pendiente:** ejecutar suite PGlite y validar SQL/RLS/locks; ejecutar CI y typecheck integrales; implementar adaptador Billing entre Stripe Test, PostgreSQL desechable y cola de eventos, con verificación firmada, conciliación y rollback; resolver conflictos de PR #59/#80/#82 sin tocar esas ramas; probar dos organizaciones, renovación, bajas, pagos fallidos y reconciliación. Impuestos/CFDI y total comercial siguen pendientes.

**Checkpoint de código antes de esta nota:** 8d9ccc0de9870c38597ba1afd95fa1b15fb191d9. Consultar HEAD de workstream/billing-stripe al continuar. NO MERGE, NO DEPLOY, NO STRIPE LIVE.
