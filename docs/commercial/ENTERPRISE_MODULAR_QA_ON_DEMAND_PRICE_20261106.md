# Enterprise Modular · Precio anual dinámico solo para QA (2026-11-06)

**Estado: PR de desarrollo, OFF por defecto; no habilita pagos Live ni licencias.**

## Objetivo
El cotizador usa una clave canónica por base, bundle y módulos (119 configuraciones alcanzables).
Stripe Sandbox tenía siete precios precargados. Para no crear 112 precios inactivos, el
servidor puede crear el precio TEST faltante exclusivamente al llegar a una cotización
aprobada por el propietario, vigente, cotejada por empresa y revisión, con sesión de
manager verificada y aprobación explícita de tarjeta de prueba.

## Controles
- `workspaceSandboxEnabled` exige base Supabase de QA y Vercel no producción.
- Conservar todos los gates de cotización, seguridad y Stripe Test ya existentes.
- `GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICE_ON_DEMAND=1` es una bandera adicional, por defecto OFF.
- `GARCILOGA_ENTERPRISE_STRIPE_TEST_PRODUCT_ID` debe apuntar a un producto Stripe Test
  que tenga metadata de Garciloga/QA, `scope=qa_only`, propuesta no aprobada y versión coincidente.
- La clave debe ser `sk_test_`; jamás hay fallback a `STRIPE_SECRET_KEY` o producción.
- Si el Price existente tiene importe, moneda, intervalo o modo incorrecto, falla sin modificarlo.
- El único WRITE introducido es `stripe.prices.create`; usa clave canónica e idempotencia.
- No activa cargos, licencias, cuotas, descuentos, webhooks ni registro fiscal.
- No se activa automáticamente la bandera en Vercel ni se crea producto de producción.

## Para validar
1. Ejecutar `npm run test:enterprise-modular:offline` y comprobar TypeScript.
2. Compilar preview de este PR. Mantener `GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICE_ON_DEMAND=0`.
3. Seleccionar QA Supabase exclusivamente, clave Stripe Test y producto sandbox verificado.
4. Habilitar flujo de cotización QA, sin dar derechos públicos, y aprobar una cotización
   ficticia mediante una sesión real del propietario; usar manager distinto como comprador.
5. Crear una cotización Enterprise Base + Prisma; verificar Price TEST de 660 MXN anuales
   por usuario, primer Checkout de cinco asientos = 3300 MXN antes de IVA.
6. Repetir la solicitud; comprobar que reutiliza el mismo Price, sin duplicados.
7. Alterar importe o usar producto sin metadata QA: debe rechazar. Probar pago fallido.
8. Habilitar webhooks firmados solo tras revisar preview y firmas; conservar registro
   separado de evidencia y aprobación explícita para activar licencias QA.

**No se debe fusionar ni desplegar sin ejecutar typecheck/prebuild y revisar la
seguridad de la rama. E2E generales siguen siendo advisory.**

## Revisión de duplicados
- Antes de crear un precio, se exige una consulta exacta con **cero precios activos coincidentes**. Uno o más precios bloquean cualquier creación. Se añade prueba específica.
- Ante una carrera entre solicitudes, Stripe puede rechazar la creación; se relee el único precio resultante y se revalida sin relajar los controles.
