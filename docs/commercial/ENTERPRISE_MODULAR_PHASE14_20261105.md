# Enterprise Modular · Fase 14 · QA persistente y Checkout TEST

Fecha: 5 de noviembre de 2026. PR #595, rama `integration/enterprise-modular-main-20261105`. Mantener DRAFT.

## Migración: QA solamente

Se aplicó exitosamente **solo** al proyecto Supabase `garciloga-qa` (ref `lfbviwinvgcydgcpfezp`) la migración:
`qa_enterprise_modular_staging_owner_and_quote_20261105`
Su fuente reproducible está en `docs/commercial/sql/ENTERPRISE_MODULAR_QA_STAGE_ONLY_20261105.sql`.

Incluye: `platform_internal_organizations` (tabla vacía con forma compatible con producción), `enterprise_modular_quotes`, `enterprise_modular_quote_revisions`, trigger append-only y RPC `enterprise_quote_commit` SECURITY INVOKER. Todas las tablas tienen RLS; solo `service_role` puede acceder a los expedientes y ejecutar la RPC. `anon` y `authenticated` carecen de esos permisos.

**Verificación postmigración:** 3 tablas con RLS, 0 expedientes, 0 revisiones, 0 mappings internos. No se asignó al propietario ninguna empresa ni permiso especial. Producción **no** fue modificada; la migración QA no equivale a aprobación para producción.

**Advisors:** los 3 objetos aparecen con el aviso informativo `rls_enabled_no_policy`, intencional por tratarse de tablas exclusivamente de backend, sin políticas directas para clientes. Se verificó por separado que anon/authenticated no pueden hacer SELECT ni ejecutar RPC. Referencia: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy

## SQL real con membresías existentes, sin persistencia residual

`docs/commercial/sql/ENTERPRISE_MODULAR_QA_SMOKE_ROLLBACK_20261105.sql` usa un gerente válido de QA y datos de cotización ficticios en `BEGIN ... ROLLBACK`.

**7 aserciones superadas:** alta de borrador, envío con consentimiento, repetición idempotente, rechazo de revisión obsoleta, rechazo de importe manipulado, prohibición de acceso interempresa y bloqueo de aprobación sin propietario validado.

Post-verificación: 0 cotizaciones/revisiones persistentes. No se consultaron ni expusieron datos personales en los resultados.

**Pendiente:** QA contiene un perfil con rol propietario, pero actualmente no tiene una membresía verificada que identifique su empresa interna; no se ha fabricado ni asignado esa relación. Esto impide certificar la aprobación con identidad real. También faltan 2 conexiones SQL simultáneas para certificar CAS en condiciones de carrera.

## Stripe Test — código añadido, desactivado

- `lib/enterprise-stripe-test-checkout-server.ts`: prepara sesión Checkout `subscription`, pago anual con Price existente, cantidad igual a licencias y origen HTTPS. Precio, importe y periodicidad se recalculan con `validateEnterpriseStripeTestPrice` antes de crear una sesión.
- `POST /api/enterprise-modular/test-checkout`: requiere manager autenticado, correo verificado, protección CSRF, rate limit, UUIDs, revisión corriente, cotización `owner_approved` y no caducada y confirmación explícita separada `I_AUTHORIZE_TEST_CARD_ONLY`.
- `test-checkout-button.tsx`: CTA visible solo en QA habilitada y tras una cotización comercialmente aprobada. Usa token idempotente estable en reintentos. Nunca presume un pago por la redirección de éxito.
- Gating `enterpriseStripeTestCheckoutEnabled`: además de todos los interruptores de sandbox/cliente/persistencia, exige `GARCILOGA_ENTERPRISE_STRIPE_TEST_SESSIONS=1`, `GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICES_VERIFIED=1` y `STRIPE_TEST_SECRET_KEY` con prefijo `sk_test_`. **Todo apagado de forma predeterminada.**
- Al inicio Stripe TEST tenía 2 Prices activos, ninguno del catálogo modular. Después se creó **únicamente en TEST** un Price para paquete Complete: `price_1UYP5q2M1CexOW4y7WYeZwP3` y producto `prod_VZYCaqyhUrKtzb`, `96,000` centavos MXN/empleado/año, intervalo `year`, `livemode=false`, lookup canónico de Complete. Se verificó por lectura que existe una sola coincidencia y que monto, moneda e intervalo son correctos. Está marcado `qa_only` / `unapproved_proposal`; no es tarifa Live ni autoriza oferta pública.
- No se han creado sesiones Checkout ni suscripciones ni cargos (solo Producto/Price en Stripe TEST). Sin webhook de reconciliación todavía, sin contratos, sin suscripciones Live, sin asignación de entitlements, sin correos ni facturación real.

## QA antes de fusión o Live

1. Validar un propietario de QA y su organización interna con identidad independiente de producción.
2. Probar aprobación real multirol, expiración, reintentos y dos conexiones simultáneas, con registros limpiables y sin secretos.
3. Aprobar el catálogo propuesto y preparar Prices **únicamente en Stripe Test**; verificar Checkout y Webhook firmado con idempotencia y el estado real de suscripción.
4. Revisar contratos históricos/planes actuales para evitar cobro doble y asegurar conciliación de seats.
5. No habilitar Stripe Live, entitlements ni precios públicos hasta aprobación final del propietario y pruebas del sistema de pagos.
6. GitHub Actions puede continuar indisponible; ejecutar pruebas de unidad, TypeScript, build vía Vercel preview. E2E general no es bloqueo automático, pero seguridad de contratos/pagos sí requiere pruebas específicas.

**Estado:** la capa de datos QA ya existe, la simulación con membresía QA pasó 7/7; el checkout es código preparado sin sesión realizada y requiere configuración/precios TEST y aprobaciones.

## Índices y verificación ampliada

Supabase QA performance advisors señaló 5 FK sin índice en los expedientes nuevos. Se aplicó únicamente a QA la migración `qa_enterprise_modular_staging_indexes_20261105`, código en `docs/commercial/sql/ENTERPRISE_MODULAR_QA_INDEXES_ONLY_20261105.sql`. El segundo diagnóstico ya no muestra avisos de FK sin índice para las nuevas tablas. Los índices `unused_index` siguen informativos porque todavía no hay expedientes de negocio persistentes. La DDL de revisión también incluye estos índices para futuros entornos.

El nuevo Test Checkout incluye 5 pruebas estáticas de seguridad. Una compilación previa detectó la propiedad `payment_method_types` obsoleta en la versión del SDK Stripe; se retiró y la compilación posterior superó las 71 pruebas de Enterprise Modular y la comprobación inicial de tipos. Su despliegue de preview aún debe comprobarse antes de certificar READY.
