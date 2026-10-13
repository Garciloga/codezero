# Garciloga · QA local Windows · Perfil en blanco tras autenticación

**Evidencia recibida:** captura de `http://127.0.0.1:3000/profile` de cuenta ficticia `qa.garciloga.01@example.invalid`, después de registro HTTP 200 y acceso al dashboard local. Pantalla «Mi cuenta» carga; muestra correo de cuenta desde Supabase Auth, pero `Nombre: Sin configurar`, `Rol:` vacío, `Plan:` vacío, `Estado de cuenta:` vacío y «Estado de facturación: pendiente».

## Hallazgo en GitHub

- `app/profile/page.tsx` hace `profiles.select('email,full_name,role,plan_name,status,billing_status,stripe_customer_id,stripe_cancel_at_period_end,created_at,avatar_version')`, sin comprobar `error`. Cuando PostgREST no puede consultar una columna, toda la selección falla, `profile` queda `null`, y la UI muestra valores vacíos y facturación pendiente aunque no corresponda.
- `app/dashboard/page.tsx` solicita `learning_position_key`, `billing_status`, `stripe_cancel_at_period_end` en profiles.
- `lib/organization-server.ts` solicita `avatar_version`; cuando falla, `account.profile` queda `null` y se muestra saludo genérico «estudiante».
- En `supabase/local_qa_drafts/010_account_foundation.sql`, usado para reconstruir la base aislada, `public.profiles` sí tiene `id`, `email`, `full_name`, `role`, `status`, `plan_name`, `stripe_customer_id`, `stripe_subscription_id`, `created_at`, `updated_at`, pero **no define** `billing_status`, `stripe_cancel_at_period_end`, `avatar_version` ni `learning_position_key`. Esta discrepancia de contrato explica plausiblemente las selecciones fallidas y el saludo genérico. La tabla puede estar presente y contener el nombre guardado.
- El botón de contrato de «seats» y el estado de facturación aparecen engañosos cuando `profile=null`; la interfaz necesita fallar en modo seguro si hay error.
- **Hipótesis aún no comprobada en vivo:** las cuatro columnas faltan en Supabase local. Antes de cualquier reparación ejecutar auditoría solo lectura y confirmar existencia de cuenta, perfil, uso, nombre y columnas reales. No repetir registro ni cambiar permisos, roles o tablas sin resultado.

## Auditoría de SOLO LECTURA en Supabase Studio CLI LOCAL

Ejecutar exclusivamente en `http://127.0.0.1:54323`, SQL Editor con rol postgres; no copiar a Supabase en la nube.

```sql
WITH matching_user AS (
  SELECT id, email_confirmed_at FROM auth.users
  WHERE lower(email) = lower('qa.garciloga.01@example.invalid')
  LIMIT 1
),
profile_match AS (
  SELECT p.id, p.full_name, p.plan_name, p.status
  FROM public.profiles p JOIN matching_user u ON p.id = u.id
),
required_columns AS (
  SELECT unnest(ARRAY[
    'billing_status',
    'stripe_cancel_at_period_end',
    'avatar_version',
    'learning_position_key'
  ]) AS col
)
SELECT
  EXISTS (SELECT 1 FROM matching_user) AS auth_user_exists,
  EXISTS (SELECT 1 FROM profile_match) AS profile_exists,
  EXISTS (
    SELECT 1 FROM public.usage_monthly m
    JOIN matching_user u ON u.id = m.user_id
  ) AS monthly_usage_exists,
  (SELECT nullif(btrim(full_name), '') IS NOT NULL FROM profile_match LIMIT 1) AS name_saved,
  (SELECT plan_name = 'free' FROM profile_match LIMIT 1) AS free_plan,
  (SELECT status = 'active' FROM profile_match LIMIT 1) AS active_status,
  (SELECT email_confirmed_at IS NOT NULL FROM matching_user LIMIT 1) AS email_confirmed,
  ARRAY(
    SELECT col FROM required_columns
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_attribute
      WHERE attrelid = 'public.profiles'::regclass
        AND attname = col
        AND attnum > 0
        AND NOT attisdropped
    )
    ORDER BY col
  ) AS missing_profile_columns;
```

**Interpretación:** si `auth_user_exists/profile_exists/monthly_usage_exists/name_saved/free_plan/active_status` son true pero `missing_profile_columns` contiene campos, el problema es la paridad de esquema de la QA local y consultas de frontend, **no ausencia del usuario**. `email_confirmed` puede ser false sin afectar la investigación. Si perfil existe pero el nombre no, investigar escritura de metadata/trigger sin asumir arreglo automático. Si falta perfil, revisar el trigger y su ejecución; no crear duplicados.

## Siguiente corrección (preparar tras auditoría)

Reconcilia **solo el esquema sandbox QA local** con campos/tipos exactos requeridos por frontend (el avatar en la migración fuente `20261008053713_account_palette_and_profile_photos.sql` es `uuid`, NO `integer`), guardas estrictas para Docker local, transacción sin eliminar ni sobrescribir datos, sin aplicar migraciones de producción ni cambiar RLS / grants administrativos. Además hacer que la UI reconozca un error de carga de perfil, en lugar de presentar información vacía o facturación falsa. Validar con tests y captura nueva.

**No declarar E2E:** el dashboard exige sesión y ya se vio, pero registro+confirmación+perfil+logout+login todavía no está certificado. `production_approved=false`.
