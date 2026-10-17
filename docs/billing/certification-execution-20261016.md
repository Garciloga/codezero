# Garciloga · Billing Frente 4 · Ejecución de pruebas

**Fecha:** 16 octubre 2026 (checkpoint asociado a `42b8620738d40abb86c5056f55a595f0b8dffcfb`)  
**Conclusión:** **153/153 pruebas de lógica/estructura aprobadas; certificación E2E PostgreSQL + Stripe: NO-GO**.  
**Entornos compartidos y Stripe:** solo operaciones de lectura, sin DDL/DML, pruebas de cobro, despliegue ni merge.

## Pruebas ejecutadas directamente contra los blobs de GitHub

| Grupo de pruebas | Aprobadas | Fallidas | Naturaleza |
|---|---:|---:|---|
| Política de claim/reintentos de webhooks, webhook TEST firmado simulado y recibo de renovación | 36 | 0 | Funciones JavaScript reales, anotaciones TS retiradas para ejecución |
| Conciliación de programación liberada + vista previa del schedule | 35 | 0 | Funciones JavaScript reales, sin llamadas de Stripe |
| Proyector de Invoice/InvoicePayment/PaymentIntent + lector remoto | 37 | 0 | Funciones reales con gateway **simulado** (incluyendo promesas/rechazos) |
| Cotización, reducción por renovación y verificación de compra de asientos | 22 | 0 | Funciones JavaScript reales |
| Contratos fuente SQL, idempotencia, RLS declarada, locks y restricciones | 23 | 0 | Pruebas estructurales JS contra SQL y fixtures reales, **sin ejecutar SQL** |
| **Total** | **153** | **0** | **No equivale a E2E ni a CI** |

Las pruebas originales `tests/billing-*.test.mjs` se extrajeron sin alterar sus cuerpos de test desde la rama privada y se ejecutaron en un motor JS V8, junto con las funciones de los módulos del repositorio con las anotaciones de tipo TypeScript retiradas. Se emplearon aserciones compatibles para los métodos usados, y el catálogo BASE_PRICES y las comprobaciones de asientos se obtuvieron del propio GitHub. Las suites no corrieron mediante `node --test` directamente ni ejecutaron Stripe SDK real o SQL; las pruebas de webhook emplean un **verificador simulado** y las de lectura un gateway simulado. Los blobs fuente se cotejaron por SHA GitHub antes de ejecutarlos. No atribuir 153 E2E a esta ejecución.

## PostgreSQL: intento y bloqueo

Se verificó que el runtime no dispone de `postgres`, `pg_ctl`, `psql` ni PGlite. `npm view @electric-sql/pglite@0.5.8` falló con `EAI_AGAIN registry.npmjs.org`. Por tanto **no se ejecutó** `tests/billing-renewal-queue-db.test.mjs`.

Se intentó crear `billing-certification-isolated-20261016` como rama de Supabase de `codezero`, sin datos de producción. Supabase exigió `confirm_cost_id`, por lo que **no se creó** la rama ni se autorizó ningún cargo. El costo cotizado por el conector es **USD 0.01344/h** para la rama (puede existir consumo adicional según facturación real). Requiere aprobación expresa del usuario. Supabase confirma cargos horarios por ramas y ausencia de protección por Spend Cap: https://supabase.com/docs/guides/platform/manage-your-usage/branching.

## Metadatos SQL ejecutados (solo lectura)

Se ejecutó realmente `docs/billing/sql/certification-readiness.readonly.sql` como `SELECT` sobre PostgreSQL 17.11:

- **`garciloga-qa`: 6/21 verificaciones de preparación presentes**. Faltan `company_seat_orders`, sincronizador y los RPCs/tablas del borrador de reducción.
- **`codezero`: 8/21 presentes**. Tiene pedido y sincronizador; faltan las tablas, funciones y privilegios de la nueva reducción.
- **Ningún cambio en el esquema, datos, roles ni producción.** Estos indicadores no son porcentaje de desarrollo ni porcentaje de certificación funcional.

## Bloqueos de GO

1. Aprobación del costo antes de crear una rama PostgreSQL aislada; aplicar solo el SQL de prueba allí y ejecutar la batería PGlite o equivalente con transacciones/roles/RLS/concurrencia, incluyendo rollback y carreras entre invitaciones y recibos.
2. Stripe Test con un schedule real y factura `subscription_cycle` de renovación 7→5, firma SDK real y comprobación de Invoice, InvoicePayment, PaymentIntent y sincronizador.
3. Integración con dueño de Identidad para la reserva futura de asientos y pruebas integradas.
4. Conciliación fiscal IVA/CFDI y pruebas de CI/build del candidato listo para revisión de Zona de abordaje.

**Decisión:** continuar en **NO-GO**, sin alterar producción o iniciar cobros.
