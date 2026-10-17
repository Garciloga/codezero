# GARCILOGA · Frente 4 Billing · Acta de certificación técnica

**Evaluación:** 16 de octubre de 2026  
**Resultado formal:** **NO-GO / NO CERTIFICADO PARA PRODUCCIÓN**  
**Alcance:** reducción de licencias de equipos (ejemplo 7 → 5) únicamente en la siguiente renovación pagada, Stripe Test, SQL de intención/recibo, autorización, aislamiento multiempresa, y posible activación comercial.  
**Corte de código evaluado:** `cb6845f9c88f8a4e08117b801ba87112556187b6` de `workstream/billing-stripe`. En el corte: **95 commits delante de main, 0 detrás, 24 archivos únicamente Billing**.  
**Restricciones respetadas:** sin escrituras Stripe Live/Test, Supabase producción/QA, sin creación de pagos ni schedules, sin migraciones, sin despliegue y sin merge. Las consultas SQL y Stripe fueron **solo lectura**.

## Matriz de certificación

| Control de salida | Resultado | Evidencia concreta |
|---|---|---|
| Estado y aislamiento GitHub | **APROBADO para trazabilidad** | Commit y comparación de rama verificadas, 24 archivos propios de Billing |
| Verificación de garantías en código | **APROBADO solo estático** | 30/30 aserciones estructurales ejecutadas contra diez blobs reales del repositorio. No equivalen a SQL/Stripe E2E |
| Motor PostgreSQL accesible | **PARCIAL** | Supabase QA y codezero reportan PostgreSQL 17.11; el ejecutor local no tiene postgres/psql/PGlite y npm devuelve `EAI_AGAIN` |
| Esquema homologado en garciloga-qa | **FALLIDO** | QA carece de `public.company_seat_orders` y `public.sync_company_seat_subscription`; sí tiene `organization_contracts`, invitaciones, `company_seat_usage` y `stripe_webhook_events`. Su conjunto de migraciones QA es independiente |
| SQL nuevo de reducción aplicado y probado | **NO EJECUTADO** | `billing_seat_reduction_intents` no existe ni en QA ni en codezero; `docs/billing/sql/renewal-seats-queue.draft.sql` sigue siendo BORRADOR |
| RLS, bloqueo, atomicidad y concurrencia de reducción | **BLOQUEADO** | Existen tests PGlite en código; no han sido ejecutados sobre un motor aislado con el esquema completo |
| Datos reales de Stripe Test | **APROBADO solo para consulta** | Cuenta Test: 3 facturas (dos pagadas, una anulada; todas `subscription_create`), 2 suscripciones activas, 0 schedules. No se consultó ni modificó Stripe Live |
| Campos completos de pago Test | **APROBADO solo para esquema de lectura** | Una factura Test recuperada con expansión `payments` y `amount_paid_off_stripe`; InvoicePayment `paid`, relación PaymentIntent y periodo de línea presentes; pago fuera de Stripe cero |
| Renovación real programada 7 → 5 | **BLOQUEADO** | No hay schedule ni factura `subscription_cycle` de reducción en la cuenta Test. No se crearon objetos para no alterar el entorno compartido |
| Firma criptográfica con Stripe SDK y webhook real | **BLOQUEADO** | Validación por código y mocks previos; ningún evento webhook firmado realmente atravesó el endpoint de Billing |
| IVA, recibo pagado, CFDI y conciliación E2E | **BLOQUEADO** | No hay ciclo de renovación cobrado/prueba fiscal completa ni escritura transaccional verificable |
| Build y CI de corte de GitHub | **NO CERTIFICADO** | Para `cb6845f`: `statuses=[]` y 0 workflow runs PR asociados; no hay evidencia de build del repositorio completo |

**Interpretación:** los 30 controles estáticos pasados demuestran que aparecen cláusulas y restricciones esperadas en el código; **no** prueban que el SQL compile, las restricciones se apliquen, el webhook se valide criptográficamente o el pago se concilie.

## Hallazgo de bloqueo P0: paridad de QA

- **garciloga-qa:** PostgreSQL 17.11, `organization_contracts` presente, `company_seat_orders` ausente, `sync_company_seat_subscription` ausente, `billing_seat_reduction_intents` ausente, función `billing_future_seat_capacity` ausente.
- **codezero:** PostgreSQL 17.11, `company_seat_orders` presente, `sync_company_seat_subscription` presente, `organization_contracts` presente; **`billing_seat_reduction_intents` ausente**.
- **Acción requerida:** construir en un entorno **desechable y aislado** un esquema homologado que permita crear pedidos, contratos y la nueva cola; probar migración, roles RLS, dos tenants, locks y rollback. No copiar a ciegas migraciones de codezero a QA compartida: las bases tienen fundamentos distintos.

