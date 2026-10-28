# Garciloga · P0 comercial, experiencia y seguridad · 27/10/2026

**Estado:** implementación inicial en rama aislada; no fusionada, no desplegada, sin Stripe Live ni cambios remotos en Supabase.

## Alcance aprobado y fuentes

| P0 | Necesidad | Entregable actual | Pendiente para cierre |
| --- | --- | --- | --- |
| P0-01 | Descuentos privados individuales/empresariales 5,10,…80% antes de pagar | `lib/p0/commercial-policy.mjs` valida grant, alcance, vigencia, redenciones y cupón Stripe de una factura | Backoffice owner, tabla RLS, checkout test, consumo webhook idempotente, auditoría |
| P0-02 | Starter solo un capítulo de Prisma con dashboard excelente PC/Android | `lib/p0/starter-prisma.mjs`: visibilidad por plan, progreso por etapas sin inventar evidencia | Enlace al PR #262 (Detroid), UI, datos reales, control API/RLS, QA Android |
| P0-03 | Upgrade mitad de ciclo con crédito por saldo no usado | `lib/p0/upgrade-proration.mjs`: intent de previsualización, bloqueo de incompatibles, add-ons intactos | Preview real de Stripe Test + consentimiento, cambio idempotente y webhook |
| P0-04 | Tickets con autor, fecha/hora y plan | Vista de operador `app/admin/support/page.tsx` y `[id]/page.tsx`: nombre/correo/ID, created_at, **plan actual** | Plan histórico inmutable al crear ticket mediante extensión revisada de `mutate_support_ticket`; QA y backoffice |
| P0-05 | Asignación empresarial de un único puesto: solo tareas/decisiones/resultados de ese puesto | `lib/p0/position-scope.mjs`: política de filtrado fail-closed | Enforzar en lecturas/escrituras servidor + RLS, endpoints de Prisma, E2E y revocación |

## Decisiones de producto y seguridad

1. **Control de descuentos:** autoriza owner, alcance user o team, plan, porcentaje, periodo de validez y posible límite de redenciones. Nunca aceptar porcentajes, códigos o empresas arbitrarios del checkout. Un descuento individual prima sobre uno de equipo, sin acumulación. Política inicial conservadora: cupón `once` (primera factura); descuentos recurrentes requieren nueva aprobación de producto y QA. El equipo debe ser probado por membresía activa en DB. Stripe debe verificar id, vigencia, `percent_off` y duración.
2. **Suscripciones:** cambio inicial solo Starter→Pro, misma moneda e intervalo y único item base. Stripe Invoice Preview es fuente de verdad para el crédito; mantener `proration_date` consistente en preview/ejecución. Bloquear invoices impagas, pending update, SCA pendiente y efectos ambiguos; conservar add-ons; no activar automáticamente sin una confirmación.
3. **Prisma:** nombre público Garciloga Prisma, nombre interno Detroid. Reusar el motor de PR #262; no duplicarlo. Starter ve un capítulo publicado seleccionado, no métricas ficticias ni contenido bloqueado vía API. Gráficos basados en intentos reales; simulaciones no certifican por sí solas.
4. **Soporte:** `support_tickets` ya registra `user_id` y `created_at`; la vista de operador enriquecida muestra **plan actual**, no lo presenta como plan de creación. Para cumplir el histórico, la RPC atómica deberá escribir `plan_at_creation` a partir del perfil de DB con sello temporal, sin confiar en form ni metadata cliente.
5. **Puestos:** un `positionKey` debe permanecer asociado a una asignación autorizada usuario-empresa. Toda consulta, escritura y exportación debe filtrar por puesto en servidor y RLS, no solo UI. Sin asignación activa: acceso denegado. Managers pueden ver únicamente personas de su organización según privilegios.
6. **Auditoría:** conservar quién activó/revocó grants, en qué momento y por qué, preservar IDs de transacciones y registrar cada cambio de plan y puesto.

## Integración y no-empalme

- Base: `main` SHA `0f99ac02f44683f386f011ec92c0a5c0e815c876`.
- Rama exclusiva: `feat/p0-commercial-experience-20261027`, aislada de la rama `detroid`.
- PR #262 permanece DRAFT. No modificar sus archivos ni fusionarlo; integrar posteriormente a través de adaptadores con contrato de acceso, una vez reconciliado por frente 6.
- No cambiar `main`, Stripe real, Supabase remoto ni APK Android.
- Evitar redefinir precios de plan. No aumentar precio ni alterar contratos actuales por estos cinco requisitos.

## Gates obligatorios para pasar de P0 a despliegue

