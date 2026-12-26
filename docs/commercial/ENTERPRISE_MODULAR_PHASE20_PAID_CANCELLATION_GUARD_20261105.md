# Enterprise Modular · Fase 20A — cancelación TEST restringida al período pagado

**Fecha:** 2026-11-05. **PR:** #595 (DRAFT). **Rama:** `integration/enterprise-modular-main-20261105`.

## Problema corregido

Antes, un manager verificado con Checkout TEST podía solicitar la cancelación al término del período si Stripe respondía `active`, aun cuando la plataforma no tuviera un **período anual pagado** verificado. Además, una suscripción ya cancelada devolvía `scheduled: true`, lo que daba una confirmación incorrecta.

## Cambios en código

- `requireVerifiedTestCancellationTerm` es una función pura con política **fail-closed**. Requiere suscripción `active`, fecha futura del período actual y evidencia de pago que cubra **al menos** el término corriente; rechaza un pago correspondiente a un período anterior.
- `scheduleEnterpriseTestCancellation` verifica `organization_id`, `quote_id`, revisión, Checkout, suscripción, precio, cantidad, moneda MXN e intervalo anual antes de leer la evidencia.
- La evidencia procede de `enterprise_modular_test_paid_terms`, un registro inmutable de Stripe TEST previamente guardado tras la verificación de webhook firmado y factura pagada. Consulta filtrada por organización, cotización, revisión, sesión, suscripción, precio y seats, con vencimiento `paid_through` que cubre el período actual.
- Si falta la prueba de pago o el término venció, la API responde HTTP 409 sin modificar Stripe. Los errores de lectura de QA fallan de manera cerrada, nunca presumen pago exitoso.
- Se eliminó la confirmación falsa de cancelación programada para una suscripción `canceled`; se acepta una solicitud repetida únicamente si sigue `active`, la cancelación está ya programada y existe evidencia del pago vigente.
- Se añadieron pruebas dinámicas y estáticas en `tests/enterprise-modular-commercial-lifecycle.test.mjs`, incluidas denegaciones de pagos antiguos, período expirado y suscripción cancelada.

## Condiciones para probar en QA

Requiere esquema `enterprise_modular_test_paid_terms` aplicado en **Supabase QA**, webhook Stripe TEST con firma verificada y guardado de anualidad habilitado para producir evidencia real. La cancelación de QA permanece bajo su bandera de activación propia. Nunca introducir secretos en GitHub, tickets ni chats.

## Fuera de alcance / pendiente

- No hay cancelación de Stripe Live, devolución, licencia Live, CFDI, cambio de precios ni migración de contratos.
- No se activó ningún flag, no se aplicaron migraciones de producción y no se fusionó el PR.
- Las pruebas unitarias se incorporaron al runner existente; su resultado de ejecución, typecheck y build requiere verificación sobre el **commit final**, no sobre un READY anterior.
- Continuar con política integral de renovaciones/impagos, prorrateos, reconciliación de contratos y certificación por módulo.
