# Garciloga QA Windows · Next.js /login bloqueado por catálogos de traducción no generados

**Diagnóstico a partir de captura Windows 13/oct/2026:** Next.js 16.3.8 reportó `Ready in 6.6s` pero falló al compilar `/login` con `Module not found: Can't resolve '../lib/localization/sections/...json'` en `app/layout.tsx:57`. El smoke de transporte previo observó `WEB_LOCAL LOCAL_SERVICE_UNREACHABLE`; Auth y correo locales respondieron HTTP 200. **El fallo no es prueba de pérdida de tablas ni de mala conexión a Supabase.**

**Causa identificada en código:** `app/layout.tsx` realiza import dinámico de secciones traducidas `lib/localization/sections/`; ese directorio está excluido de Git correctamente porque se genera con `scripts/localization-sections.mjs`. `package.json` ejecutaba esa tarea solo en `prebuild`, **no al iniciar `next dev`**. En una copia fresca como `garciloga-qa-local`, el catálogo no existía cuando Turbopack compiló `/login`.

**Corrección solo en rama Draft:** `package.json` ahora tiene `predev: node scripts/localization-sections.mjs`; npm invoca automáticamente `predev` antes de `npm run dev`, genera 18 archivos `en/pt/fr × common/public/learning/teams/admin/help`. Mantiene `prebuild`, `.gitignore` y migraciones actuales; no imprime secretos ni modifica DB. Se agregó prueba `tests/garciloga-local-dev-localization.test.mjs` y job GitHub Actions `local-dev-localization`, que instala dependencias, genera catálogos, valida existencia y presupuestos, y ejecuta `npm run build` con valores dummy únicamente para verificar compilación.

## Recuperación segura en Lenovo

1. **Primera consola** (Next.js activa): presionar `Ctrl+C` una sola vez para parar solo ese servidor de desarrollo; no detener Docker ni Supabase.
2. En la misma carpeta de proyecto, ejecutar:

```powershell
Set-Location (Join-Path ([Environment]::GetFolderPath('Desktop')) 'garciloga-qa-local')
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Detener: Git no actualizado' }
npm run predev
if ($LASTEXITCODE -ne 0) { throw 'Detener: generación de traducciones falló' }
node --test tests/garciloga-local-dev-localization.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Detener: faltan catálogos' }
npm run dev -- --hostname 127.0.0.1 --port 3000
```

No hay que repetir `npm ci` si no se alteraron dependencias; `npm run dev` también invoca `predev` de forma automática. **Dejar abierto** el proceso cuando aparezca `Ready`.

3. Segunda consola: antes del smoke de 4s, abrir `http://127.0.0.1:3000/login?modo=registro` para que Turbopack compile, o medir con:

```powershell
curl.exe --max-time 30 --silent --show-error --output NUL --write-out 'WEB_HTTP=%{http_code} TIME=%{time_total}s\n' http://127.0.0.1:3000/login
node scripts/garciloga-local-smoke.mjs --run
```

Esperar carga de login y `transport_ready=true`. Si hay más errores de compilación, detener pruebas de registro y compartir captura de Next.js (sin claves). No se crean todavía usuarios de prueba.

**Estado:** E2E piloto 0/8, comercial 0/17; ni despliegue ni Stripe/producción aprobados. No reejecutar `--apply-local-foundation`, no mostrar `.env.local`.
