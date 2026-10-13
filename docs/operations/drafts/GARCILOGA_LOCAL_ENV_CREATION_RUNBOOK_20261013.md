# Garciloga QA Windows · Configuración local sin revelar claves · 13/oct/2026

## Evidencia que originó el paso

En la Lenovo, después de comprobar 15/15 puertas del esquema local y 5/5 columnas protegidas, `node scripts/garciloga-local-qa-preflight.mjs` devolvió `safe_to_prepare_auth_locally=false`, `error_codes=["MISSING_OR_UNREADABLE_LOCAL_CONFIG"]`. Esto significa que el chequeo no logró abrir o interpretar `.env.local`; **no demuestra un error de PostgreSQL ni de registro de usuarios**.

## Solución validada en código DRAFT

Archivo `scripts/garciloga-local-env-prepare.mjs`:

- Con flag explícito `--create-local-env`, consulta con `supabase status --output json` al **stack local**. Nunca escribe ese JSON, las claves ni su contenido en pantalla, archivos de diagnóstico, GitHub o Notion.
- Antes de tocar el archivo exige rama exacta, checkout Git limpio, 14 bindings seguros del stack local (o cantidad actual conforme auditoría), migraciones automáticas deshabilitadas y `API_URL` de CLI circunscrita a loopback puerto 54321.
- Rechaza claves antiguas `eyJ...` o ausencia de claves modernas `sb_publishable_...`, `sb_secret_...`; no usa claves de Supabase alojado. Acepta JSON de CLI plano o bajo `env`.
- Verifica guard existente antes de escribir, incluyendo `auth.site_url` local y lista de redirecciones. Si hay variables de shell que pudieran sobrescribir `.env.local`, devuelve código de bloqueo.
- Crea una vez `.env.local` (ya excluido por `.gitignore`), con seis variables y **sin Stripe ni otros proveedores**. Se niega a sobrescribir un archivo existente y elimina cualquier escritura incompleta si surge un error. Reporta únicamente un código de resultado sin claves.
- Resultado esperado: `LOCAL_ENV_CREATED`, luego `safe_to_prepare_auth_locally=true` al ejecutar el preflight.

## Instrucciones de ejecución en Lenovo

Desde PowerShell común, con Supabase CLI local y Docker Desktop iniciados:

```powershell
Set-Location (Join-Path ([Environment]::GetFolderPath('Desktop')) 'garciloga-qa-local')
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Detener: Git no actualizado' }
node --test tests/garciloga-local-env-prepare.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Detener: pruebas no aprobadas' }
node scripts/garciloga-local-env-prepare.mjs --create-local-env
if ($LASTEXITCODE -ne 0) { throw 'Detener: entorno no creado' }
node scripts/garciloga-local-qa-preflight.mjs
```

Esperar `LOCAL_ENV_CREATED`, después `safe_to_prepare_auth_locally=true`. **No mostrar `supabase status` completo ni `.env.local`, ni usar `cat`/`Get-Content`/capturas del archivo.** Compartir solamente los códigos de salida sanitizados.

Si `LOCAL_ENV_ALREADY_EXISTS`, no borrar ni sobrescribir; revisar con diagnóstico que no imprima claves. Si `LOCAL_CLI_MODERN_KEYS_UNAVAILABLE`, revisar Supabase CLI/stack, no copiar claves cloud ni inventar datos. Si `SHELL_ENV_OVERRIDE`, no ejecutar la app hasta resolver el origen.

## Puerta siguiente

Después del guard aprobado, preparar Next.js en `127.0.0.1:3000` y recorridos ACC-01 a ACC-05 con dos usuarios totalmente ficticios (correos `example.invalid`, confirmaciones interceptadas por Inbucket), verificando sesión, contraseña y RLS con evidencia; no aprobar E2E hasta pruebas completas. Vector sigue sin certificado de estabilidad y no hay cambios productivos. Estado global permanece **0/8 piloto E2E, 0/17 comercial E2E**.