## Hallazgo de bloqueo P0: Stripe Test

La cuenta conectada expone Test y Live; se usó **solo Test**, vía GET. No existe en Test una programación real que simule la disminución 7 → 5 y tampoco existe una factura `subscription_cycle` que pruebe el nuevo periodo. Ningún escenario previo de pago inicial `subscription_create` puede utilizarse como sustituto. El SDK Stripe real, los permisos/expansiones de lectura, el webhook firmado y el recibo de renovación deben probarse conjuntamente. Ninguna factura ni schedule nuevo fue creado.

## Criterios de salida obligatorios para pasar de NO-GO a GO

1. Entorno PostgreSQL desechable con esquema Billing completo y migración validada, sin efectos sobre producción ni QA compartida.
2. Pruebas realmente ejecutadas y aprobadas de dos organizaciones, privilegios `anon/authenticated/service_role`, RLS, rechazo de reducción por debajo de miembros + invitaciones reservadas, SQL sintáctico, idempotencia, conflictos simultáneos y rollback.
3. Contrato de capacidad futura consumido **bajo bloqueo de organización** por el propietario de Identidad/RRHH; probar que una invitación posterior a programar 7 → 5 no ocupa el sexto asiento.
4. Stripe Test controlado con programación al siguiente ciclo y confirmación de que no se prorratea el periodo actual; readback real y sin descuentos/impuestos ambiguos.
5. Webhook `invoice.paid` con firma criptográfica real de Stripe SDK, deduplicación/concurrencia y reconsulta Invoice, Subscription, Schedule, InvoicePayment y PaymentIntent. Validar periodos, precio y cantidad, IVA y monto de cobro.
6. Aplicación del recibo y cambio de `company_seat_orders` **atómicos**, sin capacidad inferior a la ocupación, con pruebas de reenvíos y recuperación de fallas.
7. Integración fiscal y CFDI probada según las decisiones aprobadas, en sandbox.
8. CI y build integral en verde para el commit candidato; revisión de seguridad y autorización de despliegue mediante la Zona de abordaje.

## Fuentes verificables

