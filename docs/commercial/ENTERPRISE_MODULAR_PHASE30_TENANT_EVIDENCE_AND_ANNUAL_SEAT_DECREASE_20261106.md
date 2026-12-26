# Garciloga Enterprise Modular — Fase 30

**Entorno:** rama QA `integration/enterprise-modular-main-20261105`, PR #595 DRAFT.
**Fecha:** 6 noviembre 2026 (America/Mexico_City).
**Alcance:** fortalecimiento de evidencia QA multiempresa y revisión segura de reducción de licencias al final de la anualidad. NO es un motor de cambios de Stripe/Live.

## Aislamiento reforzado de evidencia anual

- `lib/enterprise-test-owner-evidence-server.ts` lee y devuelve ahora `organization_id` y `quote_id` del **propio comprobante inmutable**, además de `quote_revision`. Se revisan explícitamente los tres contra la empresa/cotización autenticada de Dirección: no depende solo del filtro de Supabase.
- `lib/enterprise-qa-test-lifecycle-certification.ts` exige que la anualidad `paid_test` o `renewal_paid_test` pertenezca exactamente a la empresa, cotización y revisión; vincula solicitud y factura con la **misma fecha de fin del período pagado**, no un período posterior arbitrario. Así se evita certificar una solicitud antigua usando la factura de una renovación distinta.
- El expediente de Dirección transporta esos identificadores a la política pura. `tests/enterprise-modular-qa-test-lifecycle-certification.test.mjs` contiene los casos negativos de factura de otra empresa, otra cotización y otro período.
- La tabla de Supabase de QA no ha cambiado: se contrastaron por SELECT los nombres de columnas `consent_by`, `review_kind`, `paid_through`, `stripe_price_id`, `quote_revision`, etc.

## Reducción anual de seats (sin ejecución)

- `lib/enterprise-qa-seat-decrease-boundary-policy.ts` revisa una reducción estricta, mínimo cinco seats, desde una suscripción anual existente. Exige consentimiento empresarial registrado, aprobación de Dirección por identidad distinta, anualidad pagada firmada y un proveedor Stripe TEST activo, sin cambios pendientes/cancelación, mismo tenant, quote, revisión, precio, cantidad y fecha de fin.
- Antes de llegar al fin de la anualidad sólo devuelve `eligible_for_future_boundary_review` y una **fecha candidata de revisión**, nunca un asiento programado ni una actualización de Stripe.
- En/tras el vencimiento devuelve `renewal_boundary_requires_fresh_approval`: se requiere **nuevo consentimiento, revisión del precio y aprobación expresa** antes de cualquier reducción o modificación contractual. No reembolsa el período ya pagado ni revoca inmediatamente accesos.
- `lib/enterprise-qa-seat-decrease-read-server.ts` es read-only, usa `reviewOwnerDetail` y lectura `service_role` de la solicitud/revisión/ledger QA, recupera la suscripción únicamente por `stripe.subscriptions.retrieve` con `STRIPE_TEST_SECRET_KEY`. Requiere `enterpriseQaSeatOwnerDecisionsEnabled` y `GARCILOGA_ENTERPRISE_QA_SEAT_DECREASE_READ=1` (OFF por defecto).
- `app/admin/direccion/cotizaciones/[quoteId]/page.tsx` muestra un panel de revisión de reducción con motivos de bloqueo y leyenda explícita: **ninguna acción real ha sido programada**.
- `tests/enterprise-modular-qa-seat-decrease-boundary.test.mjs` verifica mínimo de licencias, rechazo de aumento disfrazado, distinción entre usuario y owner, moneda y período, Live/mensual/anomalías/tenant ajeno y cero cambios de acceso o devolución.

## Pendientes del frente completo

1. Aún NO existe un programador real de reducciones automáticas ni actualización Live de Stripe; desarrollar primero la política comercial de prorrateos, consentimientos, contratos antiguos y auditoría de renovaciones.
2. Ejecutar una prueba sintética autenticada con dos usuarios QA de roles distintos para la solicitud/aprobación de reducción, y otra organización QA para verificar aislamiento. No fabricar comprobantes pagados de Stripe.
3. Confirmar el resultado READY del último SHA y revalidar la suite Enterprise al conciliar con el `package.json` actualizado de `main`.
4. Reconciliar PR #595 con la rama `main` actual. No forzar merge de una rama centenares de commits behind.
5. Mantener todas las banderas de habilitación de cobros Live, descuentos y asignación de derechos apagadas hasta autorización expresa del propietario.

**Resultado buscado:** impedir reducción anticipada, evitar comprobantes prestados entre empresas y mostrar exactamente qué autorización/evidencia falta. No se realizaron cobros, altas de clientes, migraciones o cambios de licencias.
