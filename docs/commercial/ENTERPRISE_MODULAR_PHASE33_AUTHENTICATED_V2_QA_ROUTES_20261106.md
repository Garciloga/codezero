# Enterprise Modular — Fase 33: rutas autenticadas de solicitud y revisión v2 (solo QA)

**Fecha:** 6 de noviembre de 2026. **PR:** #595 DRAFT.
**Rama:** `integration/enterprise-modular-main-20261105`.
**Entorno:** exclusivamente el Supabase aislado `garciloga-qa` (`lfbviwinvgcydgcpfezp`) y Stripe TEST.

## Implementado

### Solicitud empresarial

Ruta `POST /api/enterprise-modular/test-seat-v2-request`.
- `lib/enterprise-qa-v2-seat-actions-server.ts` verifica sesión y empresa usando `requireCustomerQuoteManager` y `readCustomerQuote`. Jamás acepta en el formulario `subscription_id`, `stripe_price_id`, `checkout_session_id` o un `invoice_id` arbitrario.
- Deriva empresa, cotización y revisión, contrato anual original, primera ampliación pagada y las ampliaciones v2 posteriores desde recibos QA firmados, con límite estricto de 25. Cuando falta un elemento, es incongruente o hay más de un contrato ambiguo, falla cerrado.
- Recorre secuencialmente cada comprobante v2, verificando identidad de empresa y quote, precio, `predecessor_invoice_id`, `old_seats`, `requested_seats`, fechas crecientes, `amount_paid_cents = amount_due_cents`, período y ausencia de duplicados de evento, factura y solicitud. Así una cadena 5 → 8 → 12 no puede utilizar comprobantes ajenos.
- Consulta Stripe TEST **solo por GET** para sesión Checkout y suscripción `active` sin `pending_update`/cancelación, intervalo anual MXN, mismo número de seats y período. `stripe.invoices.createPreview` solo calcula la prorrata; no crea un cobro. Rechaza aumentos cuyo estimado supere el máximo confirmado por el manager y el límite del laboratorio.
- Si todo coincide y el flag está activo, ejecuta únicamente `enterprise_qa_seat_v2_submit`: el comprobante SQL devuelve `mayCallStripe:false`, `grantsEntitlements:false`.

### Aprobación de Dirección

Ruta `POST /api/enterprise-modular/owner-seat-v2-review`.
- Usa sesión verificada y `reviewOwnerDetail` que revalida el propietario de la plataforma; requiere empresa y cotización exactas, revisión comercial aprobada e importe certificado.
- Rechaza que el dueño sea el mismo solicitante, una revisión antigua, Stripe Live y decisiones inválidas. Las razones de rechazo tienen entre 10 y 500 caracteres.
- La RPC `enterprise_qa_seat_v2_decide`, ya instalada en QA, verifica de nuevo rol owner, persona distinta, cotización actual y período no vencido. Únicamente añade un asiento de revisión; no actualiza contrato ni cantidad de licencias.

### Seguridad de ambas rutas

- `getServerUser()` + email confirmado, `trustedWorkspaceMutation()` (mismo origen), `boundedForm(req,4096)`, lista explícita de campos y rechazo de claves repetidas.
- `consumeRateLimit` por identidad, confirmación exacta distinta para empresa y Dirección; respuestas `Cache-Control: private, no-store`.
- Banderas nuevas **OFF por defecto** y dependientes de las ya existentes para QA:
  ```env
  GARCILOGA_ENTERPRISE_QA_SEAT_V2_SCHEMA_VERIFIED=0
  GARCILOGA_ENTERPRISE_QA_SEAT_V2_REQUEST_WRITES=0
  GARCILOGA_ENTERPRISE_QA_SEAT_V2_OWNER_REVIEW_WRITES=0
  GARCILOGA_ENTERPRISE_QA_SEAT_V2_REQUEST_MAX_CENTS=0
  ```
- Adicionalmente necesita `CODEZERO_WORKSPACE_SANDBOX=1`, `CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_SANDBOX_PROJECT_REF` del proyecto QA, URL Supabase correspondiente, flags previos de cuotas y `STRIPE_TEST_SECRET_KEY` privada. La propiedad `GARCILOGA_ENTERPRISE_QA_SEAT_V2_REQUEST_MAX_CENTS` debe ser un entero positivo dentro de rango explícito. Nunca exponer `service_role` al cliente.
- `tests/enterprise-modular-qa-v2-authenticated-routes.test.mjs` incorporado al runner offline para revisar gates, sesiones, CSRF, aislamiento, vinculación de facturas, preview, consentimiento, rate limit y ausencia de Stripe UPDATE.

## Evidencia observada y límites

- La vista previa de fase 32 `dpl_Fidk46ePWVq9fchFYCLmz5ZJM3aQ` quedó READY en commit `eb7903deb429174a30519eef8a5f7a573947a165` con pruebas previas; esto **no** certifica el nuevo código de rutas.
- Preview de fase 33 `dpl_36tGPwj8UiWH9qneAF15GQJRUDYR` del SHA `c0202a50fc1ecddd6837d7d253102ba96cc309e2`: al menos **287 pruebas unitarias PASS** y sin errores en la lectura inicial, con Next build aún en progreso.
- Se solicitó otra preview `dpl_3TweGUrxq611vBt1v3yb9cRqMYtQ` para SHA `fa0f073f211d645146bd824164844a29fef5b73d`, incluyendo verificación reforzada de la cadena; **no declarar READY sin inspeccionar su estado exacto**.
- PostgreSQL QA leído tras la implementación: **0 solicitudes, 0 revisiones, 0 reservas y 0 recibos v2**. No se hicieron llamadas Stripe mutantes ni se crearon clientes de prueba.
- Esta fase **no incluye todavía formularios de UI visibles, webhook firmado v2, escritor de recibos, ni el ejecutor de la segunda ampliación**. No afirmar que el recorrido funcional está certificado sin la prueba autenticada de las rutas y una ampliación realmente pagada en Stripe Test.
- El PR #595 sigue divergente de `main`, sin merge. No se alteró Supabase de producción ni Stripe Live; E2E/GitHub Actions no se usan como bloqueo automático del preview, pero quedan pendientes para certificación integral.

**Prioridad siguiente:** formularios QA visibles para manager/owner, webhook independiente para `invoice.paid` v2 y reconciliación de su recibo inmutable; después prueba sintética de dos ampliaciones y renovación de anualidad, y finalmente una integración segura desde main.
