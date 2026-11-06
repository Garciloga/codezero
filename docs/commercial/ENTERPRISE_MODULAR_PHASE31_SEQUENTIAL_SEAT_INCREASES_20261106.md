# Garciloga Enterprise Modular — fase 31 · continuidad de ampliaciones QA

**PR:** #595 DRAFT, rama `integration/enterprise-modular-main-20261105`. **Fecha:** 6 nov 2026.
**Estado:** conciliación de cadena de comprobantes desarrollada, **ejecución múltiple no habilitada**.

## Restricción verificada en Supabase QA

El SQL real de `garciloga-qa` (`lfbviwinvgcydgcpfezp`) confirma:
- `enterprise_modular_qa_seat_test_execution_reservations`: `UNIQUE(stripe_subscription_id)`, PK de `request_id` y operación única por empresa.
- `enterprise_modular_qa_seat_amendment_invoices`: PK de evento Stripe, factura única y `UNIQUE(request_id)`.
- La reserva SQL actual usa un advisory lock por `stripe_subscription_id` y rechaza `QA_SEAT_TEST_EXECUTION_SUBSCRIPTION_ALREADY_RESERVED`. El segundo cobro sobre esa misma suscripción está intencionadamente bloqueado, incluso si la primera ampliación ya está pagada.

Esto protege contra duplicados, pero **no es aún un sistema de múltiples incrementos**. No eliminar `UNIQUE(stripe_subscription_id)` ni relajar `invoice.paid` sin una migración v2 y un nuevo servidor de reconciliación.

## Desarrollo real incorporado

- `lib/enterprise-qa-multi-seat-chain-policy.ts`: política pura de solo lectura para validar la secuencia de facturas Stripe TEST firmadas. Parte de una anualidad base real, única empresa, cotización y revisión, suscripción/price identificados, período inmutable, solicitud aprobada por Dirección y pago completo por cada aumento. Reconstruye del asiento inicial una cadena ordenada, por ejemplo 5 → 8 → 12 licencias, y exige que cada `oldSeats` sea exactamente el `requestedSeats` anterior.
- Cada factura, evento y solicitud debe ser única. Se rechazan cambios de empresa, distinta anualidad base, períodos distintos, cantidades saltadas, duplicados, descuentos implícitos, pagos incompletos, fechas iguales/invertidas y resultados truncados. Esta auditoría **no hace llamadas a Stripe ni a Supabase**.
- El expediente `app/admin/direccion/cotizaciones/[quoteId]/page.tsx` muestra el historial reconstruido por el propietario usando lecturas QA previas y un nuevo apartado de continuidad. Si hay un único incremento pagado, advierte que otra operación aún está bloqueada. Se listan facturas, nunca cobros desde el panel.
- `lib/enterprise-test-owner-evidence-server.ts` expone ahora `stripe_price_id` del comprobante anual, además de empresa/cotización/revisión, con validación estricta. Esto reduce la ambigüedad al diseñar la siguiente etapa y permite verificar el precio del contrato base. La lectura `readEnterpriseQaOwnerSeatRequests` también expone `stripe_price_id` y la política exige que cada solicitud mantenga la misma tarifa anual firmada. Un cambio de precio debe llevar su propio flujo contractual: no puede disfrazarse como aumento de licencias.
- `tests/enterprise-modular-qa-multi-seat-chain.test.mjs` se incorporó al runner offline. Simula cadenas secuenciales válidas y rechazos, pero **la cadena de dos incrementos es un fixture puro**, no un resultado de Stripe ni de Supabase.

## Migración v2 necesaria antes de permitir otro cobro TEST

1. **No cambiar el diseño v1 en el lugar.** Crear una tabla aditiva de intentos por `(subscription_id, sequence)` con un intento a lo sumo por `request_id` y `operation_key`, unicidad por suscripción y número de secuencia, y advisory lock por suscripción.
2. Para un segundo incremento, demostrar una **factura anterior firmada e inmutable** perteneciente a la misma empresa, precio, revisión, suscripción y anualidad; que `previous.requested_seats = new_request.old_seats`. Para el primer incremento, el antecesor es la anualidad original y no una factura inventada.
3. Transacción atómica: verificar que la última reserva de la suscripción corresponde a una **factura pagada y firmada** antes de reservar el siguiente intento; bloquear si hay un pago pendiente, reserva incierta, retry, cancelación, cambio de plan o renovación simultánea.
4. El webhook firmado v2 debe identificar el intento mediante una referencia inmutable de reserva y registrar **un comprobante distinto por secuencia**. Nunca usar `maybeSingle()` sobre todos los incrementos de una suscripción ni permitir que el último invoice sustituya históricos.
5. Para evitar race conditions entre webhook de renovación, reducción y nuevas ampliaciones, bloquear por suscripción dentro de la transacción, comprobar intervalo anual vigente, estado de Stripe TEST y `pending_update`. Conservar firma, idempotencia y no repetir `subscriptions.update` tras resultado incierto.
6. Validar FX/IVA, importes máximos aprobados, cotización nueva y consentimiento de manager + Dirección para cada incremento. Mantener el tope MXN por seat anual y mínimo de 5.
7. Probar con cliente/organización sintética en `garciloga-qa`, Stripe Test Clock, y al menos dos ampliaciones, duplicados concurrentes, dos invoices fuera de orden y una renovación anual. Solo entonces aplicar SQL v2 a QA. Producción y Live requieren aprobación explícita.

## Auditoría de límites

Esta fase **no realizó migraciones, no generó suscripciones, no llamó a Stripe UPDATE, no concedió ni revocó accesos y no fusionó el PR**. El estado READY de la vista previa confirma compilación, no la ejecución v2 ni los pagos reales.

## Compilaciones por commit

- `dpl_Am4KhsfqxB9AZDqWBBZXmHthxkMT`, SHA `34ac70df92847a60a9b4c8f25080a84be153ccb3`: **READY**; 268 pruebas unitarias aprobadas, TypeScript y Next build correctos. No certifica pagos.
- `dpl_D8DJGzAMxBT4CjgsUWLfr3QWyhCd`, SHA `65826b33ce328dcfccb284f4a99438f5c5f251e4`: solicitado tras agregar verificación de `stripe_price_id`; no asumir READY sin consultar estado.
