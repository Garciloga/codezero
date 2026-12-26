# P0 · Protección de la vista de entitlements — corrección verificada
**Fecha:** 2026-11-05 · **Proyecto Supabase:** `codezero` (producción) · **Acción:** migración DDL sin modificación de filas.

## Hallazgo
El asesor de seguridad de Supabase reportó `security_definer_view` para `public.account_entitlements`.
- La vista no tenía `security_invoker=true`, de forma que podía leer tablas subyacentes con privilegios del creador.
- `authenticated` poseía privilegio SELECT sobre la vista.
- Prueba de mínima exposición, sin consultar nombres ni correos: transacción `READ ONLY`, `SET LOCAL ROLE authenticated`, sin identidad de usuario: `count(*)` retornó **11**.
- En la base QA, donde la vista ya era `security_invoker=true`, el mismo conteo retornó **0**.

## Hotfix aplicada
Se aplicó mediante Supabase `apply_migration`:
- Migración: `20261105090559_security_invoker_account_entitlements_20261105`
- SQL: `ALTER VIEW public.account_entitlements SET (security_invoker = true);`
- Archivo fuente en repo: `supabase/migrations/20261105090559_security_invoker_account_entitlements_20261105.sql`

## Validación inmediata en producción
- `pg_class.reloptions`: contiene `security_invoker=true`.
- `authenticated` sin identidad: **0 filas**.
- `authenticated` con identidad validada en transacción de prueba: **1 fila** (solo conteo; no se extrajeron datos personales).
- Contexto de servicio: **11 filas**, conservando continuidad administrativa.
- Supabase Security Advisor ya no incluye `security_definer_view` (0 hallazgos de ese tipo).

## Límites
La prueba de visibilidad con identidad simulada en transacción SQL verifica un contrato de RLS, pero no sustituye la inspección completa del tráfico API ni E2E de roles reales. Los avisos de `authenticated_security_definer_function_executable` y otros lints deben revisarse separadamente por impacto y alcance.

## Rollback
El rollback técnico inmediato sería `ALTER VIEW ... RESET (security_invoker)`, **pero no debe ejecutarse** como solución a una regresión: reabriría la exposición confirmada. Si alguna ruta deja de funcionar, corregir los permisos y políticas específicas sin devolver la vista al modo definer por defecto.

## Integración
Esta migración ya está aplicada en producción y registrada en el historial. Los cambios de frontend y módulos del PR #586 no han sido fusionados ni desplegados. La Preview de la versión de aplicación (SHA anterior a esta documentación/migración) terminó `READY`; el conjunto de 14 regresiones de privacidad pasó en el `prebuild`.
