# Frente 08 — entrega parcial, NO certificada

Refs #441, #455, #463. Base de integración: `1486e48c7488d2c30d6e91c8365e1b3e5d4125bf`.
Sin merge, despliegue, migración remota, flags activados ni acceso Stripe live.

## Código entregado

Calculador puro en centavos MXN con versión explícita, mínimos, redondeo entero y retained 30/40/30 del mismo fee. Sin catálogo activo: aprobación ausente significa propuesta. Impuestos desconocidos son null, nunca cero supuesto. Elegibilidad temporal de garantía aprobada deriva únicamente a revisión humana; no ejecuta reposición, crédito o devolución. Proyección mínima de handoff exige oferta aceptada, aplicación hired, placement activo y organización coincidente; la clave es determinista, pero NO hay entrega persistida implementada.

Adaptador TEST inyectable: valida credencial antes de construir cliente, no usa STRIPE_SECRET_KEY, delega firma al SDK, rechaza modo live/ausente en evento y objeto y permite recuperar factura canónica TEST. No crea facturas ni cargos. El SDK no se instaló ni se ejecutó aquí; la prueba usa un doble, no certifica firmas Stripe reales.

## Investigación y reutilización requerida

Lectura ejecutada de #441, #455, informe de #463, FOUNDATION.md, POSTHIRE.md del frente 10 y COMMERCIAL-11.md del frente 11. Búsqueda PR «Talent 07» sin entrega identificada; contrato final de oferta pendiente. No inferir periodicidad de `salary_cents`: calculador recibe sueldo ANUAL BRUTO explícito del acuerdo servidor; anualización de oferta queda pendiente de 07.

Recursos existentes inspeccionados: talent_placements (unique application_id), talent_warranties (unique placement_id), talent_billing_events (unique provider_event_id), permisos foundation, financeSession y ledger BI. No se modifica ninguno ni se crea un segundo ledger.

`recordSeatInvoicePayment` solo resuelve company_seat_orders: NO registrar colocaciones como asientos para reutilizarlo. Debe extenderse el mapeo del ledger existente mediante contrato aprobado. `syncStripeBalance` usa STRIPE_SECRET_KEY cuando no recibe cliente: NO invocarlo con defaults desde TEST. La conciliación actual no acredita aislamiento por modo; su conexión a Talent está BLOCKED hasta incluir mode/account en identidad y verificar baseline. `claimStripeEvent`/`finishStripeEvent` son leases existentes para reutilizar, no sustituyen la transacción de movimientos.

## Contratos propuestos 07 → 08 → 10

07 entrega IDs de organización/aplicación/oferta, estado accepted, responded_at, moneda, periodicidad salarial explícita, ingreso y versión de condiciones. El servidor vuelve a cargar y bloquear las filas; no confía en importes/cliente del navegador. Cliente se resuelve por aplicación → vacante → talent_clients.

Confirmación propuesta: acción explícita, sesión verificada sin soporte, `requireTalent` para placements.write, owner activo fresco y autorización financiera interna `finance.write` para dinero. No ampliar permisos de recruiter/hiring_manager. Validar flags global, core, placements y billing dentro de la transacción; ausencia = denegación. Revalidar membresía/rol/perfil activo para revocaciones, sin depender del caché de React. Bloquear aplicación/oferta/acuerdo y crear placement + transición hired + garantía versionada + outbox en una transacción. Unique application_id es última defensa. Reintento con mismo request/payload devuelve resultado; distinto payload produce conflicto. Este RPC y persistencia NO están implementados en esta entrega.

10 consume `talent.placement.confirmed.v1`: organizationId, placementId, applicationId, startDate, clave placement:<id>:confirmed:v1. Confirmación durable y consumidor deduplicado por clave pendientes. No contiene evaluaciones, dinero ni acceso educativo. No crea membresías. Agencia y empleador distintos siguen BLOCKED hasta resolver vínculo aprobado, según POSTHIRE.md. 30/60/90 continúa bajo permisos y consentimientos del frente 10.

