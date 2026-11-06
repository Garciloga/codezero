# Garciloga Enterprise Modular — fase 32: reservas transaccionales v2 en QA

**Fecha:** 6 noviembre 2026, America/Mexico_City.
**PR:** #595 (borrador), rama `integration/enterprise-modular-main-20261105`.
**Ámbito:** Supabase aislado **garciloga-qa** (`lfbviwinvgcydgcpfezp`), nunca `codezero` de producción.

## Desarrollo

- `lib/enterprise-qa-v2-seat-reservation-policy.ts`: política pura de prevalidación de una segunda (o posterior) ampliación, con precio anual, cuota, empresa, cotización y revisión idénticos, sesión TEST, factura predecesora firmada e inmutable, secuencia exacta, comprobante de propietario distinto del solicitante y periodo anual activo. En todos los resultados: `canCallStripe=false`, `canReserveAutomatically=false`, `canGrantEntitlements=false` y `canBillLive=false`.
- `docs/commercial/sql/ENTERPRISE_QA_SEAT_V2_SEQUENTIAL_RESERVATIONS_QA_ONLY_20261106.sql`: cuatro tablas nuevas independientes de v1:
  - `enterprise_modular_qa_seat_v2_requests`
  - `enterprise_modular_qa_seat_v2_reviews`
  - `enterprise_modular_qa_seat_v2_reservations`
  - `enterprise_modular_qa_seat_v2_receipts`.
  Todas tienen claves, relaciones tenant-scoped, RLS y triggers append-only para impedir UPDATE/DELETE.
- `enterprise_qa_seat_v2_reserve_review`: RPC SECURITY INVOKER para el servicio, bloqueada por suscripción con `pg_advisory_xact_lock`, que exige aprobación de propietario, consentimiento del manager, término anual verificado, y exactamente un comprobante previo firmado (v1 para secuencia 2, v2 para 3+). Bloquea reintentos contradictorios y reservas anteriores sin factura pagada. La RPC siempre devuelve `mayCallStripe=false`, incluso al reservar.
- **El esquema evita activación accidental:** `service_role` sólo tiene SELECT en solicitudes/revisiones/recibos; únicamente tiene INSERT en reservas. Los RPC independientes de alta y revisión del manager/owner y el webhook que escribirá recibos **todavía NO se han implementado**, por lo que las operaciones reales siguen inhabilitadas. La función no modifica Stripe ni entitlements.
- `tests/enterprise-modular-qa-v2-reservation.test.mjs` integrado al runner offline: secuencia 2 y 3, evidencia de pago ausente, varias solicitudes sin pagar, cambios de empresa, moneda, precio, suscripción, límite anual y aprobación vencida.

## Operaciones QA verificadas

La migración `enterprise_qa_seat_v2_sequential_reservations_20261106` se **aplicó exitosamente** solo en QA, sin tocar ninguna tabla v1, contratos ni producción.

Auditoría PostgreSQL de catálogo real:
- 4/4 tablas tienen RLS activa y exactamente un trigger personalizado de inmutabilidad.
- `anon`: SELECT denegado en 4/4. `authenticated`: INSERT denegado en 4/4.
- `service_role`: SELECT disponible en 4/4; INSERT únicamente sobre `v2_reservations`, denegado en solicitudes/revisiones/recibos hasta disponer de escritores verificados.
- RPC v2: `SECURITY INVOKER`, EXECUTE denegado a anon/authenticated y concedido únicamente a `service_role`.
- Se ejecutaron tres casos negativos de invocación SQL: argumentos NULL, solicitud inexistente y máximo autorizado ausente. Todos dieron exactamente la excepción prevista.
- 0 solicitudes, 0 aprobaciones, 0 reservas y 0 recibos v2 tras las verificaciones.
- No se han ejecutado TEST Checkout, pagos, cambios de suscripción ni modificaciones de licencias.

## Pendientes

1. Implementar RPC de solicitud empresarial v2 con autenticación real y secuencia previa verificada. Habilitar INSERT de solicitudes **solo entonces**.
2. Implementar revisión del propietario distinta del solicitante y su autorización fresh, habilitando INSERT de revisiones **solo entonces**.
3. Crear webhook Stripe TEST firmado v2 que verifique PaymentIntent `succeeded`, factura de `subscription_update`, snapshot, monto y reserva inmutable antes de insertar recibo v2. No usar `maybeSingle()` sobre todos los incrementos de la suscripción.
4. Enlazar un nuevo ejecutor Stripe Test que valide cotización vigente, presupuesto máximo, resultado de los registros y el estado del proveedor. Control explícito de múltiples reservas sin reintentos ciegos de `subscriptions.update`.
5. Validar QA con dos incrementos reales de una empresa sintética, falla/replay concurrente y renovación anual. Nunca usar clientes reales ni cobros Live.
6. Reconciliar esta rama divergente con `main` y preservar todas las verificaciones recientes de Nara, WorkForce, interfaz móvil, finanzas y otros módulos. No fusionar directamente el PR actual.

## Compilación

Vista previa `dpl_7TVQYuGPu2a3f9usvRtmKFK1x7BP`, commit `e83aa1c8dd0033607827e3007c703ce70dd434cf`, **278 tests PASS, 0 FAIL** en lectura inicial. TypeScript, Next y READY se deben consultar específicamente por SHA antes de declararse completados. El commit de documentación posterior no modifica ejecutables.

**Sin flags encendidos, sin pagos Stripe Live/TEST, sin entitlements reales, sin integración a main ni deploy a producción.**
