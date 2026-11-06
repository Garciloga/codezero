# Enterprise Modular · Fase 22A — conciliación de facturas de ampliación (QA)

**Fecha:** 2026-11-05/06 · **PR:** #595 (DRAFT) · **Rama:** integration/enterprise-modular-main-20261105.

## Implementación

- Política pura `lib/enterprise-qa-seat-settlement-review.ts` para distinguir entre **factura de la anualidad original** y **factura separada por aumento de licencias**.
- La identidad de la factura anual original se obtiene **independientemente** del ledger inmutable que lee Dirección (`verifiedAnnualInvoiceId`). Si falta o no coincide con la referencia de la factura de ampliación, la solicitud se bloquea; la factura nueva no puede inventar su propio comprobante anual de referencia.
- Una factura `subscription_create` o `subscription_cycle` no acredita un aumento. La factura debe reflejar `subscription_update`, tener identificadores `in_` y `evt_` válidos, ser distinta de la original, estar asociada a la misma organización/cotización/revisión/solicitud/suscripción y reflejar la nueva cantidad de seats.
- Para admitir el comprobante *solo para revisión humana*, exige evento firmado, corroboración en el proveedor Stripe TEST, moneda MXN, `livemode=false`, importe cobrado íntegro, saldo cero y confirmación de impuestos cuando corresponda. No se asume ninguna tasa fija de IVA ni se confunde una estimación de prorrateo con un cobro.
- Para reducciones se marca `period_end` y no se acepta una factura adicional como condición de reducción. El plan jamás modifica Stripe, concede permisos, cobra, sustituye derechos heredados o programa una baja por sí solo.
- `readEnterpriseQaOwnerSeatRequests` expone a Dirección el ID de la suscripción de TEST en una lectura que conserva el filtro de empresa y cotización, sin información de otros tenants.
- En el expediente de Dirección, los nuevos indicadores son **conservadores**: la anualidad de prueba se puede cruzar con el ledger original, pero la suscripción del proveedor y la conciliación de derechos heredados siguen **no verificadas**. El comprobante de pago adicional se deja `null` porque todavía no existe un ledger independiente y certificado de facturas de ampliación. Por ello el panel no muestra autorización para aplicar cambios.
- Batería `tests/enterprise-modular-qa-seat-settlement-review.test.mjs`: anualidad reaprovechada, renovación falsa, factura duplicada, importe parcial, tenant equivocado, suscripción equivocada, falta de firma, IVA no verificado, período vencido y reducción futura. Integrada al runner `scripts/enterprise-modular-offline-check.mjs`.

## Restricciones operativas

Esto es una **política de revisión y una interfaz de diagnóstico**. Aún no implementa el cobro de la ampliación, el ledger de un evento de prorrateo verificado, el consumo de eventos de pago de ampliación, la actualización de Stripe Live, la conciliación fiscal definitiva ni el proceso contractual de concesión de licencias.

- No se ha aplicado SQL nuevo, ni hecho merge ni desplegado a producción.
- Los feature flags QA continúan apagados por defecto.
- La vista previa `dpl_GfLXfDgK6jhPNoexotw8NvhwBDds` quedó READY para commit anterior `59aa7723`, **no valida el commit de esta fase**.
- Hay divergencia con `main`: no forzar merge sin conciliar las mejoras recientes y comprobar el flujo de los dos roles y empresas.

## Siguiente frente

Implementar la captura real **solo TEST** de la factura de ampliación mediante el webhook firmado, registro inmutable ligado a request ID, proveedor, revisión, importe fiscal y evento idempotente. Luego desarrollar simulación de programación de reducción en Stripe TEST con su revisión del propietario, sin activar Live.