## Idempotencia, ledger y recuperación propuesta

Acuerdo inmutable identificado por id+versión+cliente+organización; guardar fee base, IVA explícito, calendario y condiciones aprobadas. Estimaciones no son movimientos. Factura, pago, crédito y estado fiscal separados. Recibo Stripe no es CFDI. Prohibido cobrar colocación a candidatos/trabajadores. Retained usa una sola obligación con tres parcialidades, sin success fee adicional.

Persistir intención antes de Stripe con clave estable por organización/placement/acuerdo/hito/operación y hash de payload; nunca regenerar clave tras timeout. Reintentar dentro de ventana Stripe; pasada la ventana, detener y conciliar por vínculo persistido antes de crear nada. Guardar ID de objeto TEST y cuenta sandbox. Webhook: firma sobre bytes crudos → modo false → claim existente → factura canónica → validar cliente/moneda/importe contra obligación persistida → transacción de movimiento y outbox → marcar processed. Repetir tras fallo de persistencia con misma operación. Unique de movimiento por objeto+tipo evita doble registro aunque dos eventos distintos refieran al mismo pago. Fallo de pago no genera ingreso; recuperación mantiene obligación original. Crédito requiere autorización humana y referencia al pago, no mutar ingreso histórico. Eventos fuera de orden se resuelven con estado canónico y restricciones monotónicas; no usar solo timestamp.

No ejecutar recuperaciones en el ledger actual hasta adoptar aislamiento TEST y pruebas SQL. No borrar movimientos para corregir: contrapartida referenciada, conciliación y auditoría. Rollback QA: flags OFF, parar consumidores, conservar intenciones/eventos y exportar vínculos; revertir este commit no toca datos porque esta entrega no escribe BD. Una futura extensión debe aportar rollback probado que no borre ledger base.

## Evidencia ejecutada independiente de Nara

`node tests/talent-finance-08.test.mjs`: PASS, 7 pruebas, 0 fallos. Alcance: cálculo success/mínimos/retained, validación, handoff puro, ventana garantía, bloqueo credenciales y delegación de firma con doble.

BLOCKED: checkout completo (`git clone` falla: proxy:8080 inaccesible), npm ci, build/typecheck, SDK Stripe real, firmas reales, facturas/pagos sintéticos Stripe, eventos duplicados/fuera de orden persistidos, timeout Stripe/BD, fallos/créditos/recuperación, confirmación SQL y concurrencia de dos sesiones, RLS, revocación, flags y navegador responsive/autenticado. No hay endpoints/UI ni esquema extendido implementados. Prueba de clave estable NO equivale a handoff durable idempotente.

Preflight local: STRIPE_TEST_SECRET_KEY, STRIPE_TEST_WEBHOOK_SECRET y TALENT_QA_BASE_URL ausentes. Sandbox identificado: ninguno. Objetos Stripe usados: ninguno. No se solicitaron secretos ni se usó live como sustituto.

## Registro para frente 12 y bloqueos

Recruitment Finance, placements y garantías: estado PARTIAL/BLOCKED, no certificadas; flags permanecen apagados. E2E requeridos: oferta accepted → confirmación autorizada → ledger TEST → garantía → handoff → onboarding; denegar oferta no aceptada, doble confirmación real, aislamiento entre empresas, financiero sin permiso, revocación, flags off, firma inválida/live/duplicada/fuera de orden, timeout, conciliación y recuperación, crédito sin duplicación, garantía vigente/vencida/resolución humana y móvil. Todos pendientes salvo funciones puras indicadas arriba.

Bloqueos comerciales/legales: tarifas #441 propuestas pendientes; acuerdo y condiciones de garantía versionadas aprobadas; alcance retenido y mínimos; revisión STPS vigente; privacidad y vínculo agencia/empleador; IVA y obligaciones fiscales por caso; CFDI requiere proveedor/proceso validado. No declarar facturación certificada con dobles locales. Planes Starter/Pro/Enterprise intactos.
