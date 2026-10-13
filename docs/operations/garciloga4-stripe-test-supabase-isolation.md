# Garciloga 4.0 — Stripe Test + cuotas por ciclo + PostgreSQL/Supabase aislado
> **Borrador de validación T01 A, T02 C, T03 B, T04 A, T05 A.** Sin Stripe Live, sin SQL ni despliegue productivos, sin servicios de pago no autorizados. Aprobación para trabajar, no para activar.

## 1. Primero: GitHub CI, sin claves ni conexiones externas (T02 C)

Ya existen los componentes puros:
- `lib/garciloga4-billing-policy.ts`: al vencer periodo *pagado* se degrada a Free sin borrar la cuenta ni el progreso; el cobro fallido respeta lo que quede pagado.
- `lib/garciloga4-billing-lifecycle.ts`: periodo validado desde factura pagada y subscripción base, borradores in-app de recuperación, guardia estricta Stripe Test/DB aislada.
- `lib/garciloga4-cycle-quota.ts`: clave `subscriptionId:periodStart`, idempotencia de evaluaciones, reactivación por nueva factura, cambios de plan sin resetear consumo y capacidad de evaluación anual calculada desde costos reales aportados.
- `tests/garciloga4-cycle-quota.test.mjs` y `tests/garciloga4-cycle-quota-pg.test.mjs`: casos sintéticos de regresión y SQL transaccional ejecutado **en PGlite local**, sin DB ni credenciales externas.
- `docs/drafts/2026-10/garciloga4-cycle-quota-isolated.DRAFT.sql`: esquema desechable de solo revisión, fuera de migraciones; **no lo apliques a producción**.

El motor y el SQL son solo prototipos. El actual RPC de producción consume por mes calendario; NO se ha reemplazado ni habilitado el flag.

## 2. Stripe Test (T01 A), exclusivamente test mode sandbox

