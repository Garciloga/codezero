# Garciloga Enterprise Modular · QA wiring verification · 5 nov 2026

> Estado: **únicamente QA / Stripe TEST**, PR #595 todavía en borrador. Esta guía **no** autoriza producción, precios comerciales Live, contratos ni licencias.

## Qué se configuró de verdad

### Supabase QA

Proyecto QA: `lfbviwinvgcydgcpfezp`. La estructura de cotizaciones, sus revisiones, intenciones de Stripe Test y comprobantes de eventos ya está instalada con RLS y permisos backend exclusivamente. **Producción no contiene estas tablas.**

Se aplicó la migración **solo QA** `qa_verified_enterprise_internal_owner_binding_20261105`, fuente:
`docs/commercial/sql/ENTERPRISE_QA_VERIFIED_OWNER_BINDING_ONLY_20261105.sql`.

La migración exigió exactamente **un perfil owner activo con email confirmado**, sin mapeos internos previos ni membresías owner activas. Creó organización interna de QA + mapping `garciloga_platform` + membresía owner en una sola transacción. Relectura verificada: 1 mapping interno válido, 0 contratos de esa organización, 0 cotizaciones, 0 intenciones y 0 comprobantes de TEST. No creó cuenta `auth.users`, permisos ajenos, Stripe Customer ni suscripción.

`docs/commercial/sql/ENTERPRISE_QA_OWNER_APPROVAL_ROLLBACK_20261105.sql` realizó **6/6 pruebas** con gerencia externa y propietario interno existentes de QA: creación, consentimiento, aprobación, replay idempotente, historial de 3 revisiones y bloqueo de aprobación desde rol manager. `ROLLBACK` confirmado sin dejar expedientes. Estas son pruebas SQL, **no sesiones web E2E**.

### Vercel Preview

Proyecto `codezero`, rama `integration/enterprise-modular-main-20261105`.

Se configuraron **variables exclusivas para esta rama Preview**, no Production:

- `NEXT_PUBLIC_SUPABASE_URL=https://lfbviwinvgcydgcpfezp.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: obtenida directamente del proyecto QA, almacenada como variable cifrada.
- `CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_WORKSPACE_SANDBOX=1`, `CODEZERO_SANDBOX_PROJECT_REF=lfbviwinvgcydgcpfezp`.
- `GARCILOGA_ENTERPRISE_MODULAR_PREVIEW=1`, `GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED=1`.
- **DESACTIVADAS**: `GARCILOGA_ENTERPRISE_QUOTE_WRITES`, `GARCILOGA_ENTERPRISE_QUOTE_CUSTOMER_ACTIONS`, `GARCILOGA_ENTERPRISE_QUOTE_OWNER_REVIEW`, `GARCILOGA_ENTERPRISE_QUOTE_OWNER_ACTIONS`, `GARCILOGA_ENTERPRISE_STRIPE_TEST_SESSIONS`, `GARCILOGA_ENTERPRISE_STRIPE_TEST_WEBHOOKS`, `GARCILOGA_ENTERPRISE_TEST_EVIDENCE_READ`.
- `GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICES_VERIFIED=1` solo como declaración del único Price TEST Complete confirmado; otras selecciones sin Price fallan en cerrado.
- `SUPABASE_SECRET_KEY` y `STRIPE_TEST_SECRET_KEY` siguen con **marcadores de bloqueo intencionales**, NO credenciales operativas. No se pudieron copiar claves sensibles desde otras ramas mediante los conectores. Reemplazarlas exclusivamente por claves de QA/Test en el panel seguro de Vercel.
- `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` contienen marcadores explícitos que deshabilitan Stripe Live en la rama.
- `STRIPE_TEST_WEBHOOK_SECRET` se almacenó como **variable sensible** de esta rama, sin publicarla en archivos ni mensajes.

La compilación de Preview `dpl_44UGGsJ4n4TGAorqDEKRdp1QFzCz` terminó **READY**, con **80/80 pruebas específicas** y Next.js/TypeScript correctos. Es un resultado de construcción, no verificación de login ni cobros.

### Stripe TEST

Cuenta TEST `acct_1UNXye2M1CexOW4y`. El Price Complete TEST anual se conserva como `price_1UYP5q2M1CexOW4y7WYeZwP3` con 96,000 centavos MXN por asiento/año y `livemode=false`.

Se creó el destino **TEST exclusivamente** `we_1UYPtN2M1CexOW4yrYZIlcK7` para estos cuatro eventos:
- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `invoice.paid`
- `invoice.payment_failed`

El destino **permanece `disabled`**. La URL apunta al alias estable de esta rama y lleva un token de automatización de alcance **proyecto Vercel** para atravesar la autenticación de despliegues protegidos; no es un permiso limitado a una sola ruta y debe revocarse después de las pruebas. **El token no está en este documento**. Ese token se conserva en el destino de Stripe TEST; otras protecciones de Vercel continúan activas. El destino NO se ha probado con un evento entregado auténticamente por Stripe.

No se crearon sesiones Checkout, PaymentIntents, clientes, suscripciones ni cargos nuevos. Los comprobantes locales continúan vacíos.

## Secuencia segura de puesta en marcha QA (requiere la persona con acceso a secretos)

1. **Sin pegar secretos al chat:** en Vercel → proyecto `codezero` → Settings → Environment Variables, seleccionar Preview con Git Branch `integration/enterprise-modular-main-20261105`. Sustituir únicamente `SUPABASE_SECRET_KEY` por la secret/service-role key del **proyecto QA** `lfbviwinvgcydgcpfezp`, nunca la de producción; sustituir `STRIPE_TEST_SECRET_KEY` por un `sk_test_` de la cuenta Stripe TEST. Mantener ambas como sensitive.
2. Rebuild de la rama Preview y confirmar que no hay errores de autenticación, que la URL Supabase sigue apuntando al proyecto QA y que `STRIPE_SECRET_KEY` Live sigue inhabilitada.
3. Habilitar de manera escalonada **solo en esta rama QA**: `GARCILOGA_ENTERPRISE_QUOTE_WRITES=1`, `GARCILOGA_ENTERPRISE_QUOTE_CUSTOMER_ACTIONS=1`, `GARCILOGA_ENTERPRISE_QUOTE_OWNER_REVIEW=1`, `GARCILOGA_ENTERPRISE_QUOTE_OWNER_ACTIONS=1`. Iniciar sesión como manager externo y como owner QA (cuenta realmente existente), crear/enviar/aprobar una cotización de TEST, verificar estado/versiones y aislamiento.
4. Después de validar esos permisos, habilitar `GARCILOGA_ENTERPRISE_STRIPE_TEST_SESSIONS=1` y `GARCILOGA_ENTERPRISE_STRIPE_TEST_WEBHOOKS=1`. Desplegar Preview de nuevo. Confirmar que la variable de firma de Test no se mezcla con la de Live. Recién entonces cambiar el destino `we_1UYPtN2M1CexOW4yrYZIlcK7` a **enabled** en Stripe Test.
5. Probar el paquete Complete con tarjeta de prueba en el navegador: crear una única sesión, registrar consentimiento, completar Checkout TEST y recibir evento firmado. Validar factura real Test y ledger idempotente. Si hay 503, inspeccionar logs y mantener el endpoint desactivado hasta corregir. El retorno de Checkout **nunca** equivale a pago confirmado.
6. Habilitar `GARCILOGA_ENTERPRISE_TEST_EVIDENCE_READ=1` solo para que el owner verificado consulte evidencia TEST. Revisar la conciliación de renovación, fallos y cancelaciones antes de cualquier propuesta de activar módulos.
7. No cambiar a Live: los precios requieren aprobación comercial final y el contrato y entitlements todavía necesitan desarrollo/validación. E2E generales pendientes no son un bloqueo automático para continuar desarrollo, pero un Checkout real exige estas comprobaciones especializadas.

## Riesgos y reglas

- Vercel Authentication protege Preview; se usa el acceso recomendado por Vercel para entrega de webhooks de terceros, sin desactivar la protección general del proyecto. No publicar el token de bypass ni compartir URL con parámetro.
- Las claves sensibles de Vercel **no son recuperables automáticamente mediante los conectores** en esta sesión. La alternativa segura es configurarlas en el propio panel, sin copiarlas a chat, código o documentación.
- No fusionar #595 ni crear precios/productos Live, facturar o activar permisos mientras falten sesiones de prueba autenticadas, Stripe TEST webhooks reales y conciliación de contratos/IVA/renovaciones.
