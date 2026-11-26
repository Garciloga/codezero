# Garciloga 360° — transición comercial de precios · 26 noviembre 2026

## Decisión comercial

El propietario aceptó la propuesta de cinco niveles y eligió la segunda versión: los importes 59/99/149/199 MXN son mensualidades sin compromiso; el pago anual aplica 20% de descuento. Esta decisión v2.1 sustituye la interpretación previa de esos importes como equivalentes anuales. Se mantiene el retiro de la promoción anterior. Este documento sustituye las propuestas empresariales anteriores como dirección comercial, **no** como catálogo ejecutable, contrato, Price ID ni autorización de cobro. No se anuncia ninguna funcionalidad no certificada. El precio de formación individual y los contratos actuales se mantienen separados hasta reconciliarlos; no se convierten automáticamente en seats empresariales.

## Nuevo catálogo empresarial (MXN antes de impuestos)

| Nivel | Equivalente mensual por seat con anualidad | Pago mensual por seat (sin descuento anual del 20%) | Alcance objetivo |
|---|---:|---:|---|
| Free | 0 | 0 | Hasta 5 empleados, organización, funciones esenciales limitadas |
| Essential | 47.20 | 59 | Organización, empleados, asistencia, ausencias, documentos y Pocket |
| Professional | 79.20 | 99 | Essential + políticas avanzadas, Presence Shield, firmas, evaluaciones y analítica |
| 360° | 119.20 | 149 | Professional + Prisma, competencias, formación por puesto e inteligencia organizacional |
| Enterprise | Desde 159.20 | Desde 199 | 360° + alcance empresarial personalizado, soporte prioritario y capacidades acordadas |

Mínimo de cinco seats para planes de pago. Descuento anual = 20% del precio mensual sin compromiso; anualidad = 12 veces el equivalente mensual anual. Importes exactos sin redondear a pesos enteros, en centavos. Enterprise requiere cotización según alcance. Antes de activar: comprobar IVA, costos, margen, límites, disponibilidad real y equivalencia contractual. Mantener acceso completo de propietario de Garciloga por mecanismo autorizado, sin bypass de aislamiento tenant.

## Módulos independientes

- Time Tracking, Time Off, Presence Shield, evaluaciones y Academia: seat.
- Documentos y firmas: seat y consumo de servicios externos, si aplica.
- Inventory 360 Oficina: organización; Inventory 360 Negocios: sucursal.
- Screening Background: expediente y servicios utilizados; sujeto a consentimiento y normativa.
- Prisma: licencias especializadas; Nara AI avanzada: organización y consumo.
- Harkat, Finance, Talent y demás módulos: inventariar y decidir métricas sin doble cobro. Nómina excluida.
- No fijar tarifas adicionales, escalones de volumen ni monedas internacionales sin costeo; mantener Talent y formación individual diferenciados mientras se decide su transición.

## Fase 0: retirar promoción anterior antes del recambio

Durante la transición, usar “Conoce nuestros planes · Solicita una propuesta comercial”; no mostrar ni promocionar importes empresariales obsoletos (40/80, bases 20/30/40, bundles 48/58/68/80, seat académico vendido como plan empresarial). No presentar los nuevos importes como comprables hasta que la disponibilidad sea verificable. Conservar precios y condiciones contractuales en facturación autenticada para clientes existentes; no alterar renovaciones, Stripe Live ni suscripciones. No bloquear soporte, portal, acceso pagado ni webhooks. Revisar y pausar nuevas campañas/borradores de autopilot con precios obsoletos; no cancelar contenido no relacionado. La publicación y los cambios externos siguen el control de release del propietario.

### Superficies verificadas en main

- `app/(public)/planes/page.tsx`: anuncia $40 Enterprise Base; separar personas y empresa, reemplazar promoción empresarial.
- `app/(public)/pricing/page.tsx` y `app/components/pricing-plans.tsx`: distinguen Free/Starter/Pro de academia; no convertir importes académicos en precios por seat empresarial.
- `app/teams/seats/page.tsx`: checkout antiguo Starter/Pro/Enterprise Base; separar contratos existentes de nuevas compras.
- `lib/enterprise-modular-pricing-proposal.ts`: propuesta 20/30/40, tope 80; marcar superada en experiencia comercial, conservar historial/test de legado.
- `lib/commercial-catalog.ts`: catálogo y derechos separados de las propuestas. No cambiar acceso por modificar etiquetas.
- `lib/product-roadmap.ts`: referencia teamSeatMxn 249; retirar de captación empresarial, mantener histórico donde sea necesario.
- `app/planes-empresa/page.tsx`: catálogo de prueba desde Supabase; sincronizar solo en QA tras verificar entitlements.

Revisar además `app/(public)/companies/page.tsx`, `app/teams/[organizationId]/cotizador-modular/page.tsx`, `app/teams/[organizationId]/mi-plan/`, `app/admin/direccion/cotizaciones/`, `lib/billing-currency.ts`, `lib/plan-capability-matrix.ts`, `lib/commercial-billing-server.ts`, `app/api/stripe/`, los catálogos públicos localizados, metadatos, FAQs, Nara, guías, dossiers, Harkat, email, redes y contenido programado. Identificar cada referencia de precio por contexto (académico, empresarial, Talent, servicio independiente, contrato, histórico).

## Fase 1: construir y certificar

1. Inventario de módulos, entitlements por rol, disponibilidad, costos y cobertura; plan Free limitado con aislamiento tenant.
2. Fuente única versionada de catálogo nuevo con moneda, unidad, intervalo, cantidad, vigencia, estado y precio en centavos; separar oferta comercial de autorización de acceso.
3. Matriz acumulativa de planes y add-ons; impedir doble cobro. Mostrar navegación por derechos efectivos.
4. Web bilingüe/multilingüe, cotizador comercial y checkout con totales, IVA, mínimo de seats, mensual/anual y cotización Enterprise; no publicar funciones no certificadas.
5. Migraciones idempotentes en QA, Stripe Test, nuevos Price IDs/versiones, cotización validada server-side, webhooks idempotentes, pruebas de downgrade/upgrade, reembolso, renovación y fallos. No reescribir precios o contratos activos.
6. Guías de Nara y preguntas con pasos reales, tests exigidos por AGENTS.md; asegurar que Nara no responda con tarifas antiguas para nuevos clientes.
7. Actualizar material comercial y campañas; no enviar comunicaciones ni publicar cambios externos sin autorización aplicable.
8. Ejecutar TypeScript, build, pruebas de permisos, multi-tenant, precios, moneda, seats, impuestos, seguridad y checkout; reportar PASS/FAIL/NOT RUN con evidencia.
9. Release separado: aprobación explícita de publicación/despliegue, verificación de web pública, cotizador, checkout y reconciliación posterior.

## Criterios de aceptación

- Ninguna superficie de captación empresarial ofrece los precios anteriores ni enlaza a una nueva compra del catálogo obsoleto durante la transición; clientes existentes conservan sus derechos y facturas.
- Los cuatro importes de pago y el límite Free concuerdan en página, simulador, propuesta y checkout para la misma moneda, unidad e intervalo.
- El checkout nuevo permanece cerrado si catálogo/Stripe/entitlements no coinciden; no se activa por mostrar una tarjeta.
- Sin nuevas funciones no verificadas como beneficios activos; sin cambios en producción o Stripe Live por este documento.
- Documentar todas las pruebas y pendientes, incluidos costos, límites, descuentos por volumen y precios internacionales.
