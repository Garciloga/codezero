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


## Reanudación tras autorización del costo · 16 oct 2026 · no se pudo crear rama por límite de plan

El usuario **autorizó explícitamente** el precio indicado de `USD 0.01344/h` para crear la rama desechable y borrarla al terminar. Se completó el proceso `confirm_cost` y se intentó `create_branch` de `codezero` con nombre `billing-certification-isolated-20261016`. **Supabase rechazó la creación**:

```
PaymentRequiredException: Branching is supported only on the Pro plan or above
```

Después se ejecutó `list_branches`: el proyecto principal lista **solo la entrada predeterminada `main`**, sin una rama nueva del nombre solicitado; `garciloga-qa` devolvió lista vacía. **No existe una rama desechable creada, no hubo migraciones ni alteraciones del esquema**. La autorización del costo por hora **no equivale a una autorización para cambiar el plan Supabase** ni crear un proyecto diferente de pago; no se efectuó ninguna de esas acciones.

Se intentó también obtener el motor local: `npm view @electric-sql/pglite@0.5.8` falló `EAI_AGAIN registry.npmjs.org`, `apt-get update` falló `Temporary failure resolving deb.debian.org` y no hay binarios `postgres`, `psql`, `initdb` ni paquetes PostgreSQL en caché. Tampoco hay forma verificable de ejecutar la suite real de PGlite dentro de esta sesión sin un nuevo entorno.

### Control de integración de cupos futuros · ejecutado en Postgres sin modificarlo

Se agregó y **ejecutó** [future-seat-admission-readiness.readonly.sql](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/docs/billing/sql/future-seat-admission-readiness.readonly.sql), únicamente lectura de definiciones `pg_get_functiondef` de funciones públicas. **Base principal: 6/9 checks**, **QA: 4/9 checks**. Las dos bases tienen `company_seat_usage` contando miembros activos e invitaciones pendientes. El flujo base `create_company_invitation` utiliza bloqueo de organización y límite contratado, pero todavía no llama `billing_future_seat_capacity`. En la base principal `accept_workspace_invitation` también bloquea organización y comprueba el límite **actual**, no el límite futuro; `create_workspace_invitation` delega en `create_company_invitation`. La base QA es distinta y aún no reproduce los mismos mecanismos. Ninguna base tiene aplicada la función `billing_future_seat_capacity`.

**Consecuencia:** no se puede garantizar todavía que una nueva invitación respete un límite futuro 7→5. La protección de Billing ante nuevos recibos cuando el uso supera el límite existe en SQL BORRADOR, pero no basta para la admisión temprana de invitaciones por Identidad: el Frente 1 debe consumir el contrato Billing bajo el lock correspondiente. Los 9 checks son **análisis de fuente instalada**, no evidencia de ejecución transaccional ni certificación de seguridad completa.

Se mantienen **153/153 pruebas locales de lógica/estructura del checkpoint anterior**, no se han vuelto a contar como una ejecución de la suite PGlite. **Certificación SQL real permanece BLOQUEADA y NO-GO**. Alternativas requieren un PostgreSQL desechable propio/externo ya accesible o habilitar legalmente un plan Supabase con branching (costo y alcance diferentes, sujetos a aprobación separada). No convertir QA/producción compartida en entorno desechable.

**Ningún cargo de rama, ninguna operación Stripe y ninguna migración en bases compartidas se originó de este intento.**


## Nuevo ciclo de implementación · 16/10/2026 · cadena de evidencia Stripe TEST, sin escritura

**Implementado y guardado solo en la rama Billing:** `lib/billing/stripe-test-renewal-pipeline.ts` y `tests/billing-stripe-test-renewal-pipeline.test.mjs`.

El orquestador toma el raw body de Stripe, llama a `inspectSignedStripeTestInvoiceEvent` con un verificador SDK **inyectado** (el runtime final debe ser el SDK oficial), hace relectura independiente de Stripe TEST mediante `fetchStripeTestPaidRenewal`, busca la intención pendiente con `subscriptionId/customerId/scheduleId` de Stripe verificados y compara plan, precio, impuestos, cantidad, periodo y estado mediante `verifyStripeTestRenewalReceipt`. El resultado es **solo evidencia de preparación**, `mayWriteDatabase:false`, `mayMutateStripe:false`; no se integra a los handlers del resto de frentes ni emite concesión de asientos.

**Pruebas NUEVAS ejecutadas:** 16 casos del archivo GitHub, pasados sobre código real transformado únicamente para quitar anotaciones TypeScript y imports, con un motor JS V8, Stripe y DB simulados: **16/16 PASS**. Se probaron firma rechazada sin consultar proveedores, live rechazado, titularidad cruzada, factura incompleta, intención inexistente, UUID erróneo, plan/precio incompatible, ciclo posterior, reloj anterior al periodo y errores de DB. Es una ejecución local de lógica, **NO** valida criptográficamente el SDK Stripe real, SQL ni webhook HTTP.

**Compilación aislada:** el módulo TS se copió localmente y `git hash-object` coincidió exactamente con GitHub: `95e81eb7cf04a2ab06e828ce98fd5fdec6633238`. `tsc --noEmit --strict --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions` **PASS**, usando declaraciones TypeScript **stub** de sus importaciones en el entorno aislado (no suite de tipo repo completo). Test blob GitHub `cc0357a050828c4c991f3a19dc3dc94999206df5`.

**Contrato completo:** [Stripe TEST renewal pipeline](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/docs/billing/stripe-test-renewal-pipeline-contract-20261016.md).

Los **153/153 checks** documentados anteriormente fueron ejecutados en un ciclo previo sobre otros módulos; **no se volvieron a correr todos hoy**. Este ciclo aporta 16 casos nuevos adicionales, no sustituye ni incrementa la certificación PostgreSQL.

**Bloqueos invariantes:** Supabase Database Branching requiere plan Pro (no autorizado), npm/apt sin conectividad DNS, PGlite no instalado, faltan migraciones de reducción e integración de capacidad futura con Identidad; no hay renovación real de Stripe TEST para 7→5. **NO-GO**. Sin cambios a producción, Stripe LIVE, Supabase QA/main, PR #76 o webhook compartido.
