# Enterprise Modular — Fase 29: certificación por expediente y preparación de Stripe Test Clock

**PR:** #595, rama `integration/enterprise-modular-main-20261105`.
**Fecha:** 5–6 noviembre 2026, Mexico City.
**Ambiente:** solo `garciloga-qa` en Supabase; Stripe TEST. No fusionar ni activar Live.

## Problema que se corrige

El avance de compilación no equivale a un contrato anual firmado. Incluso si QA encuentra
un pago en una empresa, una solicitud de aumento en otra y una renovación en una tercera,
no puede certificar una trayectoria completa. El diagnóstico de suscripciones tampoco
debe confiar solamente en `subscriptions.list(status='all')`: Stripe advierte que
algunos objetos vinculados a Test Clocks no aparecen en listados generales sin
filtrar por cliente/recurso.

Referencia oficial:
https://docs.stripe.com/billing/testing/test-clocks/api-advanced-usage

## Cambios implementados

1. `lib/enterprise-qa-test-lifecycle-certification.ts` calcula **seis etapas**
   para un único expediente del propietario, enlazando la misma empresa,
   cotización, revisión, solicitud, suscripción, factura anual y factura
   de ampliación: (1) propuesta aprobada, (2) anualidad inicial TEST firmada,
   (3) solicitud empresarial, (4) revisión de Dirección, (5) factura adicional
   TEST pagada, (6) renovación posterior con comprobante firmado independiente.
   Sin permisos de lectura completos, errores o resultados truncados: estado
   `evidence_incomplete` y cero etapas acreditadas, no certificación ficticia.
2. La anualidad comprobada puede ser la **inicial (`paid_test`) o una renovación
   anual previa (`renewal_paid_test`)** antes de solicitar más licencias. Puede
   estar históricamente vencida cuando se evalúa el recorrido del siguiente
   año. Su vigencia posterior no es requisito para certificación histórica,
   pero su factura y período deben enlazarse a la misma solicitud. El test
   de disponibilidad para ejecutar una ampliación **sí** exige anualidad
   actualmente pagada.
3. `lib/enterprise-test-owner-evidence-server.ts` añade al comprobante anual
   de lectura su `quote_revision`. Una factura de una propuesta anterior
   no puede certificar una cotización revisada.
4. La vista `app/admin/direccion/cotizaciones/[quoteId]/page.tsx` muestra
   las seis etapas y porcentaje de **evidencia QA**, independiente del
   porcentaje estimado de desarrollo. No incluye un botón de certificación
   ni habilita contratos, licencias o cargos.
5. `lib/enterprise-qa-test-subscription-inventory.ts` permite hasta 20
   consultas `retrieve` de suscripciones TEST **solo** si sus IDs ya
   constan en el libro inmutable de anualidades pagadas de QA, para recuperar
   las que un Test Clock no muestra en el listado general.
   `lib/enterprise-qa-seat-diagnostics-server.ts` marca cualquier fallo
   de recuperación, resultado truncado o límite rebasado como inventario
   incompleto. Jamás modifica Stripe.
6. Pruebas negativas `tests/enterprise-modular-qa-test-lifecycle-certification.test.mjs`
   y `tests/enterprise-modular-qa-test-clock-subscription-inventory.test.mjs`,
   incluidas en `scripts/enterprise-modular-offline-check.mjs`: contemplan
   empresa ajena, revisión diferente, facturas incoherentes, respuesta
   parcial, expiración legítima y precios/IDs inválidos.

## Secuencia de certificación con datos sintéticos, NO ejecutada

- Preparar exclusivamente dos identidades de prueba `@codezero.example.test`
  en una organización sintética dentro de `garciloga-qa`; comprobar
  acceso aislado por roles empresa, Dirección y otra empresa distinta.
  Nunca usar usuarios o facturas de clientes reales.
- Crear y aprobar la cotización Enterprise Modular en QA, conservando
  copia de su revisión y presupuesto anual. Confirmar explícitamente
  el precio unitario MXN anual en Stripe Test.
- En ambiente aislado y con las banderas **separadas y deliberadamente
  habilitadas para QA**, completar el Checkout Stripe TEST con tarjeta de
  prueba y observar la firma de `invoice.paid`, el ledger anual y los
  mismos IDs de suscripción, precio, cliente y cotización.
- Obtener consentimiento de la empresa QA para ampliar seats, luego
  la aprobación explícita de Dirección (otra identidad), comprobar
  vista previa y tope de prorrateo, reservar operación única y
  verificar factura adicional firmada.
- Con Stripe Test Clock, avanzar tiempo de manera controlada hasta
  la renovación anual, verificar `subscription_cycle`, PaymentIntent
  `succeeded`, factura, ledger independiente y lectura de Dirección.
  Usar consultas filtradas por cliente/ID al revisar objetos de Test Clock.
- Negativos: payment `requires_action`, `invoice.payment_failed`,
  out-of-band, entrega repetida/invertida, tarifa alterada, factura
  de otra organización, replay concurrente y acceso entre empresas.
  Las seis etapas de evidencia NO sustituyen esos negativos.
- Apagar flags QA y retirar objetos sintéticos de Stripe tras
  documentar resultados. Cuidado: eliminar un Test Clock puede eliminar
  clientes y suscripciones asociados; **nunca** hacerlo sobre clientes
  de otra prueba.

## Bloqueos reales

- Sin empresa QA con factura anual Stripe TEST pagada, no hay
  una certificación E2E auténtica aunque el código compile.
- Permisos multiempresa, concurrencia, documentación de cobros
  Live/CFDI y contratos antiguos necesitan pruebas separadas.
- La rama #595 está significativamente divergente de `main`.
  Hacer reconciliación en rama limpia, revisión de diferencias y
  compilación antes de fusionar. GitHub Actions/E2E no son bloqueo
  general de la vista previa, pero tampoco pueden inventarse.

**Sin Stripe TEST mutante en este desarrollo; sin cambios en Supabase
de producción, sin Live, sin activar descuentos ni derechos reales.**
