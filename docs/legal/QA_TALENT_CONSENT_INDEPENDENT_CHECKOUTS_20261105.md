# QA · Contratación independiente y consentimiento Talent — Fase 5
**Fecha:** 2026-11-05 · **PR:** #586 · **Rama:** `feat/legal-trust-p0-20261105`

## 1. Protección adicional de evaluaciones Talent
- El endpoint `app/api/talent/on-demand/evaluations/candidate/route.ts` devuelve ahora el contenido privado de `prompt` y `rubric` solo cuando existe un consentimiento explícito vigente (`ready && consentValid`), no simplemente por recibir una invitación.
- La pantalla `app/talent/on-demand/evaluacion/evaluation-client.tsx` explica que el contenido aparece tras autorizarlo; al rechazar o revocar vuelve a ocultarlo en nuevas consultas.
- El contexto de `app/api/talent/on-demand/consentimiento/route.ts` valida que la empresa tenga tanto el `account_id` como el `owner_user_id` correspondiente a la solicitud antes de revelar el nombre de la empresa a la persona invitada.
- La autorización del candidato sigue asociada a su correo confirmado y token firmado indirectamente por hash. No se expone ningún token en logs ni métricas nuevas.

## 2. Nuevos flujos con consentimiento explícito
| Flujo | Consentimiento adicional | Validación servidor | Registro / efecto |
| --- | --- | --- | --- |
| Mis oportunidades | Términos y renovación mensual, separado de autorización de cobro | `body.termsAccepted === true` | Metadatos de Stripe: versión, confirmación y fecha |
| Seats empresariales | Términos, cancelación y renovación mensual, separado de autorización del pago y de asignación de roles | `terms_accepted=1` | Metadatos de Checkout y metadatos de actualizaciones a la suscripción, preservando los metadatos previos |
| Módulos empresariales | Aceptación explícita en alta y cambios con cargo | Cliente y servidor | Checkout versionado; cambios sujetos a conformidad específica después de cotizar |
| Talent suscripción legada | Consentimiento `talent-billing-v1` ya existente | Revisión pendiente de cliente y prueba Test | No se alteró el flujo existente |
| Talent On Demand pago único | Cotización aceptada y barreras de habilitación fiscal existentes | Aún requiere auditoría contractual completa | No se activó ni alteró Stripe Live |

Estas modificaciones son de aplicación en rama; **no se efectuaron cargos ni actualizaciones reales de Stripe**.

## 3. Tests y verificación
- `tests/legal-checkouts-and-talent-consent-20261105.test.mjs` incorpora cinco contratos de regresión: ejercicio privado postconsentimiento, coincidencia de cuenta empresarial en invitaciones, aceptación de Oportunidades, aceptación de seats y no-regresión del flujo Talent existente.
- Se actualizó `tests/talent-sensitive-privacy-boundary-20261105.test.mjs` para exigir que no se revele el ejercicio mientras el candidato siga en estado invitado.
- Ambas pruebas están incluidas en `npm run test:legal-trust`, que corre automáticamente antes de `next build`.
- **Preview validada en Vercel:** `dpl_6NST4ef4sgT1RK4qvY5MSQWraDox`, SHA de aplicación `186c8b05b3c7dc7d4b1ea6954f72a1d81aee049e` — **READY**. `npm run test:legal-trust` pasó **22/22** pruebas y se completó `next build` con verificación de TypeScript.
- Se detectaron y corrigieron dos regresiones en fixtures de `tests/opportunity-billing.test.mjs` por la nueva aceptación y se añadió el caso de rechazo de términos. `tests/usd-seat-checkout.test.mjs` incorpora la autorización legal en fixtures y un caso para bloquear su ausencia.
- **Smoke HTTP sin sesión en Preview:** `/cookies` y `/terms` respondieron 200; las rutas Talent OD de evaluación y consentimiento respondieron 404 `NOT_ENABLED` con flags apagadas. No prueba descargas con sesión.
- Queda pendiente QA HTTP autenticada, permisos de Storage y pruebas Stripe Test. El estado READY no las sustituye.

## 4. Pendientes de cierre
1. Verificar Stripe Test para Mis oportunidades, seats, módulos comerciales y Talent sin cargos reales ni uso de Stripe Live.
2. Probar que el mismo token de invitación no revela ejercicio después de revocación, desde dos navegadores o sesiones de prueba.
3. Auditar los otros checkouts independientes para consentimiento verificable y versión contractual específica del producto.
4. Revisión jurídica de avisos públicos, condiciones de los cobros y acceso a RR. HH. antes de fusionar el PR.
5. La migración de privilegios de la columna `note` continúa solo en QA; no modificar en producción antes de desplegar UI conciliada.
6. Continuar controles de retención y supresión de documentos, permisos Storage y auditoría de solicitudes ARCO.


## 5. Lectura de catálogo en Stripe Test (sin cargos)
Se consultó únicamente el listado de precios **activos en la cuenta Stripe Test** conectada a Garciloga. Aparecen:
- Plan Starter de prueba: **249 MXN mensuales**.
- Plan Pro de prueba: **699 MXN mensuales**.

No aparecieron otros Price activos en esa consulta (sin paginación pendiente). Esto **no valida** que los flujos de seats, Talent, add-ons ni pagos por uso estén configurados en Stripe Test: pueden usar importes dinámicos, cuentas/envíos separados o no estar habilitados. No se crearon PaymentIntents, sesiones, clientes ni suscripciones en Stripe.

## Evidencia previa
- Matriz principal: `docs/legal/COMPLIANCE_TRUST_20_PUNTOS_20261105.md`.
- Aislamiento multiempresa en QA: `docs/legal/QA_ISOLATION_AND_COMMERCIAL_CONSENT_20261105.md`.
- Hotfix de vista en producción: `docs/legal/ACCOUNT_ENTITLEMENTS_SECURITY_HOTFIX_20261105.md`.

**Sin fusión de aplicación ni despliegue productivo en este cambio.**
