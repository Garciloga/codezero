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

## Checkpoint · tercer ciclo · 16 octubre 2026

**Código implementado en rama aislada (sin merge ni despliegue):**
- Ajustado el borrador `docs/billing/sql/renewal-seats-queue.draft.sql`: no acepta recibos antes de la fecha efectiva; exige contrato activo con vigencia posterior tanto al momento actual como a la fecha de renovación. **Solo borrador**: no se ejecutó ni aplicó SQL.
- Ampliada `tests/billing-renewal-queue-db.test.mjs` para probar rechazo de recibos anticipados y contratos vencidos cuando pueda ejecutarse PGlite. **Esta suite no se ejecutó**.
- Nuevo `lib/billing/verify-renewal-receipt.ts`: evaluador puro exclusivo Stripe Test. Requiere evidencia declarada de firma comprobada, factura recuperada y origen del pago verificado por un backend confiable; compara IDs de cliente/suscripción/schedule, periodo de renovación, factura pagada sin pago fuera de banda, único Price ID autorizado, cantidad exacta, subtotal MXN, impuesto y total. No verifica firmas criptográficas por sí mismo ni ejecuta mutaciones.
- `tests/billing-verify-renewal-receipt.test.mjs`: 14 escenarios de regresión añadidos y ejecutados. Junto con las 22 pruebas previas, **36/36 PASS y 0 FAIL** con `node --experimental-strip-types --test tests/*.test.mjs` (copia aislada del dominio, Node 22.16.0). `tsc --noEmit --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions` sobre los tres módulos ejecutados: **PASS**.
- Los blobs Git de los dos nuevos archivos compararon exactamente con el código ejecutado: `a9d0eb84b58ea9a59dabf999f44d38c6d68f4974` y `fdfad52b55eb30a40ef5c8cbb233e5cd049fc503`.
- **Bloqueo real PGlite:** `@electric-sql/pglite` no está instalado en el entorno local; intento de instalación `npm --fetch-timeout=8000 --fetch-retries=0 install --no-save --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.5.8` falló por DNS `EAI_AGAIN registry.npmjs.org`. Por tanto no hay validación de SQL PostgreSQL ni RLS/locks en este ciclo.
- **Stripe:** cero transacciones, webhooks, nuevas suscripciones y escrituras en Test en este ciclo; Stripe Live cero escrituras. No se utilizaron Supabase QA compartido ni producción; PR #76 intacta.

**Próximo paso obligatorio:** ejecutar `node --test tests/billing-renewal-queue-db.test.mjs` con PGlite instalado y corregir los fallos, más QA E2E Stripe TEST firmado con PostgreSQL independiente y dos tenants. Integrar el adaptador backend exclusivamente Billing una vez probados los guards. No se considera 100 % ni se emiten cargos.

## Cuarto ciclo Billing · 16 octubre 2026

**Cambios nuevos verificables y propiedad exclusiva de Billing:**
- `docs/billing/sql/renewal-seats-queue.draft.sql`: los reenvíos exactos de un evento Stripe previamente conciliado se deduplican **antes de** revisar un contrato que podría haber expirado; otra notificación de la misma factura también devuelve no-op, sin doble aplicación. Se mantiene rechazo de factura nueva tras status aplicado. **Sin aplicación del SQL a ningún entorno**.
- `tests/billing-renewal-queue-db.test.mjs`: corregida la expectativa del error de renovación aún no elegible; añadidos escenarios de segunda notificación de la misma factura y reenvíos luego de vencimiento. **La suite de PostgreSQL no se ha ejecutado**, requiere PGlite.
- `tests/billing-sql-contract.test.mjs`: 10 verificaciones estructurales de RLS, GRANT/REVOKE, unicidad, reclamaciones de eventos y orden de la deduplicación; el equivalente se evaluó sobre el contenido real de GitHub: **10/10 PASS**. Estas revisiones estáticas NO son QA PostgreSQL ni certifican concurrencia.
- `lib/billing/webhook-claim-policy.ts` y `tests/billing-webhook-claim-policy.test.mjs`: política pura y no integrada de ACK solo tras estado procesado, HTTP 503 retryable si otro worker sigue procesando, recuperación por CAS tras vencimiento, límite de 20 intentos y rechazo seguro de estados o fechas inválidas. **10/10 pruebas nuevas PASS**, junto con las anteriores **46/46 pruebas locales Node PASS**; igualdad de blobs frente a GitHub verificada: `90beff1b82d6602ef05dd0fdaac1ed9e41788fad` y `99fe52b6f5a58228ca9a334a87c54e5cefcfbc4c`.
- **Bloqueo de integración:** el webhook Billing actual `app/api/stripe/webhook/route.ts` devuelve 200 para entrega marcada `processing` bajo cinco minutos y su recuperación no usa todavía la política aislada; PR #82 propone una solución alternativa no consolidada. No modificar el handler compartido antes de integrar PR #59/#80/#82 y validar QA firmado. Un 200 anticipado puede impedir el reenvío normal de Stripe; tratar como P0.
- **Bloqueo PGlite:** no hay instalación disponible ni conectividad DNS npm en este entorno. **0 ejecuciones SQL**, 0 E2E Stripe firmado, 0 CI/build nuevo, 0 despliegues, 0 modificaciones Stripe Test/Live ni Supabase QA/producción. No confundir 46 pruebas de lógica y 10 chequeos estáticos con una certificación del 100 %.

