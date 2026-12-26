# Garciloga · P0 descuentos · reservas atómicas de cupos

**Estado:** solo código y SQL DRAFT del PR #274. **No instalar en QA ni producción** hasta superar pruebas PostgreSQL, QA de Stripe Test, revisión de seguridad y aprobación de integración. `PR #262` no se modifica.

## Alcance implementado

El borrador `supabase/local_qa_drafts/p0_discount_checkout_reservations.DRAFT.sql` se aplica **después** de `p0_commercial_tickets.DRAFT.sql` en una base desechable. Crea una tabla privada para reservas (checkout_request_id único, grant, usuario, plan, estado, creación y vencimiento) y dos funciones exclusivamente para service_role:

- `p0_discount_reserve_checkout(actor, grant, request, plan)`: verifica propietario del grant (individual o miembro activo de organización activa), plan autorizado, ventana y estado del descuento; bloquea la fila del grant con `FOR UPDATE`; contabiliza `redemptions` más reservas activas no vencidas contra `max_redemptions`; crea una reserva de 15 minutos. La misma solicitud no caducada devuelve el mismo identificador. Una solicitud repetida que cambie destinatario, plan o grant se rechaza.
- `p0_discount_release_checkout(actor, request)`: solo el usuario original puede liberar; mantiene orden consistente de bloqueo grant → reserva; liberar por segunda vez no genera nuevos efectos. Rechaza liberar un registro ya capturado.

**Importante:** no hay función de captura ni webhook de cobro en este borrador. `captured` se reserva para una integración futura con webhook firmado, transacciones idempotentes y reconciliación del registro de redenciones. Las reservas no cobran ni consumen permanentemente el descuento; al vencer dejan de ocupar capacidad pero no se reactivan con el mismo identificador. Los cupones no se exponen al navegador.

## Secuencia de integración futura, no activada

1. El Checkout de Stripe Test identifica el usuario **desde sesión autenticada**, nunca de un campo de cliente; verifica el plan y el grant vigente desde base privada.
2. Verifica el cupón **desde Stripe Test** y genera un `checkout_request_id` UUID idempotente en el servidor.
3. Ejecuta la reserva SQL atómica antes de crear la sesión de Stripe Test. Si falla la creación del Checkout, libera la reserva con una operación idempotente.
4. La sesión de Checkout Test deberá expirar antes que la reserva o proveer reconciliación específica para pagos completados cerca del vencimiento.
5. Un webhook con firma Stripe verificada debe validar monto, plan, customer, checkout request, grant y eventos repetidos, antes de convertir de `reserved` a `captured` e incrementar `redemptions` **atómicamente**.
6. No liberar nunca una reserva capturada. Reconciliar reembolsos, pagos tardíos, expiración y recuperación tras errores. Medir concurrencia en un PostgreSQL real con múltiples conexiones.
7. Aprobar una migración real únicamente tras reconciliar dependencias y obtener PASS de SQL/RLS, Stripe Test, TypeScript, build, E2E y seguridad. No habilitar Stripe Live por este P0.

## QA reproducible

- `tests/p0-discount-reservation-sql.test.mjs`: seis verificaciones estructurales de seguridad y contrato.
- `scripts/p0-draft-db-check.mjs`: ejecuta en PGlite los SQL de descuentos, reservas y puestos; comprueba cupo de una redención, replay idempotente, usuario extraño, equipo, liberación repetida, expiración y cómputo de redenciones confirmadas, además de tickets/roles.
- `npm run test:p0:db`: prueba la lógica SQL en base **desechable** con credenciales ficticias. `npm run test:p0:readiness`: integra pruebas estáticas, typecheck, PGlite y build.
- `.github/workflows/ci.yml`: ejecuta el paso P0 junto a los tests anteriores del repositorio.

**Evidencia obtenida al escribir:** 31/31 pruebas unitarias puras Node PASS; 13/13 verificaciones estructurales de código/alcance PASS, y parseo del harness JavaScript PASS. **Las pruebas PostgreSQL del harness aún no se han ejecutado:** no está disponible PGlite ni el registro de npm, y GitHub Actions no asigna runners en el PR. No publicar cifras inventadas de concurrencia ni de RLS.

**Puerta de lanzamiento:** 0/5 P0 certificados; mantener SQL DRAFT, PR DRAFT y todos los flags de compra desactivados.


## Continuación · vigencia transaccional y autorización de descuentos

- El vencimiento de `p0_discount_reserve_checkout` se calcula en el borrador como `least(present_time + interval '15 minutes', coalesce(g.expires_at, 'infinity'::timestamptz))`: la reserva no puede prolongar una promoción que finalice antes. La tabla mantiene `expires_at > created_at` y la función valida `g.expires_at > present_time` antes del INSERT.
- El harness `scripts/p0-draft-db-check.mjs` ahora exige **900 segundos exactos** para una promoción de larga vigencia y un TTL **menor o igual a 90 segundos** para la que está por terminar; además comprueba que la expiración no supere `g.expires_at`. `tests/p0-discount-reservation-sql.test.mjs` protege la expresión de límite.
- En `p0_commercial_tickets.DRAFT.sql`, `p0_discount_grant_create` rechaza `p_end <= clock_timestamp()`. El adaptador JS `parseDiscountAuthoringInput` también rechaza promociones ya expiradas antes de invocar el RPC. El harness prueba una ventana que comenzó y acabó antes de la llamada; la suite Node incluye una regresión de fecha vencida.
- **Ejecución real disponible:** 55/55 pruebas unitarias locales Node PASS en espejo aislado de funciones JavaScript, 0 FAIL. Las pruebas PostgreSQL y las verificaciones SQL estáticas que necesitan el checkout completo permanecen **pendientes**, no PASS. La reserva/captura/webhook Stripe NO están integrados ni activos.
- PR #274 DRAFT; sin Stripe Live, checkout real, migraciones QA remotas, producción o edición de PR #262.