- [Rama Billing](https://github.com/Garciloga/codezero/tree/workstream/billing-stripe)
- [SQL draft de reducciones](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/docs/billing/sql/renewal-seats-queue.draft.sql)
- [Prueba PGlite pendiente de ejecución](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/tests/billing-renewal-queue-db.test.mjs)
- [Contrato de Stripe Test invoice readback](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/docs/billing/stripe-test-invoice-readback-contract-20261016.md)

**Decisión de certificación:** mantener desactivadas todas las reducciones automáticas, la liberación de cupos y los recibos automáticos de renovación hasta demostrar los criterios de salida. **No autorizado para producción.**

Este documento es un dictamen de pruebas basado en evidencia técnica, no una auditoría de un tercero ni una certificación de cumplimiento legal.


## Complemento de certificación · siguiente ciclo de 2026-10-16 · preparación PostgreSQL medible

**No modifica el dictamen NO-GO.** Nuevas acciones ejecutadas, todas de solo lectura en Supabase:

1. Se agregó [certification-readiness.readonly.sql](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/docs/billing/sql/certification-readiness.readonly.sql), SELECT de **21 comprobaciones** de existencia de tablas, funciones, RLS y permisos de servicio (sin tablas temporales, escrituras, migraciones, bloqueo explícito ni datos de clientes).
2. **Ejecución REAL de esta consulta en PostgreSQL 17.11:**
   - **garciloga-qa:** **6/21 PASS**, **15/21 FAIL**. Están presentes organizations, profiles, memberships, invitations, organization_contracts y company_seat_usage. Faltan `company_seat_orders`, sync de Billing y las nuevas tablas/funciones de la cola de reducción con sus permisos/RLS.
   - **codezero:** **8/21 PASS**, **13/21 FAIL**. Tiene las seis bases anteriores, más `company_seat_orders` y `sync_company_seat_subscription`; no tiene aplicada la cola de reducción ni sus RPCs/RLS.
   - El conteo es de preparación de estructura; **no mide porcentaje de calidad del producto** ni acredita pruebas de datos o concurrencia.
3. **Fallo funcional corregido en SQL BORRADOR:** `billing_record_seat_renewal` aceptaba contrato con seat limit y referencia correctos pero `plan_name` diferente del plan autorizado de la intención. Se exige ahora `plan_name=v_intent.plan_name` en la comprobación de contrato pagado; se añade a la prueba PGlite pendiente un intento de usar plan `pro` para reducción originalmente `starter`, y se devuelve `CONTRACT_NOT_SYNCED`. El SQL sigue sin aplicarse a ninguna base.
4. **Batería estructural de código ejecutada, no solo inspeccionada:** las 21 pruebas de `tests/billing-sql-contract.test.mjs` se ejecutaron como callbacks JS sobre los **cuatro blobs reales y exactos** de GitHub. Primera corrida **20/21 PASS**: una búsqueda del primer `SEAT_ORDER_CHANGED` miraba el bloqueo inicial en lugar de la verificación posterior a actualizar el pedido. Se corrigió esa regresión del test para usar `indexOf(...,sync)` y la segunda corrida pasó **21/21, 0 fallos**. Esta ejecución corresponde a JS en un motor V8 con aserciones equivalentes para métodos usados; **no es `node --test` ni PostgreSQL**.
5. Se repitieron los **15/15 tests locales Node** del reader Stripe Test ya disponible en `/mnt/data/billing-readonly-smoke`: PASS. No son la suite completa del repositorio. PGlite sigue indisponible, `npm view @electric-sql/pglite` devolvió `EAI_AGAIN registry.npmjs.org`, y no hay servidor PostgreSQL/binario psql en el contenedor.
6. No se ejecutó ninguna migración ni procedimiento de cobro, no se crearon nuevas facturas/schedules, no se escribió sobre Supabase QA o codezero, Stripe Live/Test, `main` ni otros frentes. La rama de Billing se conserva aislada.

**Siguiente requisito estricto de certificación:** habilitar un motor PostgreSQL **desechable** que pueda reproducir el esquema principal; ejecutar realmente `tests/billing-renewal-queue-db.test.mjs` con PGlite, roles y concurrencia; cerrar paridad de QA y prueba end-to-end autorizada de schedule 7→5 en Stripe Test. Hasta entonces **NO-GO**.


## Ciclo posterior · 16 octubre 2026 · doble asignación de factura y ocupación al renovar

**Dictamen permanece NO-GO.** Después del checkpoint `4f37e0fc662313a4a4d93ad2f5f252ddf881a6be`, se corrigieron riesgos reales en el **borrador SQL no aplicado**:

- **P0 capacidad en último momento:** `billing_record_seat_renewal` validaba contrato pagado por cinco asientos, pero no volvía a consultar miembros e invitaciones reservadas antes de bajar el pedido de siete a cinco. Tras bloquear `ORDER → ORGANIZACIÓN → INTENCIÓN`, ahora rechaza un recibo nuevo con `RENEWAL_CAPACITY_EXCEEDED` si `public.company_seat_usage(v_org)>target_seats`. Sin esta defensa, una invitación aceptada entre sincronización de contrato y registro de recibo podía provocar un downgrade por debajo de los lugares comprometidos.
- **Organización inactiva:** la función rechaza un recibo **nuevo** si la organización está desactivada (`RENEWAL_ORGANIZATION_INACTIVE`). La comprobación ocurre **después** de detectar reenvíos exactos, para no perder idempotencia cuando una empresa se desactiva tras pagar.
- **P0 doble asignación de factura:** el ledger `billing_seat_reduction_receipts` tiene ahora `invoice_id text not null unique` a nivel global, además de PK por `stripe_event_id`. De esta forma una misma factura `in_*` no puede liquidar dos intenciones de organizaciones diferentes aunque los eventos `evt_*` sean distintos; el error de unicidad revierte la transacción.
- **Pruebas PGlite añadidas, no ejecutadas:** rechazo por reserva de un sexto lugar y conservación del pedido original; organización desactivada; replay idempotente tras desactivación; factura duplicada con segundo tenant y evento diferente. Estos escenarios dependen de `tests/billing-renewal-queue-db.test.mjs` sobre motor real y **no están certificados** por fuente estática.
- **Comprobación de fuente realmente ejecutada:** `tests/billing-sql-contract.test.mjs` evaluado sobre cuatro blobs GitHub en motor JS con las aserciones equivalentes: **23/23 PASS**. Se comprobó el orden de locks, replays, rechazo de capacidad, verificación de organización activa, restricciones de factura única y escenarios PGlite presentes. Esta prueba **no compila ni ejecuta PostgreSQL**.
- **Estado de entorno comprobado:** no hay `psql`, `postgres`, artefacto PGlite ni paquete PGlite cacheado en contenedor. Ambos proyectos Supabase permanecen compartidos y no se utilizarán como entorno desechable. No se aplicaron migraciones, transacciones mutantes, Stripe Test/Live, despliegues, cambios en `main` ni PR #76.

**Criterio P0 pendiente:** ejecutar la suite PGlite/Postgres sin modificar QA y observar errores/rollback reales bajo roles distintos y concurrencia; después probar Stripe Test firmado con schedule y factura de renovación 7→5 y validar IVA/CFDI. **NO-GO sigue vigente.**