**Siguiente ciclo:** ejecutar `node --test tests/billing-renewal-queue-db.test.mjs` en PostgreSQL desechable con la dependencia instalada, comprobar dos organizaciones y reenvíos concurrentes; integrar estrategia única de claim CAS/503 del webhook y adaptar Stripe TEST con factura/periodo verificados. No tocar PR #76, otras ramas ni configuraciones globales.

## Quinto ciclo Billing · 16 de octubre de 2026

### Nuevo código confirmado en rama propia
- `docs/billing/sql/renewal-seats-queue.draft.sql`: el RPC de claim toma el lock de la organización antes del lock de la solicitud y vuelve a validar ocupación real **incluyendo invitaciones activas**, fecha de renovación pendiente, contrato, pedido, plan y propietario habilitado **justo antes** de permitir que un trabajador avance. En caso de desfase convierte la solicitud a `needs_reconciliation` con códigos de error limitados (`RESERVATIONS_EXCEED_TARGET`, `RENEWAL_DEADLINE_PASSED`, `CONTRACT_REVALIDATION_REQUIRED`). **No aplicado remotamente.**
- `tests/billing-renewal-queue-db.test.mjs`: nuevos casos de invitación creada después de encolar 7→5 y pedido desactivado antes del claim; solo pueden probarse con PostgreSQL desechable. Para continuar las pruebas de la misma transacción, la suite hace un reset manual **exclusivo del fixture de prueba**, no existe RPC de reset en producción. **PGlite no ejecutado**.
- `lib/billing/renewal-schedule-preview.ts` + `tests/billing-renewal-schedule-preview.test.mjs`: vista previa pura de fases Stripe **solo Test**, conserva los 7 asientos y mismo Price ID durante el ciclo pagado y prepara 5 asientos desde el inicio del siguiente, `proration_behavior=none`, `end_behavior=release` y fase de renovación por 1 iteración. Rechaza cuenta Live, pertenencia incorrecta, intervalos incompatibles, fechas inválidas, precios/cupos alterados, cambios de otras fases y descuentos/impuestos/reglas avanzadas; exige aprobación explícita de tratamiento fiscal de TEST. **El helper NO invoca API Stripe, no es autorización fiscal ni confirma compatibilidad de estos parámetros con la versión Stripe real.**
- **Pruebas ejecutadas:** `node --experimental-strip-types --test tests/*.test.mjs` en la copia aislada de Billing: **60/60 PASS, cero fallas**; `tsc --noEmit --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions lib/billing/*.ts`: **PASS**. Los blobs de ambos archivos ejecutados coinciden con los de GitHub (`3dd976ef5227552f8eba5f7b77e13909d01d0479`, `bf27e629b1cd13ec1ad780ad8e6cc66b7a0cf539`). Las constantes de módulos ajenos se usan como fixtures equivalentes a main en la copia aislada.
- **Dependencia PGlite comprobada otra vez:** `npm view @electric-sql/pglite version --fetch-timeout=6500 --fetch-retries=0` => `EAI_AGAIN registry.npmjs.org`. Tampoco hay `psql`, `postgres` ni `pg_ctl` locales. No hay pruebas reales SQL, RLS, concurrencia PostgreSQL, Stripe Test E2E ni webhook firmado en este ciclo.
- **Ventana de carrera restante:** el lock del claim termina antes de la llamada externa; RRHH/Identidad podrían reservar un sexto cupo **después del claim**. Antes de conectar Stripe se requiere contrato futuro de capacidad con el dominio dueño de invitaciones y reconciliación en fecha de renovación. **No activar la mutación de Stripe hasta cerrar esta brecha**.
- **Contabilidad pendiente:** los escenarios con Stripe Tax, IVA, descuentos y CFDI se excluyen de la vista previa conservadora. La aprobación de impuestos comercial/contable no puede inferirse de una bandera de test; se requiere la fuente oficial de reglas fiscales, cotización y vista previa de facturas.
- **Documentación Stripe consultada:** [Subscription schedules](https://docs.stripe.com/billing/subscriptions/subscription-schedules), [Schedule update](https://docs.stripe.com/api/subscription_schedules/update). Las fases son secuenciales y pueden modificar cantidad y facturación; `proration_behavior=none` evita prorrateos del cambio, pero **solo una llamada de prueba y lectura posterior puede certificar el comportamiento**.
- **Alcance inalterado:** no edits a PR #76, otros frentes, base QA compartida, producción, Stripe Live, ni llamadas de escritura a Stripe Test. No merge ni despliegue.

**Siguiente checkpoint:** comprobar HEAD de `workstream/billing-stripe`, ejecutar PGlite con PostgreSQL aislado, corregir cualquier test SQL, resolver capacidad futura y adaptar fases a la versión Stripe Test mediante lectura posterior, pruebas firmadas y conciliación. No declarar `terminado`.

## Sexto ciclo Billing · 2026-10-16

**Código y QA del ciclo**
- Recuperado checkpoint c60cdc817c76a2224499073aa1b5964558e556f3; se verificó que main permanece en el mismo commit base y que la rama sigue aislada del resto de módulos.
- Identificado y corregido error REAL de sintaxis PL/pgSQL: la función billing_claim_seat_reduction fue creada con apertura/cierre de un solo signo de dólar en vez de dólar doble. La corrección efectiva es commit 8fc611fcd385f3f77e67b1fc47557f33b306e363 y blob a19f5949ebb5a67eceb21847b4a61274ab16067a. Un intento previo no modificó el blob debido a la interpretación especial de dólar doble en String.replace de JavaScript. La corrección final sí fue recuperada y comprobada mediante GitHub.
- Ampliadas pruebas fuente de SQL: todas las 4 funciones deben contener apertura/cierre PL/pgSQL de dólar doble, y claim debe bloquear organización antes de intención y ocupación. Se verificaron **6/6 comprobaciones estáticas** sobre SQL remoto. No son pruebas PostgreSQL.
- billing_record_seat_renewal ahora sincroniza company_seat_orders.requested_seats con la cantidad renovada pagada en la misma transacción que registra el primer recibo y marca intención aplicada. Exige coincidencia estricta de pedido, actor, organización, plan, cantidad anterior y suscripción. Ante cambio concurrente, lanza SEAT_ORDER_CHANGED sin insertar recibo.
- Test PostgreSQL desechable extendido con conflicto entre actualización de pedido y recibo, rollback, nueva cantidad persistida, y aislamiento frente al pedido de segunda organización. Fixture corregido con columna updated_at e inserción explícita de columnas. **Suite PostgreSQL NO ejecutada**.
- Contratos de SQL comprobados contra GitHub: **8/8 invariantes** adicionales PASS, incluidas sintaxis de dólar doble, RLS, reclamación, deduplicación, orden de escritura, propiedad de pedido y fixtures.
- Suite local de cinco módulos Billing: node --experimental-strip-types --test tests/*.test.mjs = **60/60 PASS**, tsc --noEmit --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions lib/billing/*.ts = **PASS**. Ambos se ejecutaron en copia local con stubs fieles de las constantes compartidas.
- Sin binarios postgres, psql, Docker ni PGlite en entorno local; npm estaba inaccesible previamente por EAI_AGAIN. Por ello no hay certificación de SQL, RLS, transacciones, webhook firmado, flujo de Stripe Test ni build/CI integral.
- Sin cobros, operaciones Stripe Test/Live, escritura en QA compartida, despliegue, merge o modificación de otros frentes/PR #76.

**Próximo paso P0:** ejecutar PostgreSQL desechable y corregir fallos, después conciliar el adaptador de webhook y seat order con PR #59/#80/#82 (sin alterar ramas ajenas), cerrar la ventana de reservas posterior al claim, validar factura y periodo/IVA en Stripe Test firmado, y hacer E2E/rollback. No responder terminado antes del 100 % verificable.

## Séptimo ciclo Billing · 2026-10-16 · deadlocks y conciliación después de Stripe

**Corrección por contraste con el código fuente real, sin ejecutar migración:**
- Comprobado `supabase/migrations/20261008081159_owner_and_seat_billing.sql`: la función existente `public.sync_company_seat_subscription` bloquea primero `company_seat_orders` y después `organizations`. El borrador de Billing encolaba al revés, con riesgo de interbloqueo en operaciones simultáneas.
- `billing_enqueue_seat_reduction` ahora toma los locks **ORDER → ORGANIZATION → INTENT**, antes de calcular ocupación y reservas. `billing_record_seat_renewal` localiza inicialmente el pedido sin bloquear y luego toma **ORDER → ORGANIZATION → INTENT**, validando que las referencias no cambiaron. Alinea el orden con la función de sincronización que ya existe y no modifica módulos ajenos.
- `billing_finish_seat_reduction` ahora toma lock de organización e intención después de la respuesta externa verificada. Si aumentó la ocupación durante el llamado a Stripe, el pedido o el contrato cambió, se deshabilitó la organización o el solicitante dejó de ser propietario activo, **NO marca `scheduled`**: guarda `needs_reconciliation`, el error limitado y **conserva el ID del schedule confirmado**, sin reintento automático ni ocultar el cambio remoto. Si no se confirmó Stripe, no inventa schedule.
- **Riesgo residual obligatorio:** una nueva invitación aún podría reservar un sexto asiento después de la validación final y antes de la fecha de renovación. Este borrador NO elimina ese riesgo de forma permanente sin integración con el contrato de capacidad futura de Identidad/RRHH; por tanto **las mutaciones Stripe siguen desactivadas** y no se anuncia como resuelto al 100%.
- `tests/billing-renewal-queue-db.test.mjs` amplió las pruebas PostgreSQL **no ejecutadas** para simular un nuevo asiento reservado **después** de reclamar una reducción y la baja del owner durante la llamada del proveedor. Ambos deben registrar resultado `needs_reconciliation` con `schedule_id` confirmado. Las modificaciones a registros de fixture para aislar casos no son un procedimiento de recuperación de producción.
- `tests/billing-sql-contract.test.mjs` incorpora regresiones de orden de bloqueo con comparación explícita contra la migración REAL del sincronizador, deduplicación de webhooks, y postvalidación. 12/12 comprobaciones **estáticas** ejecutadas sobre cuatro archivos recuperados de GitHub (SQL, suite estática, suite PostgreSQL y migración real): PASS. **Esto NO prueba ausencia de interbloqueos reales**, solo evita las inconsistencias detectables en texto.
- Se ejecutó `node --experimental-strip-types --test tests/*.test.mjs` sobre los módulos TS locales de Billing ya probados: **60/60 PASS**; `tsc --noEmit --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions lib/billing/*.ts`: **PASS**. Esas suites locales NO ejecutaron los nuevos tests SQL/PGlite.
- Bloqueo verificado en este ciclo: `npm view @electric-sql/pglite version --fetch-retries=0 --fetch-timeout=7000` falla con `EAI_AGAIN registry.npmjs.org`. Entorno sin motor PostgreSQL local ni PGlite, por lo que no se corrieron SQL, RLS, dos conexiones ni pruebas de transacciones reales.
- **No hubo** escrituras Stripe Test/Live, nuevos pagos, webhook firmado, carga en Supabase QA compartida, despliegue, merge ni ediciones ajenas. La cola sigue como SQL draft, **no como migración aplicada**.

**Siguiente ciclo P0:** PostgreSQL desechable/PGlite con transacciones y concurrencia; validar el lock order y la reentrada, verificar fixtures con esquema real, definir interfaz con Identidad para capacidad futura (sin modificar ese frente), Stripe Test API readback y webhook firmado, impuestos/CFDI y recuperación comprobada. No declarar terminado.


## Octavo ciclo Billing · 2026-10-16 · sincronización y capacidad futura

**Estado comprobable**: desarrollo aislado en `workstream/billing-stripe`, no desplegado ni fusionado con main.

1. Se detectó y mitigó otro riesgo de sincronización con la función REAL de producción `sync_company_seat_subscription`: los RPC `billing_claim_seat_reduction` y `billing_finish_seat_reduction` ahora adquieren locks en orden **ORDER → ORGANIZATION → INTENT**, igual que enqueue y recibo de renovación. Ambos recuperan el identificador del pedido y vuelven a comprobarlo bajo lock antes de operar, evitando lecturas no serializadas de un pedido modificado concurrentemente. Las pruebas estructurales del orden se actualizaron.
2. La conciliación de Stripe **preserva un `sub_sched_*` conocido aunque la confirmación sea ambigua** (`p_confirmed=false`), con estado `needs_reconciliation` y `STRIPE_OUTCOME_UNKNOWN`. Se rechaza un schedule ID inválido. No hay reintento automático ni llamada real de Stripe en este ciclo.
3. La suite desechable PostgreSQL se amplió (sin ejecutarse aún) para cubrir un pedido cambiado después de la reclamación y un schedule conocido con lectura posterior inconclusa, incluyendo el rechazo de IDs malformados y la conservación de su identificador.
4. Se creó un **RPC de lectura solo de Billing** `public.billing_future_seat_capacity(p_org uuid)`. Calcula la menor capacidad entre el contrato activo y los objetivos de reducción aún pendientes o bajo conciliación, segregado por `organization_id`, devuelve NULL para contratos u organizaciones no válidos, y **solo concede EXECUTE a `service_role`**, no a roles de navegador. Es una API interna de propuesta para Identidad; **no se modificó** ninguno de sus procedimientos ni se conectó a la creación de invitaciones.
5. Contrato de integración separado en [docs/billing/future-seat-capacity-contract-20261016.md](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/docs/billing/future-seat-capacity-contract-20261016.md). Identidad deberá usarlo bajo el lock de organización para bloquear la sexta invitación en una reducción futura 7→5; hasta que eso ocurra, **la carrera posterior a la confirmación de Stripe NO está resuelta** y las mutaciones Stripe no deben habilitarse.
6. Se amplió la batería de contratos SQL y el fixture PostgreSQL para la nueva interfaz. Se ejecutaron **18/18 comprobaciones estáticas PASS** sobre los blobs reales de SQL, pruebas, migración original y contrato de documentación en GitHub. **No se ha ejecutado PostgreSQL/PGlite, build, CI ni webhooks Stripe firmados** en este ciclo. Las 60 pruebas Node locales de módulos TS corresponden al corte anterior, no se atribuyen como una nueva corrida aquí.
7. Comprobación de entorno de este ciclo: Node 22.16.0, CLI `tsc` disponible; ni motor `postgres`/`psql` ni paquete `@electric-sql/pglite` accesibles. `npm view @electric-sql/pglite` respondió `EAI_AGAIN registry.npmjs.org`, por lo que **no se ejecutaron pruebas reales de locks, roles RLS ni SQL**.
8. **0 escrituras** a Stripe Test/Live, Supabase QA compartido, producción, otras ramas o PR #76. Únicamente código y documentación Billing en su rama.

**Próxima acción P0**: conseguir un PostgreSQL desechable en el ámbito aislado (sin crear proyectos de pago), ejecutar `tests/billing-renewal-queue-db.test.mjs` y corregir cualquier fallo; concretar integración con el propietario de Identidad/RRHH bajo transacción para reservar capacidad futura; luego Stripe Test firmado, schedule readback, conciliación, IVA/CFDI y QA E2E. No declarar `terminado`.


## Noveno ciclo Billing · 2026-10-16 · cancelación verificada y recuperación de cupos

**Trabajo nuevo completado en rama propia:**
- Se corrigió un error comprobable en el fixture pendiente de PostgreSQL: `billing_future_seat_capacity` devuelve **NULL** cuando el contrato está inactivo, pero la prueba esperaba `undefined`. Se corrigió la expectativa, **sin afirmar que PGlite haya corrido**.
- Nuevo validador puro `lib/billing/reconcile-cancelled-reduction.ts`: exige evidencia independiente de Stripe Test de schedule `canceled/released`, customer/subscription y factura correspondientes, pago validado, cantidad inicial y Price ID sin cambio, ausencia de `pending_update`, y que aún no se alcance renovación. Devuelve únicamente la instrucción para **revisión manual**, sin mutar sistemas. Incluye tests `tests/billing-reconcile-cancelled-reduction.test.mjs`.
- **14/14 pruebas Node ejecutadas localmente PASS, 0 fallas**, TypeScript de módulo nuevo PASS. Se comprobó identidad entre los dos archivos probados localmente y sus blobs exactos remotos en GitHub (`b8754b82e3b30187ad95597157bbf0354fa27334` y `a9969ef0258f5fb07c07b1e7d0d47210851dccf9`). Estas son 14 pruebas NUEVAS, no una reejecución certificada de las 60 históricas.
- Se añadió solo al SQL borrador `billing_release_reconciled_seat_reduction`, accesible exclusivamente para `service_role`, para pasar una reducción a `cancelled` tras revisión externa verificable. Rechaza evidencia de más de dos minutos, vincula ID de intención, schedule, suscripción, cliente, pedido y tenant; exige cantidad y contrato pagados originales y fecha anterior a renovación, bloqueo ORDER→ORG→INTENT, y no emite cobros ni manipula Stripe. Frente a clientes Stripe NULL utiliza `IS DISTINCT FROM` para que la comprobación falle cerrada.
- Fixtures PostgreSQL **escritos, no ejecutados**: rechazos de schedule o customer equivocados, factura/schedule ambiguo, cliente nulo, sello de tiempo vencido, idempotencia, y liberación del límite de 5 a 7 solo al cancelarse una reducción con el contrato original vigente.
- Contratos de lectura de capacidad futura y recuperación manual documentados en [docs/billing/future-seat-capacity-contract-20261016.md](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/docs/billing/future-seat-capacity-contract-20261016.md).
- **19/19 controles estáticos PASS** sobre seis funciones SQL, permisos de RLS/roles, lógica de prueba y contrato en los archivos de GitHub. Son controles estáticos, **NO equivalen a correr PostgreSQL o comprobar Stripe firmado**.
- **Dependencia pendiente:** no hay servidor PostgreSQL, PGlite, psql ni conectividad DNS al registro npm desde el entorno; el último intento de `npm view @electric-sql/pglite` devolvió `EAI_AGAIN`. Sin CI, build integral, E2E firmado Stripe Test, integración Identidad ni aplicación SQL.
- **No hubo** escrituras Stripe Test/Live, Supabase QA, deploy, merge, ni modificación de otros frentes o PR #76. SQL sigue siendo DRAFT NO APLICADO.

**Próxima prioridad:** instalar PGlite en QA desechable y ejecutar todas las transacciones/roles, adaptar backend Stripe Test con firma real y re-fetch, reconciliar promociones/tax/CFDI; exigir que Identidad consuma capacidad futura antes de habilitar bajas automáticas. No declarar `terminado`.


## Décimo ciclo Billing · 2026-10-16 · factura pagada vigente y distinción release/cancel

**Estado de partida:** rama `workstream/billing-stripe` en `9998a4da586c7599892643186916ef7a455a9ef0`. No se han editado fuentes de otros dominios ni `main`.

### Corrección de seguridad del validador de recuperación
1. `lib/billing/reconcile-cancelled-reduction.ts` ya **no acepta una factura antigua `paid` sin comprobar su periodo**. El snapshot de factura debe probar inicio anterior a la verificación, fin exactamente igual a la renovación pendiente, una única línea con el Price ID y las licencias originales, subtotal del catálogo aprobado en MXN (Starter 24900 / Pro 69900 centavos por asiento), impuesto no negativo e importe pagado igual a base + impuesto. Descuentos, crédito y facturas complejas rechazan la recuperación automática por diseño. La evidencia sigue siendo un DTO creado por backend confiable, NO una comprobación criptográfica de firma.
2. Contrastado con [Stripe Release a schedule](https://docs.stripe.com/api/subscription_schedules/release) y [Stripe Cancel a schedule](https://docs.stripe.com/api/subscription_schedules/cancel): **liberar** un schedule conserva la suscripción y traslada la referencia a `released_subscription`, mientras que **cancelar** el schedule también puede cancelar la suscripción. Para prevenir liberación incorrecta de cupos, el validador ahora exige `status='released'`, `subscriptionId=null` y `releasedSubscriptionId` igual al subscription ID original; un schedule `canceled` se rechaza.
3. El SQL solo DRAFT registra `SCHEDULE_VERIFIED_RELEASED` al cancelar **la intención interna de reducir licencias**; se eliminaron referencias erróneas a `SCHEDULE_VERIFIED_CANCELLED` en SQL y fixtures de prueba. SQL **no comprueba Stripe**, no está aplicado a PostgreSQL ni habilita automáticamente capacidad.
4. Se ampliaron 7 escenarios de prueba sobre vigencia/importe de factura, impuestos, precios, planes y la referencia `released_subscription`; se sustituyó la aceptación anterior de `canceled` por rechazo explícito.

### Evidencia reproducible
- Ejecutado de verdad en `/mnt/data/garciloga-billing`: `node --experimental-strip-types --test tests/*.test.mjs` → **21/21 tests PASS, cero fallas**; `tsc --noEmit --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions lib/billing/reconcile-cancelled-reduction.ts` → **PASS**, con stub local de `BASE_PRICES` igual al catálogo real del repositorio. Estas son 21 pruebas del módulo de conciliación, **no** la suite integral de la aplicación.
- Blobs del módulo y tests cotejados byte a byte con GitHub: `794e98b0ee029478e0cb62380264c7a33a5f1eeb` y `ad21c491959c9ea9c5d313fb8f03c3f7e9d73db5`. **12/12 invariantes estáticas** de la corrección ejecutadas contra SQL, módulo, test y fixtures remotos: PASS.
- Bloqueo PostgreSQL vigente: `@electric-sql/pglite` no instalado; `npm view @electric-sql/pglite` confirmó de nuevo **EAI_AGAIN registry.npmjs.org**. No se ejecutaron transacciones, RLS ni concurrencia Postgres en este ciclo.
- La rama no registra verificaciones CI asociadas al HEAD previo de este ciclo. Sin webhooks firmados Stripe, pruebas E2E, escrituras Stripe Test/Live, cambios de Supabase QA compartida, deploy ni merge.
- **Siguiente P0:** instalar PGlite en entorno desechable aislado, ejecutar fixture SQL, integrar un backend Stripe TEST que realmente obtenga snapshots del proveedor, aplique firma/ownership, compare factura/ciclo y active el RPC de liberación solo después de verificación firmada y auditoría. Mantener Integración Identidad bloqueada hasta contrato de capacidad futura aceptado. No declarar `terminado`.


## Undécimo ciclo Billing · 2026-10-16 · vencimiento de factura y primera puerta de firma

**Fuente de inicio:** HEAD `439c66d9bf915783e869efca34dbc47620d118c7`; cambios limitados a archivos propios de Billing, no mezclados con otros frentes.

### Corrección de recibos de renovación
- **Fallo encontrado:** `verifyStripeTestRenewalReceipt` comprobaba `periodStart>=effectiveAt` y `verifiedAt>=periodStart`, pero no rechazaba ciclos posteriores ni recibos vencidos. Una factura `paid` de la **segunda renovación** podía pasar como prueba de la primera reducción si se cumplían precio/cantidad.
- **Fallo corregido:** se exige que el inicio del periodo de servicio verificado sea **exactamente** `intent.effectiveAt` y que la verificación tenga lugar dentro de ese ciclo, es decir `periodStart <= verifiedAt < periodEnd`. La fuente del futuro adaptador debe ser `invoice.lines.data[0].period.start/end` de la línea de suscripción, **no** los campos generales `invoice.period_start/end`, que indican periodo de asociación de elementos y pueden no representar el periodo de servicio. Ref: [Invoice object](https://docs.stripe.com/api/invoices/object) y [Invoice line-item](https://docs.stripe.com/api/invoice-line-item/object).
- **Pruebas ejecutadas:** la suite de recibo `tests/billing-verify-renewal-receipt.test.mjs` → **18/18 PASS**, incluida factura de una renovación posterior, factura vencida, inicio intermedio y borde válido del ciclo. `tsc` aislado PASS. Blob del módulo probado idéntico a GitHub: `300feaf5b661644ab3c004ebfade26256ca2cf6a`. Para la suite antigua se usó una reconstrucción local del archivo de pruebas equivalente, **no idéntica byte a byte al blob remoto**; los cambios de sus cuatro casos fueron comprobados en GitHub.

### Puerta de evento Stripe Test (no integrada al endpoint compartido)
- Nuevo módulo `lib/billing/stripe-test-signed-event.ts`, exclusivamente de Billing, que toma el cuerpo **raw** original del webhook, la cabecera Stripe-Signature, el secreto y el método oficial `stripe.webhooks.constructEvent`. Deja que **Stripe SDK** valide la firma, no inventa ni implementa HMAC propia.
- Solo devuelve IDs después de un evento `invoice.paid` TEST con objeto `invoice` TEST y referencias `evt_*` / `in_*` válidas; rechaza tipos incorrectos, modo Live, datos incompletos, secretos malformados y errores del verificador. Su resultado marca explícitamente `paymentVerified:false`, `requiresFreshInvoiceAndSubscriptionFetch:true`, `mayWriteDatabase:false`, `mayMutateStripe:false`. **No prueba el pago y NO activa renovaciones**.
- Nuevas pruebas `tests/billing-stripe-test-signed-event.test.mjs` con 8 casos (verificador falso inyectado que simula éxito/fracaso). **Se probaron los rechazos de contrato, NO una firma criptográfica real con Stripe SDK**. Es deliberado: faltan dependencia SDK/endpoint de pruebas firmadas y Stripe Test E2E.
- **Pruebas ejecutadas en este ciclo:** `node --experimental-strip-types --test tests/billing-stripe-test-signed-event.test.mjs tests/billing-verify-renewal-receipt.test.mjs` en copia local con solo stubs idénticos de constantes de catálogo → **26/26 PASS**, cero fallas. `tsc --noEmit --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions` sobre ambos módulos → PASS. Ambos blobs nuevos de GitHub **coinciden exactamente** con los archivos ejecutados: `2f50c0200ee258a3469897ec6cb276e4e7bfc7ca` y `b50e3f73927aa5a43312f3cf80acaf9485aa7599`.
- **Bloqueo de PostgreSQL revalidado**: npm responde `EAI_AGAIN registry.npmjs.org` para `@electric-sql/pglite`, no hay ejecutable `postgres` ni `psql`; no se ejecutaron fixtures de motor, RLS ni concurrencia.
- No se tocó el webhook compartido `app/api/stripe/webhook/route.ts`, `lib/seat-billing.ts`, main, Stripe Test/Live, Supabase QA compartida, producción ni PR #76. El webhook actualmente compartido tiene lógica de claim/reintento que necesitará contrato de integración y pruebas conjuntas con el frente dueño del endpoint, sin modificarlo desde Billing.

**P0 restante:** leer `invoice.paid` con SDK firmado real, reconsultar factura/subscription/schedule en Stripe TEST, comprobar `invoice.parent.subscription_details.subscription`, Price ID, `invoice.lines.data[0].period`, pagos fuera de banda y metadatos de moneda/impuestos; después encadenar `verifyStripeTestRenewalReceipt` y los RPCs solo si el contrato está vigente. Validar PGlite/PostgreSQL en base aislada, y coordinar Identidad para garantizar capacidad futura. No declarar terminado.


## Duodécimo ciclo Billing · 2026-10-16 · Stripe TEST InvoicePayment / PaymentIntent

**Checkpoint de entrada:** `640347ab53df8c9f19d99691c016cfd281dbbe45` (solo Billing, no modificar otras ramas).

- **Adaptador nuevo probado y publicado:** `lib/billing/stripe-test-invoice-readback.ts`; consume resultados **recuperados nuevamente por un backend confiable** (Invoice, Subscription, SubscriptionSchedule, InvoicePayment, PaymentIntent) y salida de puerta del webhook TEST con firma validada previamente. Es **puro**: no realiza red, cobros, writes ni modificaciones Stripe.
- **Vinculación de propiedad:** exige Invoice `parent.subscription_details.subscription`, customer, `subscription.latest_invoice`, `subscription.schedule` y `schedule.subscription` coherentes; proveedor Test en los cuatro objetos; Invoice `paid`, `subscription_cycle`, cobro automático y un único item de suscripción sin prorrateo ni descuentos.
- **Vigencia:** usa `invoice.lines.data[0].period` y `pricing.price_details.price` según documentación oficial de Stripe (no los campos generales `invoice.period_start/end`); elimina inferencias de ciclos equivocados. Compara precio y cantidad del item contra la suscripción.
- **Pago efectivo:** requiere `invoice.payments` completo con una `invoice_payment` `paid` vinculada a un PaymentIntent `succeeded` de igual cliente/cantidad; `amount_paid_off_stripe===0` explícito, `amount_paid===total`, sin saldo, créditos, notas, descuentos ni prorrateos; impuestos consistentes. Si la API no incluye los campos, el contrato falla cerrado y exige integración compatible en Stripe TEST.
- El resultado alimenta al **validador existente** `verifyStripeTestRenewalReceipt`, que comprueba objetivo de licencias, precio aprobado y fecha exacta de renovación. **No** concede autoridad de mutación ni realiza grabación SQL.
- **Validación local nueva ejecutada**: suite nueva de lectura `20/20`; ejecutada junto a otras 2 suites locales de Billing, **46/46 PASS, 0 fallos**, `tsc --noEmit ... lib/billing/*.ts` PASS. El módulo y test nuevos tienen el hash Git idéntico al blob publicado; los otros módulos locales son copia y stubs propios del entorno aislado. **NO se ejecutó** suite PostgreSQL, SDK Stripe real ni E2E; se verificó npm `EAI_AGAIN`, `psql` y `postgres` ausentes.
- **Contrato completo:** [Stripe TEST invoice readback](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/docs/billing/stripe-test-invoice-readback-contract-20261016.md), con fuentes oficiales, limitaciones, fronteras y siguiente integración.
- **Fronteras preservadas:** Sin tocar `app/api/stripe/webhook/route.ts`, `lib/seat-billing.ts`, Supabase QA compartida, Stripe Test/Live, PR #76, producción o `main`. Cualquier integración real debe coordinar manejo idempotente de webhooks con el propietario del handler.

**P0 pendiente:** implementar backend real que recupere 5 objetos de Stripe Test bajo una cuenta conectada y versión API fija, testear firma criptográfica real y las expansiones requeridas, aplicar SQL del frente solo a PostgreSQL desechable con RLS/roles/locks y validar IVA/CFDI antes de despliegue. **No declarar terminado**.
