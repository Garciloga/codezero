# Garciloga Enterprise Modular · Fase 17 · Conciliación de derechos y cambios de licencias

**Fecha:** 5 de noviembre de 2026. **PR:** #595 (DRAFT). **Alcance:** QA y preparación; no suscripciones Live, cambios de contratos vigentes ni acceso nuevo.

## Desarrollo entregado

### Conciliación empresarial, sin sustitución de derechos

- `lib/enterprise-modular-contract-reconciliation.ts` calcula un expediente de derechos futuros a partir de una cotización del catálogo propuesto, el catálogo `lib/commercial-catalog.ts` y los permisos existentes del cliente.
- La fuente operativa sigue siendo `organization_module_entitlements` y las verificaciones backend/RLS. Ni una cotización aprobada ni un `paid_test` cambian permisos.
- Se preservan los permisos vigentes: los derechos existentes activos se enumeran como `preservedEntitlements`. El algoritmo rechaza IDs inválidos, entradas duplicadas y fechas/cantidades manipuladas.
- El mapeo **solo es parcial**: `plan_enterprise` representa un contrato antiguo no apto para vender con precio propuesto, y `workforce_pro` puede aludir a `time_tracking`, pero incluye más funciones de las que esta clave certifica. Harkat, Finanzas, Nara, talento y analíticas no disponen todavía de una certificación equivalente. **Todos siguen bloqueados para activación automática**.
- `lib/enterprise-modular-owner-contract-review-server.ts` consulta los derechos vigentes del cliente únicamente después de validar la identidad del propietario y la cotización, y todas las consultas están filtradas por `organization_id`.
- La pantalla `/admin/direccion/cotizaciones/[quoteId]` muestra el inventario a conservar y cuáles módulos requieren validación, sin controles de venta o escritura.
- Corregido un fallo de la validación anterior: los planes **Essential y Growth**, sin complementos, ya no provocan un error de `ENTITLEMENT_MODULES_EMPTY`. El plan base sigue pendiente de certificación comercial.

### Cambios de seats, facturación y reembolsos

- `lib/enterprise-modular-contract-amendments.ts`: política determinista para aumentar o disminuir licencias de un contrato anual verificado. Aumentos requieren preview real de prorrateo y, antes de ejecutarse, consentimiento y aprobación del propietario. Reducciones solo se programarían para el final del período pagado. Sin reembolsos automáticos ni cantidades inventadas.
- `reviewEnterpriseRefund` clasifica peticiones de reembolso por factura pagada, importe válido, pertenencia a la empresa, aprobación y disputas. **No realiza transferencias ni ejecuta `refunds.create`**.
- `lib/enterprise-test-seat-amendment-preview-server.ts`: obtiene el único Checkout de prueba del manager asociado a una cotización aprobada; valida empresa, identidad, suscripción y `price_id`. Exige **comprobante firmado de factura TEST pagada en la base de evidencia** antes de pedir al proveedor una simulación de prorrateo con `stripe.invoices.createPreview`.
- La ruta `POST /api/enterprise-modular/test-seat-preview` requiere sesión verificada, origen de confianza, limitador de tasa, tamaño máximo de formulario y no-cache. La simulación tiene estado de solo lectura.
- La pantalla del cotizador incorpora controles de simulación de licencias, visibles solo en un expediente aprobado y bajo la bandera `GARCILOGA_ENTERPRISE_TEST_SEAT_PREVIEW=1`, que a su vez exige las banderas de Checkout Stripe Test. No realiza cobros ni cambios.
- Tras volver de Stripe, la ruta permite recuperar **un único** intento ligado al manager, empresa y cotización. Si existen 0 o 2+ intentos, el método falla cerrado; no selecciona arbitrariamente otro pago.

### Verificaciones

- `tests/enterprise-modular-contract-reconciliation.test.mjs`: continuidad de permisos, planes sin módulos, diferencia entre catálogo propuesto y derechos existentes, aumentos/reducciones, revisión manual de reembolsos y privacidad.
- `tests/enterprise-modular-test-seat-preview.test.mjs`: propietario de la suscripción, factura firmada persistida, límites de Stripe TEST, ausencia de escrituras, control CSRF y render condicionado.
- Ambas añadidas al runner `scripts/enterprise-modular-offline-check.mjs` y al workflow específico.
- Vercel Preview final solicitado para commit `ef97a0152574f738345cbb831f288fdcb8bb8f42`, deployment `dpl_GZzttcmZu7RVQu4QJLJB8W6gzfNP`. **No declarar aprobación de build sin revisar el estado final y sus registros**.
- Las pruebas anteriores de fase 16 fueron aprobadas en un despliegue distinto, y **no certifican este commit**.

## Bloqueos que quedan para un servicio completamente terminado

1. Certificar cada módulo anunciado contra rutas funcionales, backend/RLS y derechos comerciales, sin vender funciones `planned` ni módulos internos de Garciloga a clientes.
2. Aprobación de precios, contratos y facturación fiscal mexicana; selección y registro de IVA/CFDI y política de reembolsos/renovaciones.
3. Programación autorizada de cambios de licencias y reconciliación Live con eventos firmados. La fase 17 solo ofrece la simulación de cambios de Stripe Test; no hay actualización automática de contratos reales.
4. Credenciales QA de Supabase secret y `sk_test_` por rama en Vercel: continúan pendientes de instalar de forma segura. Webhook Stripe TEST deshabilitado, sin comprobantes de pagos genuinos. Flujos con manager y owner autenticados aún pendientes.
5. Realizar las pruebas finales de aislamiento multiempresa y Stripe Test, revisar PR #595 contra `main`, fusionar y desplegar únicamente los módulos certificados. E2E generales no son bloqueo automático, pero pruebas especializadas de pago, autorización y acceso sí son obligatorias para cobrar.

No estimar porcentaje preciso sin certificar los módulos pendientes. **No se ha completado el 100 % del desarrollo comercial.**
