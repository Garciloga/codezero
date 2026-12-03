# Reversión del lanzamiento de precios v2.1

## Antes de autorizar la salida

- Confirma el SHA del PR y el despliegue que sirve `garciloga.com` en Vercel. El corte del 26 de noviembre registró `480e78aa582d26eb829458fc0c7308e84423ac3b`, despliegue `dpl_7oxU1XWRCw33EChBvLGMd5ZSZnwQ`. Revalida el destino, guarda el despliegue anterior como referencia y verifica que admita rollback.
- Valida por separado el interruptor de nuevas sesiones y los controles de webhooks, precios y licencias. Ensaya el cierre de nuevas ventas manteniendo la conciliación de facturas y los derechos de clientes pagados.
- Guarda el inventario de sesiones abiertas, órdenes, recibos, licencias y precios v2.1 mediante consultas de solo lectura. Registra el estado del catálogo anterior y el resultado de una consulta de facturación legacy y otra de acceso de la organización propietaria.

## Contener la incidencia

1. Deshabilita la creación de nuevas sesiones v2.1. Revisa si quedan sesiones abiertas y si ya existen pagos en Stripe con los seis identificadores v2.1. Una devolución o cancelación requiere su flujo financiero y su evidencia propios.
2. Si Stripe y Supabase confirman que no existen sesiones abiertas ni pagos v2.1, revierte en Vercel al despliegue de producción validado. Conserva las tablas aditivas de Supabase y los objetos de Stripe para poder auditar y reintentar el lanzamiento.
3. Si existen sesiones abiertas o pagos v2.1, conserva la versión que aísla y procesa sus eventos. Mantén habilitada la recepción de webhooks y conserva los recibos, licencias y posiciones de reintento. Corrige hacia delante o vuelve a una versión que mantenga los manejadores v2.1 y preserve los derechos pagados.
4. Verifica qué despliegue sirve el dominio, que el servidor rechace nuevas compras v2.1 y que se pueda consultar y conciliar cualquier compra existente. Comprueba facturación legacy, acceso de la organización propietaria y aislamiento entre dos organizaciones. Registra hora, SHA, conteos y errores en el incidente.

## Renovaciones en los mismos términos

`pricing-360-v21-live-renewal.sql` conserva el RPC de pago inicial y añade el procesamiento transaccional de una factura recurrente con el mismo precio, intervalo y cantidad. Usa el precio canónico y la suscripción verificada para resolver la orden, exige un periodo contiguo y devuelve un resultado idempotente cuando ya existe el recibo exacto. El SQL debe instalarse antes del código que le envía facturas de renovación. Si existen renovaciones conciliadas, conserva sus recibos y derechos durante cualquier reversión. La prueba aislada de Supabase QA usó datos simulados y se revirtió en la misma transacción.

## Reembolsos y disputas

Instala `pricing-360-v21-live-risk.sql` antes del código del webhook. Antes de abrir compras, comprueba que el destino de Stripe reciba `refund.created`, `refund.updated`, `refund.failed`, `charge.refunded` y los eventos de creación, actualización, cierre y movimiento de fondos de disputas. Actualmente la configuración observada incluye `charge.refunded` y `charge.dispute.created`.

El webhook vincula el cargo con el recibo inmutable y consulta el estado actual en Stripe. Un reembolso parcial se registra sin suspender el periodo. Un reembolso total revoca la licencia del periodo correspondiente. Una disputa abierta o perdida suspende ese periodo. Cuando la disputa se resuelve a favor de Garciloga, la licencia vigente solo se recupera si la suspendió este mismo flujo y el cargo conserva un saldo pagado. Los movimientos sobre recibos antiguos quedan en el historial. Una disputa o devolución que llega antes del recibo se reintenta. Si el pago ya presenta riesgo al llegar la primera factura, la orden requiere revisión de conciliación y permanece sin licencia.

## Checkout Live con vinculación previa

Instala `pricing-360-v21-live-checkout.sql` con las compras cerradas. El cotizador muestra el botón de Stripe cuando el servidor comprueba que la organización y el administrador son elegibles, que existe un cliente Live vinculado previamente y que las 35 reglas y los seis precios están habilitados. Cada orden reserva una sola sesión y fija la clave de idempotencia. La sesión expira a las dos horas. Aplica también `pricing-360-v21-live-expiration.sql` y comprueba que el destino de Stripe entregue `checkout.session.expired`. La sesión se libera tras verificar el estado en Stripe y confirmar que la orden no tiene suscripción, recibo ni licencia. Las reservas sin sesión de Stripe requieren revisión operativa.

Apaga `checkout_enabled` o `GARCILOGA_PRICING_V21_LIVE_CHECKOUT` para cerrar nuevas compras. La verificación fiscal del checkout debe preceder a `GARCILOGA_PRICING_V21_LIVE_TAX_VERIFIED`. El retorno desde Stripe indica que el pago requiere comprobación. La licencia depende de la conciliación de la factura.

## Alta del cliente de facturación

Aplica `pricing-360-v21-live-customer.sql` después del SQL de checkout. La opción del cotizador también requiere `GARCILOGA_PRICING_V21_LIVE_CUSTOMER_SETUP`. Solo un administrador elegible puede preparar el perfil de facturación de México. Cada organización tiene una reserva de alta con clave estable y reintentos limitados a 19 horas. Si cambia el código postal o se agota esa ventana, revisa la reserva y el cliente de Stripe antes de realizar otra vinculación. La operación prepara el cliente, sin crear suscripciones ni cobrar.
