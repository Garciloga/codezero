# Garciloga QA Windows · conversión de cuentas / etapa 1

**Alcance:** SQL nueva base **solo Supabase LOCAL**, no equivalencia total al esquema de producción. PR #68 draft. No mover este SQL a `supabase/migrations`; no hacer merge ni deploy.

## Qué está preparado

- `supabase/local_qa_drafts/010_account_foundation.sql`: tablas `profiles`, `plans`, `usage_monthly`, `progress`, vista `account_entitlements`, trigger `on_auth_user_created`, RLS, un único plan Free ficticio sin precio y permisos por columna.
- `scripts/garciloga-local-account-convert.mjs`: **no opera si no se solicita explícitamente**, limita Docker al contenedor `supabase_db_codezero-workspace-sandbox`, comprueba todos los bindings locales, rama exacta, checkout limpio, migraciones automáticas apagadas, ausencia de variables remotas y ausencia de usuarios/tablas locales; aplica una sola transacción PostgreSQL y un *postflight* de seguridad antes de COMMIT.
- `tests/garciloga-local-account-convert.test.mjs`: contratos sintéticos; `scripts/qa-account-postgres-ci.sh`: prueba funcional SQL aislada en PostgreSQL 17 de GitHub Actions, sin puertos ni red, con usuario ficticio y limpieza del contenedor. Esta prueba no equivale a una ejecución en Lenovo.

## Ejecución local — SOLO tras obtener CI verde en HEAD

En PowerShell **normal**, en el proyecto del Escritorio y Docker Desktop abierto:

```powershell
Set-Location (Join-Path ([Environment]::GetFolderPath('Desktop')) 'garciloga-qa-local')
git pull --ff-only
node --test tests/garciloga-local-account-convert.test.mjs
node scripts/garciloga-local-account-convert.mjs --check-local-only
```

La tercera orden es de **solo lectura**; debe emitir `LOCAL_ACCOUNT_PREFLIGHT_PASSED`. Si devuelve `CLOUD_ENV_PRESENT`, `LOCAL_AUTH_USERS_NOT_EMPTY`, `LOCAL_ACCOUNT_BASELINE_NOT_EMPTY`, `UNSAFE_LOCAL_PORTS` u otro bloqueo, **NO insistir ni ejecutar ninguna SQL**. Guardar la salida sin datos personales.

Solo después de revisar el resultado y aprobar la ejecución en el **Docker local**:

```powershell
node scripts/garciloga-local-account-convert.mjs --apply-local-account
```

Este paso **sí modifica tu PostgreSQL local**, creando tablas y trigger. No toca otras bases por URL ni contiene contraseñas. Solo devuelve `LOCAL_ACCOUNT_BASELINE_APPLIED` cuando terminó la transacción sin errores. No borrar volúmenes ni ejecutar `supabase db reset` como reparación.

## Verificación tras la aplicación (solo LOCAL)

Generar la auditoría SQL de 15 puertas:

```powershell
node scripts/garciloga-local-db-summary.mjs | Set-Clipboard
```

Pegar en SQL Editor del Studio local `http://127.0.0.1:54323/project/default`; comprobar que ACC-01 (3 tablas + trigger) cambió a `PRESENT_NEEDS_E2E`. **No confundir `PRESENT_NEEDS_E2E` con aprobación funcional.**

Luego generar SQL de columnas sensibles:

```powershell
node scripts/garciloga-local-effective-privileges.mjs | Set-Clipboard
```

Pegar otra vez **solo** en Studio local. Las cinco columnas sensibles deben mostrar `NO_DIRECT_UPDATE_GRANT_NEEDS_E2E`. Si aparece `SENSITIVE_COLUMN_UPDATE_EXPOSED`, detener nuevas pruebas de registro y revisar permisos antes de continuar.

## Qué NO termina con esta etapa

- Las otras **11** comprobaciones de academia (5), organización (3), rate limit (1) y soporte (2) requieren más baseline y validaciones de compatibilidad. Un `PRESENT_NEEDS_E2E` no certifica contenido, RLS ni flujos.
- Requiere pruebas funcionales reales de registro/confirmación/login/restablecimiento con usuarios sintéticos y el correo local; el script solo comprueba estructura.
- No supone la versión productiva completa, ni activa Stripe, Vercel o clientes.
- Se mantiene `e2e_certified=false`, `production_approved=false`, piloto 0/8 y comercial 0/17 E2E, salvo pruebas futuras documentadas.

**Resguardo:** pruebas de GitHub usan una base PostgreSQL 17 descartable. No respaldan datos locales previos; por eso el aplicador rechaza cualquier usuario o tabla previa, y la transacción revierte si falla el postflight.
