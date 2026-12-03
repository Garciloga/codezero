# Checkout v2.1 — protocolo QA

Se añade lógica pura de parámetros Checkout Test: consentimiento, organización, precio verificado, clave idempotente y origen HTTPS fijo. Confirmación de factura pagada mediante evidencia normalizada: cliente, sesión, organización, precio, cantidad, moneda, impuestos, pago y periodo. Solo un futuro adaptador servidor puede aportar evidencia; **nunca aceptar booleanos de verificación del cliente HTTP**.

La confirmación devuelve paid_pending_entitlements; no escribe contratos ni activa licencias. Una redirección no acredita pago. Se bloquean descuentos, créditos y pago fuera de banda en el primer alcance QA. Renovación y cancelación requieren reconciliación persistente. Los IDs de los tests son ficticios.

Stripe disponible por conector solo Live; sin cuenta Test accesible no se crean sesiones/precios ni se certifica pago. Pendiente: adaptador SDK de versión instalada, firma de cuerpo crudo, lectura de factura/pagos/líneas/suscripción/sesión, ledger transaccional idempotente, política de renovación/cancelación y mapeo efectivo de entitlements. No usar tablas legacy para escribir v2.1. Mantener flags apagados. 32 comprobaciones de lógica en memoria ejecutadas satisfactoriamente. Pruebas de repositorio agregadas; suite/build no ejecutados.
