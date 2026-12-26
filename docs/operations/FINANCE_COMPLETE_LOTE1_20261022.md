# Lote 1 · Finanzas completas · 22 de octubre de 2026

Se construye sobre Finanzas/FinOps (#168). Hay tres pantallas nuevas en `/internal/finance`: **CFDI y comprobantes**, **Conciliación Stripe** y **Alertas**. Se agrega navegación común y la carga de comprobantes en Gastos y renovaciones. El acceso sigue siendo Owner o Finanzas, con cuenta activa y sin sesión de soporte.

## Entregado

- **CFDI 4.0 recibidos:** se carga el XML timbrado. Antes de leerlo se rechazan DTD y entidades, CFDI 3.3, nómina/traslado, XML sin timbre y RFC inválidos. Los importes pasan a centavos exactos. PostgreSQL vuelve a calcular `subtotal − descuento + traslados − retenciones = total`, y cualquier diferencia queda marcada para revisión, igual que un receptor distinto a la entidad, impuestos locales o la falta de tipo de cambio. El folio fiscal es único. El XML se guarda como comprobante privado, puede vincularse a una factura FinOps y se consulta en el servicio público de SAT. Si SAT no responde, el estado queda «error», nunca «vigente».
- **CFDI emitidos (PAC):** el borrador de ingreso MXN se calcula con IVA entero por concepto y aplica la regla PPD↔99. Se requieren los datos fiscales del emisor (`GARCILOGA_CFDI_ISSUER_RFC/NAME/REGIME/ZIP`). El adaptador Facturama API 3 usa sandbox por defecto y solo se activa con `GARCILOGA_CFDI_STAMPING=1`, `CFDI_PAC_PROVIDER=facturama` y credenciales. El timbrado se toma con una sola reserva activa, con un máximo de 10 intentos, y `stamped` exige UUID. Un timeout o una respuesta sin UUID se registra como **incierto**: para reintentar hay que confirmar en el portal del PAC que no se timbró.
- **Comprobantes privados:** se usa el bucket privado `finance-documents` (5 MB). Se aceptan PDF, CFDI XML, PNG, JPG y WebP, identificados por su contenido. Cada archivo lleva SHA-256 verificado después de subirlo. El registro es idempotente y se rechazan duplicados por destino. Al anular un comprobante, sus bytes y su auditoría se conservan. Las descargas se registran en auditoría y se sirven con un enlace firmado de 60 s en modo descarga.
- **Conciliación Stripe:** se importan en solo lectura las transacciones de saldo y los payouts, con un rango máximo de 93 días y una sola importación a la vez. Los montos de cada movimiento no cambian y se verifica `net = amount − fee`. El resumen por moneda separa cobros, reembolsos, disputas, comisiones y payouts. Un payout queda conciliado solo cuando la suma neta de sus movimientos coincide exactamente con el depósito. Los payouts manuales se señalan aparte.
- **Alertas y avisos:** se usan claves deterministas para renovaciones FinOps, cuentas por pagar o cobrar (ventanas 30/14/7/1/vencido), CFDI faltante 3 días después del pago, CFDI cancelado, no encontrado o en revisión, y payouts sin conciliar después de 2 días. Las alertas cuya causa ya se resolvió se suprimen. La entrega es un resumen diario por Resend con `Idempotency-Key`, reserva de envío y reintentos de 15 min, 1 h, 4 h y 16 h, hasta 5 intentos. El envío está apagado salvo `GARCILOGA_FINANCE_ALERT_EMAIL=1`, `GARCILOGA_FINANCE_ALERT_TO` y `GARCILOGA_FINANCE_ALERT_FROM`. Una alerta se puede marcar como atendida y queda auditada.
- **Ejecución programada:** el cron diario de Vercel `/api/cron/finance` (13:40 UTC) importa los últimos 3 días de Stripe, vuelve a consultar en SAT hasta 10 CFDI pendientes y recalcula y envía las alertas. Cada paso informa su resultado por separado.

## Validación

- TypeScript y `next build` correctos.
- 25 pruebas Node nuevas (CFDI, comprobantes, Stripe, alertas y rutas con PAC, SAT y almacenamiento simulados), más las 26 focales de Finanzas: 51/51 PASS.
- `scripts/finance-complete-db-check.mjs` en PGlite: 11 verificaciones PASS. Cubren idempotencia, conflictos, permisos, RLS en 6 tablas, recálculo de totales, reserva de timbrado y de sincronización, conciliación exacta, reintentos de alertas y auditoría.
- Las páginas se revisaron con datos DEMO a 390 y 1280 px sin desbordamiento horizontal.
- Suite completa: 745/750. Las 5 fallas ya existían en `main` antes de este lote (traducciones, orden de capas CSS e ISR corporativo). Las pantallas internas nuevas, como FinOps, están solo en español porque CFDI y SAT son propios de México.

## Límites que permanecen

- No hay credenciales de PAC ni sandbox certificado; el timbrado sigue **apagado**.
- La firma digital del XML no se verifica localmente; la referencia es el estado SAT.
- No se emiten CFDI de pago (complemento P) ni cancelaciones ante SAT.
- La conciliación no crea asientos contables ni modifica el libro; las comisiones no se registran automáticamente como egreso.
- El correo de alertas requiere remitente verificado.
- Faltan el E2E autenticado en producción y la aceptación contable.

## Reversión

Desactivar `GARCILOGA_FINANCE_ENABLED` o `GARCILOGA_INTERNAL_CENTER_ENABLED` oculta las pantallas, y el cron responde `disabled`. Las variables de PAC y de alertas apagan cada función por separado. La migración es aditiva: no se borran tablas, comprobantes ni auditoría.
