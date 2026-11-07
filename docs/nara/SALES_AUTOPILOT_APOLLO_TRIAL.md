# Nara Sales Autopilot - Apollo piloto sin costo adicional

## Estado real

Esta rama es continuación **apilada sobre el PR #634**, que aún no está integrado en `main`. Implementa solo la **conciliación determinista de prospectos en memoria**: no consulta Apollo, no carga datos reales de Harkat, no activa campañas, no persiste ni modifica bases de datos. Todas las decisiones permanecen en revisión; `new_prospect_review` nunca autoriza un envío.

## Preparación del piloto de Apollo

1. Conectar Apollo en ChatGPT por medio de Plugins con autorización del propietario. No proporciona credenciales a Next.js, Vercel ni Supabase.
2. Confirmar términos de la prueba, créditos, ausencia de tarjeta/cargos no deseados y fecha de terminación antes de inscribir contactos.
3. Conectar un buzón individual de ventas del dominio corporativo, separado del correo transaccional de autenticación. Verificar SPF, DKIM, DMARC, límites y enlace de baja.
4. Definir ICP México: empresas de 20–200 personas; responsables de RR. HH., Operaciones y Dirección; priorizar control de asistencia, horarios y ausencias. Los filtros se deben validar en la UI de Apollo.
5. Empezar con un piloto pequeño (10–20 destinatarios evaluados y sin supresión), horario laboral de México, topes conservadores de correo (p. ej., 5–10 nuevos contactos al día), sin compras de créditos. No automatizar envíos hasta contar con políticas y fuente de datos verificables.
6. Medir entregas, rebotes, respuestas positivas y reuniones, sin atribuir ventas no confirmadas.

## Cómo se conciliará con Harkat

La función `reconcileApolloToHarkat` acepta instantáneas de prospectos, cuentas Harkat, vínculos Apollo y supresiones **ya restringidas al workspace del propietario**. Devuelve disposiciones de solo lectura: `suppressed`, `existing_customer`, `existing_account`, `linked_existing`, `ambiguous_contact`, `company_review`, `new_prospect_review`, etc. No fusiona cuentas por similitud de nombres; tampoco considera verificado un correo solo por tener sintaxis válida.

Antes de activar escritura/lectura persistente: integrar con `crm_accounts`/`crm_contacts` mediante una capa owner-only; almacenar mapeos externos con índices únicos y control transaccional, políticas RLS, lista de supresión durable, auditoría, conservación de datos y deduplicación entre campañas. La aprobación de un objetivo comercial no significa autorización de cada prospecto para recibir mensajes.

## Comprobaciones realizadas

- `node --experimental-strip-types --test tests/nara-sales-harkat-reconciliation.test.mjs`: **11/11 PASS** (entorno local aislado con Node 22).
- `tsc --noEmit --strict --allowImportingTsExtensions --moduleResolution bundler --module esnext --target es2022 lib/nara/sales/harkat-reconciliation.ts`: **PASS**.
- No se ha ejecutado el build completo de Next.js ni verificado producción, Apollo, Harkat real, Supabase o E2E autenticadas.

## Próximos bloques

Adaptador real Apollo bajo cuota y consentimiento; conector de inventario Harkat owner-only; índices idempotentes/supresiones, interfaz de bandeja y respuestas, envío escalonado cuando estén verificados dominio, permisos y límites. El cron editorial actual de Nara no se toca.
