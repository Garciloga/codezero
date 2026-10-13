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

## Resultado REAL confirmado en Lenovo — 13/oct/2026

**La persona propietaria ya ejecutó y validó esta fase; no repetir el generador.** Captura PowerShell:

- `git pull --ff-only`: fast-forward correcto a `fc21816`.
- `node --test tests/garciloga-local-env-prepare.test.mjs`: **6 PASS, 0 FAIL**.
- `node scripts/garciloga-local-env-prepare.mjs --create-local-env`: `code=LOCAL_ENV_CREATED`, `secret_values_displayed=false`.
- `node scripts/garciloga-local-qa-preflight.mjs`: `safe_to_prepare_auth_locally=true`, `error_codes=[]`, `learning_and_tenant_e2e_ready=false`, `e2e_certified=false`, `production_approved=false`.

**Dictamen:** preparación de configuración local Auth **APROBADA**. No significa que los recorridos de registro, confirmación, login, recuperación o aislamiento hayan sido probados. El indicador `learning_and_tenant_e2e_ready=false` sigue conservador; aunque el catálogo confirmó 15/15 estructuras, aún no hay paridad funcional o pruebas E2E.

## Próxima fase: levantar aplicación solo en loopback y ejecutar smoke

No volver a ejecutar `--create-local-env` ni mostrar `.env.local`. Con Docker Desktop y Supabase local aún activos, abrir **PowerShell normal**:

```powershell
Set-Location (Join-Path ([Environment]::GetFolderPath('Desktop')) 'garciloga-qa-local')
node scripts/garciloga-local-qa-preflight.mjs
if ($LASTEXITCODE -ne 0) { throw 'Preflight fallido: detener' }
node scripts/garciloga-local-port-audit.mjs --run
if ($LASTEXITCODE -ne 0) { throw 'Puertos no seguros: detener' }
npm ci
if ($LASTEXITCODE -ne 0) { throw 'Dependencias no instaladas: detener' }
npm run dev -- --hostname 127.0.0.1 --port 3000
```

`npm ci` descarga dependencias públicas y **no** implica pagos ni migraciones; `npm run dev` inicia un servidor local, **permanece ejecutándose** en esa primera consola. No cambiar host a `0.0.0.0`. Si el puerto está ocupado, no matar procesos ni seleccionar otro puerto sin revisar guard y redirects.

Con Next.js indicando servidor listo, en **una segunda ventana PowerShell**:

```powershell
Set-Location (Join-Path ([Environment]::GetFolderPath('Desktop')) 'garciloga-qa-local')
node scripts/garciloga-local-smoke.mjs --run
```

Esperar `transport_ready=true` y `AUTH_LOCAL`, `MAILPIT_LOCAL`, `WEB_LOCAL` con `ok=true`. Abrir luego `http://127.0.0.1:3000/login?modo=registro` en navegador **solo local**. No crear usuario todavía: revisar primero que carga la pantalla, la ausencia de errores de red y los requisitos de registro. Compartir códigos `transport_ready` y captura de la pantalla sin datos ni claves. **Todos los E2E siguen pendientes.**

## Puerta siguiente

Después del guard aprobado, preparar Next.js en `127.0.0.1:3000` y recorridos ACC-01 a ACC-05 con dos usuarios totalmente ficticios (correos `example.invalid`, confirmaciones interceptadas por Inbucket), verificando sesión, contraseña y RLS con evidencia; no aprobar E2E hasta pruebas completas. Vector sigue sin certificado de estabilidad y no hay cambios productivos. Estado global permanece **0/8 piloto E2E, 0/17 comercial E2E**.