- [x] Políticas puras y prueba local Node (9/9 PASS; ver `tests/p0-commercial-policy.test.mjs`).
- [ ] Verificar mismos tests contra SHA y CI de GitHub.
- [ ] `npm run typecheck`, `npm test`, `npm run build` y QA visual PC/Android.
- [ ] SQL local, aislamiento multiempresa RLS y pruebas de acceso directo/revocación.
- [ ] Stripe Test: nuevos descuentos, expiración, prorrateo exacto, invoice, 3DS, webhooks idempotentes.
- [ ] Operador: plan histórico capturado al emitir, identidad y privacidad validada.
- [ ] Integración real de Prisma/Detroid y verificaciones end-to-end.
- [ ] Aprobación de salida independiente; ningún cambio de cobranza en live sin pruebas.

## Notion P0

- [P0-01 Descuentos](https://app.notion.com/p/40752732bf9481d4a12ad6dc1bb7866b)
- [P0-02 Starter/Prisma](https://app.notion.com/p/40752732bf9481a4a9bbeabc165398eb)
- [P0-03 Upgrade](https://app.notion.com/p/40752732bf94816aac34c3a8d2127254)
- [P0-04 Tickets](https://app.notion.com/p/40752732bf9481f1a8ccde8a184da933)
- [P0-05 Aislamiento por puesto](https://app.notion.com/p/40752732bf9481d59a09c0a445326a82)

**Sin evidencia de features listas en producción:** cinco en curso, cero concluidas con todas las puertas de QA. El avance separado de Prisma/Detroid no cambia por esta rama.


## Avance de desarrollo adicional — mismo PR #274

**Código nuevo o ampliado:** 
- `app/admin/p0-discounts/page.tsx` + `discount-editor.tsx`: pantalla exclusiva del owner en sandbox para crear/revocar autorizaciones test por persona/equipo.
- `app/api/admin/p0-discounts/route.ts`: API sandbox con `requireOwner`, origen confiable, límites de tasa, comprobación de cupón `once` mediante clave `sk_test_` dedicada y RPC transaccional.
- `app/api/p0/discount-preview/route.ts`: preview de elegibilidad para el comprador autenticado, solo lectura, sin cupón ni datos de terceros; calcula desde pertenencias activas servidor.
- `lib/p0/discount-authoring.mjs`: valida autorización, porcentaje 5..80, destinatario, vigencia, límite de redenciones e idempotencia básica.
- `supabase/local_qa_drafts/p0_commercial_tickets.DRAFT.sql`: *sin ejecutar*. Grant privado, eventos de auditoría, RPCs `p0_discount_grant_create/revoke` (ambas solo service role) y trigger de `support_tickets.plan_at_creation` inmutable, con conservación del histórico antiguo como NULL.
- `app/admin/support/page.tsx` y `[id]/page.tsx`: lectura opcional del plan histórico si `GARCILOGA_P0_TICKET_HISTORY=1`, claramente separado del plan vigente.
- `lib/p0/assigned-position-access.mjs`, `app/api/positions/route.ts` y `app/positions/page.tsx`: bloqueo por membresía y puesto asignado, fail-closed en API y pantalla cuando `GARCILOGA_P0_POSITION_LOCK=1` **y** `CODEZERO_ENVIRONMENT=sandbox`. No es sustituto de RPC/RLS.
- `tests/p0-assigned-position-access.test.mjs`, `tests/p0-discount-authoring.test.mjs`.

**Evidencia local de pruebas puras:** `node --test tests/p0-*.test.mjs`: 16/16 PASS en copia aislada de `lib/p0` y sus tests. Se debe repetir usando checkout del SHA del PR. No se ejecutó TypeScript/build ni QA de navegador/Android. Los runs GitHub Actions 40628153288 (CI), 40628153272 (Security) y 40628153266 (Release evidence) aparecen FAILURE pero los steps consultados están vacíos; no se puede inferir la causa ni atribuirles un bug de código sin logs.

**Flags de integración QA (NO activar en producción):**
- `CODEZERO_WORKSPACE_SANDBOX=1`, `CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_SANDBOX_PROJECT_REF` correctamente aislado.
- `GARCILOGA_P0_DISCOUNT_OWNER=1` para el backoffice privado (necesita SQL draft validado e instalado solo en base local/QA).
- `GARCILOGA_P0_DISCOUNT_PREVIEW=1` para consulta privada de elegibilidad (sin Checkout).
- `GARCILOGA_P0_TICKET_HISTORY=1` **solo después** de aplicar el esquema de snapshots a QA; sin ello se muestra solo plan actual.
- `GARCILOGA_P0_POSITION_LOCK=1` para página/API de puestos en sandbox; requiere pruebas de permiso y bloqueo en RPC/RLS.
- `GARCILOGA_STRIPE_TEST_SECRET_KEY` dedicada, prefijo `sk_test_`; **nunca** usar `STRIPE_SECRET_KEY` live para este endpoint.

**Estado de transferencia:** ninguno de los cinco P0 cumple todavía todas las puertas para Zona de abordaje. Los controladores y políticas nuevos son candidatos a QA; falta validar entorno real, activar flags únicamente en QA, certificar RLS/Stripe Test y reconciliar PR #262. Sin integración de cobro o despliegue.
