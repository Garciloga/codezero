# Garciloga — validación exclusiva de Stripe Test (sin cobros reales)

Autorización: utilizar **solo modo de pruebas**. No se autoriza una transacción real ni un reembolso real.

## Estado verificado en esta sesión
La integración de Stripe devuelve únicamente una cuenta con `livemode: true`. **No tenemos una conexión Test autorizada**, así que no se han realizado cargos ni simulaciones contra la API Test de Stripe. Los productos de Programación continúan inactivos.

## Configuración previa, fuera de producción
Usar una cuenta/sesión de Stripe con `livemode: false`, nunca la llave de producción. Ejecutar la app solo en un entorno aislado con secretos privados `STRIPE_TEST_SECRET_KEY` (`sk_test_`), `STRIPE_TEST_WEBHOOK_SECRET` (`whsec_`), precios mensuales de **prueba** `STRIPE_TEST_STARTER_PRICE_ID`, `STRIPE_TEST_PRO_PRICE_ID`, y `STRIPE_TEST_APP_URL`. Nunca colocar esas credenciales en Notion ni GitHub. `stripeTestReadiness` falla si faltan o se detecta `sk_live_`. Esta función verifica **configuración sintáctica**, no autenticación remota.

## Casos de aceptación E2E pendientes (Stripe Test)
1. Seleccionar Starter o Pro con mínimo de cinco asientos, compañía ficticia y autorización explícita; precio MXN correcto, cuota sin alteraciones.
2. Completar Checkout con tarjeta de pruebas y simular evento firmado; verificar solo después del pago que existe **una** organización y exactamente los asientos contratados.
3. Reenviar el mismo webhook; comprobar idempotencia, sin duplicar empresa, asientos ni cobros.
4. Agregar un asiento con actualización pendiente y factura sin pagar; los permisos no deben incrementarse antes de invoice.paid.
5. Intentar reducir por debajo de los asientos usados; rechazarlo. Retirar asientos libres y comprobar sincronización.
6. Simular invoice.payment_failed, pago atrasado, cancelación y webhook fuera de orden; revocar/suspender correctamente, conservar historial y recuperabilidad del evento.
7. Desconectar el webhook y volverlo a procesar; verificar que la organización no aparece pagada por error ni queda una suscripción pagada sin organización recuperable.
8. Ejecutar pruebas de autorización entre distintas empresas, quotas, aislamiento y verificación de logs sin PII.
9. Documentar resultados reales, eventos Stripe Test anonimizados y los ajustes en el roadmap. Solo tras los nueve casos aprobados considerar activación comercial real en una decisión separada.

**No confundir** las pruebas unitarias de precios/reglas o el build con evidencia de un pago de prueba real. El checkout actual de producción no se utiliza para estos escenarios.

## Cobertura offline previa al E2E
`tests/stripe-webhook-scenarios.test.mjs` firma eventos con el SDK real de Stripe y los procesa con la ruta real del webhook, con API de Stripe y base de datos simuladas. Cubre en parte los casos 2, 3, 4, 5, 6 y 7: activación verificada una sola vez, reenvío idempotente, firma falsa, metadatos que no coinciden con el precio cobrado, reintento tras fallo, entrega concurrente, `invoice.payment_failed`, facturas fuera de orden, estados de suscripción, cancelación con historial, asientos con actualización pendiente, mínimo de asientos y cliente ajeno. **No sustituye** la ejecución real en Stripe Test, que sigue pendiente.
