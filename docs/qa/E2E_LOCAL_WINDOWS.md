# Garciloga — Maestro E2E local, sin GitHub Actions

El ejecutor opera desde Windows PowerShell, sin GitHub Actions, sin despliegue y sin modificar bases remotas. Revisa el SHA HEAD confirmado en un git worktree temporal y genera evidencia local.

## Uso con Codex o ChatGPT Work y terminal local autorizado

Desde Garciloga/codezero, ejecutar:

    powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\e2e-local-master.ps1

La opción Bypass corresponde solamente a ese proceso; si la política de PowerShell ya permite ejecutar el archivo, se puede omitir. Para una ejecución abreviada, añadir -Quick. Una herramienta con acceso a la terminal autorizada puede encargarse de correrlo sin que el usuario teclee los comandos.

Requisitos: Node.js, Git, conexión para npm ci e instalación Playwright, espacio para dependencias y navegadores.

## Aislamiento

1. Comprueba rama y SHA actual; los cambios sin confirmar se dejan intactos y se señalan.
2. Prueba únicamente el contenido confirmado de HEAD dentro de un worktree temporal.
3. Elimina variables de aplicación y claves de Supabase/Stripe heredadas del shell; nunca copia archivos .env del directorio original.
4. Ejecuta npm ci, instala los navegadores Chromium, Firefox y WebKit y corre suites locales sin iniciar GitHub Actions.
5. Conserva logs, certificación local, capturas y trazas en reports/local-e2e/<fecha>-<SHA>.
6. Borra el worktree temporal. No fusiona, despliega ni modifica datos remotos.

## Suites del modo completo

release-certificate: unitarias, tipos, permisos multiempresa simulados, finanzas, BI, traducciones, build y E2E Playwright sobre fixture local, en escritorio, Android e iPhone emulado.
database: pruebas de base de datos; prisma-positions y prisma-evolution: decisiones y analíticas; growth-suite y enterprise-academy: desarrollo y academia; portal-contracts: portal y rutas; mobile-visual-contracts: regresión responsive; backup-contracts: respaldos.

Cada etapa registra PASS/FAIL/BLOCKED en summary.json. Un fallo no se confunde con certificación; el maestro continúa etapas independientes. Si npm ci falla, las etapas dependientes quedan bloqueadas.

## Limitaciones explícitas

Las pruebas autenticadas del certificador son **sintéticas**, no representan sesiones reales alojadas en Supabase QA. Tampoco comprueban Stripe TEST con webhooks reales, RLS con cuentas auténticas, APK Android en dispositivo físico ni el SHA desplegado en producción. Estos criterios quedan pendientes de aceptación externa separada. No se usan credenciales ni pagos live.

Resultado local PASS no equivale a release productiva certificada.