# Enterprise Modular — Fase 21 · Solicitud y doble revisión de cambios de seats (QA)

**Fecha:** 2026-11-05 · **PR:** #595 (DRAFT). **Branch:** `integration/enterprise-modular-main-20261105`.

## Código incorporado

1. Se refuerza `reviewEnterpriseSeatChangeReadiness`: las propuestas con propiedades extras o banderas de consentimiento falsificadas se rechazan. El build anterior falló en una prueba porque `requiresCustomerConsent` era una propiedad ajena al plan canónico `requireCustomerConsent`; ahora la política verifica el esquema exacto y ambas manipulaciones se prueban.
2. `lib/enterprise-qa-seat-request-policy.ts` define el contrato de solicitud y revisión: aumento/reducción, identidad de empresa, quote y usuario, período pagado y monto TEST. No-op, importe incorrecto o falta de consentimiento se rechazan. La aprobación del propietario únicamente significa *aprobación para revisión QA*.
3. `lib/enterprise-qa-seat-request-server.ts`: operación transaccional de registro en Supabase QA vía `enterprise_qa_seat_change_submit`, con nueva consulta de Stripe TEST ligada a manager, tenant, precio, período vigente y quote aprobado. Revisión del propietario vía `enterprise_qa_seat_change_decide` tras verificar sesión de dueño. Un buzón de solo lectura asocia solicitudes y decisiones al expediente de cotización.
4. `POST /api/enterprise-modular/test-seat-request` y `POST /api/enterprise-modular/owner-seat-review`: sesión con correo verificado, validación de origen, límite de tamaño, rate limit externo, consentimiento explícito, clave idempotente, ausencia de caché, sin Stripe Live.
5. Cliente del cotizador: tras una estimación TEST, la empresa puede solicitar revisión con consentimiento explícito y reintentos idempotentes. Dirección puede aceptar solo revisión QA o rechazar con motivo. Las acciones están ocultas salvo habilitación explícita del esquema y switches QA.
6. Diseño: controles del propietario con tarjetas, campos, enfoque visible, accesibilidad móvil y tokens light/dark existentes.
7. `tests/enterprise-modular-qa-seat-request-workflow.test.mjs` y `tests/enterprise-modular-seat-amendment-readiness.test.mjs` incluidos en runner offline.

## Diseño transaccional de base de datos — sin aplicar

El archivo `docs/commercial/sql/ENTERPRISE_QA_SEAT_CHANGE_REQUESTS_REVIEW_ONLY_20261105.sql` contiene el **borrador** para QA:

- Solicitud y decisión en tablas separadas, ambas inmutables con triggers y RLS. No hay UPDATE/DELETE de solicitudes ni decisiones.
- RPC `enterprise_qa_seat_change_submit`: valida rol del manager en SQL, organización no interna, quote aprobado, anualidad TEST actual firmada, cantidad de seats, anticargos repetidos, exclusión de dos solicitudes pendientes por suscripción y replay de la misma operación. Adquiere un bloqueo transaccional por suscripción.
- RPC `enterprise_qa_seat_change_decide`: verifica en la base el rol real de plataforma del propietario, impide autoaprobación, exige motivo de rechazo, rechaza término vencido, y devuelve confirmación idempotente.
- No existen cambios a `organization_module_entitlements`, Stripe Live, facturas CFDI, contratos heredados o pagos.
- RPC `SECURITY INVOKER`, con `EXECUTE` exclusivo para `service_role`, y `search_path` restringido.
- SQL **no ejecutado**. Requiere reconciliación con QA y pruebas PostgreSQL transaccionales antes de activar los switches.

## Bandera de seguridad

Además del sandbox, quote y Stripe TEST habilitados, las rutas permanecen apagadas sin:

- `GARCILOGA_ENTERPRISE_QA_SEAT_REQUEST_SCHEMA_VERIFIED=1`
- `GARCILOGA_ENTERPRISE_QA_SEAT_REQUEST_WRITES=1`
- `GARCILOGA_ENTERPRISE_QA_SEAT_OWNER_REVIEW=1` (solo decisiones de dueño)

No activar hasta verificar el proyecto de Supabase QA separado, el SQL, la correspondencia de actores y un Checkout TEST auténtico; no publicar ninguna clave en documentación.

## Fuera de alcance

Esta fase crea **el expediente de solicitud y decisión QA en código**, pero NO implementa la emisión/cobro de una factura de aumento, programación real de reducción, actualización de seats en Stripe, escritura de licencias de un contrato real, prorrateos finales, reembolsos, cancelación Live, CFDI ni migración de contratos anteriores. Un registro `approved_for_qa_review` **no puede aplicarse** sin un proceso comercial adicional verificado.

## Validación / pendientes

- El último build de fase 20C falló en la prueba de rechazo de un campo falso. El guard canónico y la prueba están corregidos; el último commit de esta fase requiere su propio build.
- Ejecutar la suite offline, TypeScript y Next.js del último commit; no heredar un READY previo.
- Antes de habilitar QA: aplicar SQL solo al proyecto QA correcto, ejecutar pruebas de concurrencia e idempotencia en transacción reversible, verificar roles y RLS, probar dos sesiones reales y webhook TEST firmado.
- Reconciliar con 11 commits adelantados de `main` antes de considerar fusionar; no forzar merge.