1. Abre [Stripe Dashboard](https://dashboard.stripe.com/) directamente desde el navegador y selecciona el **test mode sandbox / modo de prueba** de tu cuenta, nunca Live. La interfaz puede mostrar *Sandboxes* en el selector de cuenta.
2. En ese entorno de prueba revisa **Developers / API keys**. Utiliza solo claves `pk_test_...` y `sk_test_...`. Guarda las claves solo en un gestor de secretos o en variables de un entorno local aislado, nunca en chat, Notion, screenshots o código Git.
3. Crea **productos y precios de prueba independientes** para Starter y Pro mensual y anual. La modalidad anual está autorizada como arquitectura, pero el precio comercial, la bolsa anual específica y el margen todavía deben validarse antes de habilitar venta real. Para pruebas se usan valores totalmente sintéticos.
4. En Stripe Test configura un **webhook endpoint de prueba** mediante Workbench → Webhooks/Event destinations, con `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`. Copia su `whsec_...` solo al entorno privado. También puedes instalar [Stripe CLI](https://docs.stripe.com/stripe-cli) en tu Windows y usar `stripe listen --forward-to http://localhost:3000/api/stripe/webhook` cuando la app local esté corriendo; el CLI mostrará el secreto de firma de **esa sesión**.
5. Usa [Stripe Test Clocks/Simulations](https://docs.stripe.com/billing/testing/test-clocks) para adelantar renovaciones, simular rechazos, cambios de plan a mitad del periodo, prorrateos y cancelaciones; no hace falta esperar 30 o 365 días. Usa clientes y métodos de pago **ficticios** de Stripe.
6. Verifica que el contexto de la herramienta/conector también sea `livemode:false` **antes de cualquier operación remota**. En esta conversación solo se ha observado una conexión `livemode:true` y por eso **no se ha usado**. Nunca cambies ni pegues `sk_live_...`.

Referencias oficiales: [Stripe sandboxes](https://docs.stripe.com/sandboxes), [Billing testing](https://docs.stripe.com/billing/testing), [Billing test clocks](https://docs.stripe.com/billing/testing/test-clocks), [Stripe API keys](https://docs.stripe.com/keys).

## 3. En Windows: PostgreSQL/Supabase exclusivamente LOCAL primero (T02 C)

1. Instala **Docker Desktop** si no lo tienes, y asegúrate de que está ejecutándose. Necesitas Node.js 20+ y un proyecto local separado de cualquier carpeta de producción.
2. En PowerShell abre una copia de la rama de GitHub de borrador. El repositorio ya tiene carpeta `supabase`; no uses `supabase init` si ya existe. Ejecuta `npm ci`, `npx supabase --help` y `npx supabase start`.
3. Obtén los valores **locales** usando `npx supabase status`; nunca pegues aquí la clave de servicio. Mantén `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_URL` apuntando al mismo origen local, por ejemplo `http://127.0.0.1:54321` (verifica el valor real). No reutilices el proyecto Supabase de producción ni sus llaves.
4. Usa un archivo privado de variables, excluido del control de versiones, o secretos de tu entorno aislado. Mapear a la app existente las variables `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` es admisible **únicamente en una copia local de la app que utiliza credenciales exclusivamente de prueba**. El guardia `assertBillingSandboxConfig` comprueba que coinciden con las variables del entorno Stripe Test. Establece `GARCILOGA_BILLING_SANDBOX=1`; deja **`GARCILOGA_BILLING_PERIOD_ENFORCEMENT` sin activar** hasta completar el esquema, permisos y QA.
5. Prueba la SQL en **una base local desechable**. Los ensayos PGlite que corren por CI ya usan el borrador SQL, sin credenciales. Antes de usar la CLI de Supabase para migraciones locales verifica exactamente sus comandos con `npx supabase --help` y `npx supabase db --help`.
6. En la segunda etapa, **si es necesario** por compatibilidad/Auth/RLS, crear un **proyecto Supabase aislado** distinto del productivo requiere autorización de posible costo/uso antes de ejecutar cambios remotos. No crear ese proyecto desde esta aprobación.
7. Si eventualmente se aprueba QA remoto, el guardia requiere **las tres variables en un entorno privado de prueba**: `GARCILOGA_ISOLATED_SUPABASE_APPROVED=1`, `GARCILOGA_ISOLATED_SUPABASE_URL` (URL HTTPS exacta del proyecto QA) y `GARCILOGA_PRODUCTION_SUPABASE_URL` (URL HTTPS exacta de producción **solo como referencia comparativa**, nunca como destino de las pruebas). Si falta o es inválida la referencia productiva, se rechaza el modo QA remoto. La URL de backend `SUPABASE_URL` debe coincidir con la URL aprobada, sin rutas adicionales, query ni credenciales. No colocar claves ni tokens en las URLs, repositorio o Notion; tampoco conectar a producción por este mecanismo. El modo QA local permanece restringido a HTTP loopback en puerto 54321.

**Comandos explícitamente prohibidos contra el proyecto de producción:** `supabase link` dirigido a producción, `supabase db push`, `supabase migration up` remotos, copiar credenciales Live, ejecutar `docs/drafts/*.DRAFT.sql` en el proyecto productivo. Nunca abras los puertos de la stack local a internet sin protegerlos.

Referencia oficial: [Supabase CLI local](https://supabase.com/docs/guides/local-development/cli/getting-started), [local development workflow](https://supabase.com/docs/guides/local-development/cli-workflows).

## 4. Qué confirmar en los resultados: matriz integrada

- [ ] Stripe Test conectado correctamente, proyecto aislado, variables exclusivamente de prueba, webhooks firmados.
- [ ] Suscriptor mensual con pago válido; activación exacta y ciclo desde el periodo facturado.
- [ ] Suscriptor anual con bolsa independiente **aprobada por costos**, sin reset mensual.
- [ ] Fallo de renovación a mitad de un periodo ya pagado: se mantiene premium hasta el término, **no se extiende**.
- [ ] Fin de periodo: bloqueo en servidor, RLS y RPC; historial y perfil continúan accesibles.
- [ ] Pago recuperado: reactivación automática después de `invoice.paid` válido y sin duplicados.
- [ ] Upgrade mid-cycle: límite actualizado **solo con pago confirmado**, usados históricos intactos; downgrade nunca crea créditos artificiales.
- [ ] Llamadas simultáneas, replay, idempotency key cambiada, evento retrasado, webhook con firma falsa o cliente de empresa ajena → rechazados.
- [ ] Usuario Free puede realizar solo las rutas y diagnósticos autorizados sin acceso premium indebido.
- [ ] Vencimiento corporativo: deja de conceder premium pero mantiene histórico consultable con permiso de organización.
- [ ] Recordatorios **in-app** deterministas sin enviar correos/SMS; revisar su presentación ES, EN, PT y FR.
- [ ] Documentar presupuesto anual por plan: precio, costo por evaluación, IVA/impuestos/comisiones, soporte/infra, margen mínimo. No inferir límites a partir de la calculadora automáticamente.
- [ ] Prueba con usuario autenticado y revisión Android/navegadores; registrar evidencia y cerrar hallazgos.

## 5. Estado y condiciones de salida

- **GitHub:** PR #59 Draft; se puede correr Node, PGlite, CI y seguridad sin gastar en APIs externas.
- **Stripe Test conectado:** PENDIENTE; único contexto enlazado anteriormente era Live.
- **Supabase real aislado:** PENDIENTE; no se autorizó crear proyecto con costo.
- **Producción y correo:** INTACTOS; no hay merge, despliegue, nueva tarifa, migración, cargo ni campaña.
- **Riesgos no resueltos:** creación de ciclos confiables atómicamente desde Stripe, reconciliación fuera de orden, coste/bolsa por plan, permisos reales, mensajería interna persistente, quotas corporativas y seguridad de todos los RPC antiguos.

**Criterio:** Sin Stripe Test E2E + Supabase real aislado + pruebas de seguridad/roles + QA académica + aprobación final del propietario, no se activa el flag ni se publica.


## Extensión de suscripciones y renovaciones · 13 octubre 2026 (borrador)

- Conciliador de renovaciones `lib/garciloga4-renewal-reconciliation.ts`: exige invoice `paid`, relación customer/subscription, factura más reciente, precio base presente en renglones facturados, periodo cronológicamente válido y `active` en estado actual del proveedor. Un pago fallido no prolonga la fecha previamente pagada. Eventos antiguos/repetidos no retroceden un periodo recuperado. *No es prueba de cargo real*.
- Integración candidata en `app/api/stripe/webhook/route.ts`: cuando `GARCILOGA_BILLING_PERIOD_ENFORCEMENT=1` se usa el conciliador; el flag sigue **OFF**. `customer.subscription.updated` filtra el ID de suscripción para mitigar sobrescritura de otra suscripción.
- Avisos internos en `lib/garciloga4-renewal-notices.ts`, `lib/notifications-server.ts`, `lib/notification-types.ts` y catálogo de traducciones ES/EN/PT/FR. Avisos de próximo vencimiento, reintento de cobro, expiración y cancelación programada. No se envían emails, SMS, push ni se ejecuta un programador externo; aparecen al abrir el centro de notificaciones.
- Borrador SQL **NO MIGRACIÓN**: `docs/drafts/2026-10/garciloga4-webhook-claim-isolated.DRAFT.sql` propone claim atómico de eventos, lease de cinco minutos, reintentos, estado ocupado HTTP 503 y cercado por `attempts`. No aplicar en producción. La instrumentación permanece tras la bandera OFF; con flag ON sin SQL aprobado falla cerrada.
- Nuevas pruebas: `tests/garciloga4-renewal-reconciliation.test.mjs`, `tests/garciloga4-renewal-notices.test.mjs`, `tests/garciloga4-webhook-claim-pg.test.mjs`. Las pruebas PGlite validan únicamente comportamiento SQL local desechable, no escenarios de Stripe real.

### Criterios adicionales de aceptación / riesgos no cerrados
- [ ] CI de la última SHA: TypeScript, unit tests, traducciones, PGlite, build y seguridad; el Vercel build-rate-limit no se interpreta como aprobación.
- [ ] Ejecutar firma real de Stripe TEST, session checkout, renewal mensual/anual mediante Test Clock, failure/dunning, payment recovery, replay/out-of-order, price validation y customer identity.
- [ ] Probar en Supabase aislado Auth/RLS/roles/tenant, migraciones/rollback, reclamos concurrentes y webhooks con procesamiento que falle a la mitad.
- [ ] Bloqueos premium en cada API/RPC, ciclo real de cuota F07 y contratos de equipos/anuales; el ledger de cuotas actual está sin conectar y producción continúa por mes calendario.
- [ ] Pruebas multi-dispositivo, ES/EN/PT/FR nativo, UI accesible, portal, aviso y persistencia.
- [ ] Revisar contabilidad/IVA, precio y bolsa anual aprobados por humano; no hay nuevos precios ni uso Live.
- [ ] Auditar `checkout.session.completed`, `customer.subscription.*`, facturas, cancelación, reactivación, plan manual y addons bajo escenario de intento adversarial antes de habilitar flag.

**Estado:** candidato implementado únicamente en PR Draft #59. No está al 100%, no hay certificación E2E, no merge, no deploy, no Stripe Live, no cambios de DB producción.
