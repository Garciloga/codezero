# Garciloga Talent On Demand · Activación comercial segura

**Producción:** `garciloga.com`. **QA:** `talent-qa.garciloga.com`. Nunca sincronizar secretos Test al entorno Live.

## Funciones
- HeadHunting sin anticipo, gestionado por propietario, expediente separado y cuota de éxito sólo ante contratación validada.
- Talent por uso: requiere cotización fija aceptada y **pago Stripe firmado**. La herramienta se desbloquea atómicamente tras webhook. No puede operar si no hay canal de pago activo.
- Candidatos propios del cliente, consentimiento verificable, revocación, evaluaciones humanas y evidencias. Ninguna bolsa de empleo.

## Banderas
- `TALENT_ON_DEMAND_ENABLED=1`: habilita portal y solicitudes gratuitas de evaluación/contratación.
- Para **Live** además se requieren TODOS: `TALENT_OD_STRIPE_LIVE_ENABLED=1`, `TALENT_OD_LIVE_LEGAL_APPROVED=1`, `TALENT_OD_LIVE_FINANCE_APPROVED=1`, `TALENT_OD_LIVE_TAX_APPROVED=1`, `STRIPE_SECRET_KEY` con prefijo `sk_live_` o `rk_live_`, y `TALENT_OD_STRIPE_LIVE_WEBHOOK_SECRET` (`whsec_`).
- QA mantiene `TALENT_OD_STRIPE_TEST_ENABLED=1`, clave `sk_test_`, webhook y ruta independientes. Ningún reuso de secreto Test en producción.

## Stripe
- Live Checkout sólo por cotización aceptada y propiedad del expediente o colocación verificada; importe server-side de la cotización. Stripe Tax debe estar `active` y existir registro fiscal vigente MX.
- Endpoint Live: `POST https://garciloga.com/api/talent/on-demand/payments/live/webhook`. Suscribir sólo `checkout.session.completed`. Ignora otros servicios sin devolver errores que disparen reintentos de Stripe.
- Checkout Live: `POST /api/talent/on-demand/payments/live/checkout`. Checkout Test conserva ruta propia. Solicitud CSRF/origin, sesión, cuenta, permisos, idempotencia, importe, dirección e identificación fiscal.
- Tabla `talent_od_payments` con `stripe_mode` segregado. RPC `talent_od_commit_live_payment_v1` valida sesión Live, firma comprobada por webhook, quote hash, importe, impuestos, estado y replay; sólo `service_role`.
- No se emiten CFDI automáticamente; Harkat requiere conciliación documental y facturación SAT por el proceso existente.

## Criterios para activar Live
1. Migración `20261104124000_talent_od_live_mode_separation.sql` aplicada y verificada en producción; ningún pago previo afectado.
2. Checkout y webhook desplegados con build y typecheck PASS en SHA exacto, SSL y dominio oficial verificados.
3. Stripe Tax Live activo y registro MX activo.
4. Secreto webhook Live de Stripe almacenado directamente en Vercel Production como sensible y clave Live existente validada. Nunca pegarlas en el chat.
5. Aprobaciones comerciales, legales y fiscales reales. Si cualquiera falta, mantener cobros Live apagados; abrir solamente HeadHunting gratuito y bloquear Talent por uso.

## E2E
Pruebas E2E autenticadas no son un bloqueo automático por decisión del propietario. Fallos de compilación, seguridad, migración, autorización, dinero/IVA, o credenciales sí impiden activar cobros reales.
