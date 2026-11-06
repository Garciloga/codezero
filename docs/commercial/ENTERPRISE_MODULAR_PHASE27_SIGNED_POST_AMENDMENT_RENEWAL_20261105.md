# Garciloga Enterprise Modular — Fase 27: webhook firmado de renovación después de ampliar seats

**Rama:** `integration/enterprise-modular-main-20261105`. **PR:** #595 DRAFT.
**Fecha:** 5–6 noviembre de 2026. **Entorno:** Stripe TEST y Supabase `garciloga-qa`, jamás Live.
**Regla de cobro:** la anualidad original, la ampliación prorrateada y la nueva renovación anual son tres hechos distintos. Ninguno concede derechos reales automáticamente.

## Desarrollo incorporado

1. `lib/enterprise-qa-post-amendment-renewal-invoice-policy.ts` valida de modo puro una factura anual `subscription_cycle` pagada en Stripe TEST: firma previamente verificada, coincidencia empresa/quote/revisión/solicitud/suscripción, tres facturas diferentes, cantidad actualizada de seats, tarifa anual por unidad en MXN, período anual completo, continuidad temporal, pago íntegro, cero descuentos, impuestos verificados y ausencia de Live/pagos manuales.
2. `lib/enterprise-qa-post-amendment-renewal-webhook-server.ts` lee el evento firmado, localiza una ampliación TEST ya pagada en `enterprise_modular_qa_seat_amendment_invoices` y consulta al proveedor `stripe.invoices.retrieve`, `stripe.subscriptions.retrieve` y `stripe.checkout.sessions.retrieve` (**GET únicamente**). Contrasta con la solicitud de cambio y con la anualidad pagada original, la intención Checkout previa, metadata de la suscripción y la **instantánea inmutable** de metadata de la factura, la cantidad actual de licencias, la única línea anual y el último período en Stripe.
3. La escritura es **solo INSERT del comprobante QA** en `enterprise_modular_qa_post_amendment_renewals`, cuando el esquema haya sido verificado y la bandera específica esté activada. Reintentos exactos del mismo evento se reconocen por su registro inmutable; una factura duplicada con otro evento o datos contradictorios se rechaza. Una entrega firmada y ya registrada puede confirmarse aunque Stripe tenga una renovación posterior.
4. `app/api/enterprise-modular/test-post-amendment-renewal-webhook/route.ts` ofrece una entrada independiente `POST` que valida la firma sobre el cuerpo original con secreto exclusivo `STRIPE_TEST_POST_AMENDMENT_RENEWAL_WEBHOOK_SECRET`, rechaza Live y cuerpos mayores de 256 KiB. En fallo de proveedor o ledger, responde 503 para permitir reintento de Stripe. No se aceptan llamadas desde el navegador sin firma.
5. El webhook anual original `lib/enterprise-test-webhook-server.ts` deja las renovaciones posteriores a una ampliación para este nuevo flujo **solo cuando** se verifican un comprobante inmutable de aumento en QA y las banderas del nuevo webhook. Las anualidades sin ampliación continúan por su manejador original. Nunca se reemplazan cantidades ni facturas del Checkout inicial.
6. `docs/commercial/sql/ENTERPRISE_QA_SEAT_POST_AMENDMENT_RENEWAL_LEDGER_REVIEW_ONLY_20261105.sql` añade la propuesta independiente de ledger RLS/service_role, registro append-only, triple identidad de factura, FK al aumento pagado y a la empresa, bloqueo de periodos superpuestos y serialización por suscripción mediante advisory transaction lock. **No aplicar a producción**.
7. `tests/enterprise-modular-qa-post-amendment-renewal-webhook.test.mjs` incorporado a `scripts/enterprise-modular-offline-check.mjs` con protección contra falsificaciones, facturas repetidas, cobro parcial, moneda Live, impuesto no certificado, intervalo anual no válido y autorización separada.

## Banderas nuevas, apagadas por defecto

```env
GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_SCHEMA_VERIFIED=0
GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_WEBHOOKS=0
STRIPE_TEST_POST_AMENDMENT_RENEWAL_WEBHOOK_SECRET=(solo en entorno QA, secreto privado)
```

Son adicionales a `enterpriseQaSeatOwnerDecisionsEnabled`, que exige entorno aislado, Checkout TEST, solicitud empresarial y revisión de Dirección. Se requiere una clave `STRIPE_TEST_SECRET_KEY` (`sk_test_...`) en el servidor QA. El endpoint jamás acepta claves Live ni habilita cobros por su cuenta.

## Estado y validaciones

- Las pruebas puras del nuevo flujo forman parte de la compilación automatizada de Vercel; verificar por SHA exacto antes de declarar READY.
- La primera compilación fase27 aprobó **222 pruebas**, pero encontró un tipo obsoleto de Stripe `InvoiceLineItem.proration`. Se corrigió para emplear `billing_reason=subscription_cycle`, exactamente una línea anual, período completo, cantidad/importe y precio anual verificados. El preview `dpl_GpwBsLmi7ZTYWziLo558acYAKUFj` del commit `8051b2cd7bbda4264a9ad8a41c0302a9ac2f68fb` alcanzó **READY**, con 222 pruebas + TypeScript + Next compilados; aún no certifica los cambios posteriores de lectura de ledger firmada hasta completar un nuevo build.
- **Supabase QA instalado y auditado:** se aplicó `enterprise_qa_post_amendment_renewal_ledger_20261105` únicamente a `garciloga-qa` (`lfbviwinvgcydgcpfezp`). La comprobación de catálogo confirmó RLS, 4 FK, 3 claves/UNIQUE, 1 trigger, SELECT de anon negado, INSERT de authenticated negado, INSERT de service_role autorizado y **0 filas**. La existencia de la tabla no certifica pagos firmados ni activa el webhook; faltan pruebas de concurrencia y firmas reales con una empresa sintética. La base de producción sigue intacta.
- El historial actual en Stripe TEST no contiene una anualidad Enterprise Modular de QA pagada que permita una renovación posterior a ampliación; no inventar factura ni afirmar pruebas E2E realizadas.
- **Sin Stripe Live, sin CFDI, sin cambios de permisos, sin merge y sin despliegue a producción.** Próximos frentes: ensayo firmado de webhook, recuperación de fallos de proveedor, conciliación de contratos y reducción de seats, reconcile con main y publicación autorizada.

El hecho de que Vercel esté READY significa compilación/publicación de vista previa, no verificación funcional de pagos, fiscalidad, multiempresa o permisos.
