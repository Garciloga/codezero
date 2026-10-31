# Nara QA — Diagnóstico de Sandbox, credenciales y Chromium

**Fecha:** 31 de octubre de 2026. **Ámbito:** rama `feat/nara-qa-master-modular-certification-20261031`, PR #385 DRAFT, Supabase QA `lfbviwinvgcydgcpfezp`. No se modificó producción.

## Correcciones integradas en QA

1. Se retiró el patrón peligroso que colocaba la credencial administrativa de Supabase en las cabeceras de **todas** las peticiones del Sandbox a Supabase. Ahora el runner exige `GARCILOGA_QA_FIXTURE_AGENT_KEY` y la política de red solo añade `Authorization` al `POST /api/qa-master/fixtures` del dominio **exacto** de la Preview QA. La navegación y la autenticación normal usan exclusivamente OIDC de Preview. Los accesos directos al host de Supabase no reciben credenciales privilegiadas.
2. El runner comprueba el sistema operativo real por `/etc/os-release`: Ubuntu/Debian usan dependencias con `install-deps chromium`; Amazon Linux/Fedora/RHEL usan `dnf`. Un sistema desconocido bloquea el proceso.
3. Las pruebas `tests/qa-master-remote-sandbox.test.mjs` exigen ambos controles, prohíben la regresión de `SUPABASE_SECRET_KEY` en Sandbox y validan que el directorio de trabajo exista antes del instalador.
4. El invocador remoto sigue **desactivado**, no figura como `--qa-once` en `prebuild`. Los flags `GARCILOGA_QA_BROWSER_E2E` y `GARCILOGA_QA_AUTONOMOUS_FIXTURES` siguen en `0` en la rama QA. No hay una ejecución de navegador autenticada.

## Evidencia de plataforma, no simulada

- Sandbox sin credenciales `sbx_MLGPGvESfrDFOnJ2UIzJoi0JknTk`: `/etc/os-release` devolvió `ubuntu 26.04`. Esto contradice la suposición inicial basada en la documentación general de imágenes de Vercel.
- Sandbox sin credenciales `sbx_EzlkMppwr0hl4kimkpk3bJikvQWa`: `npm install @playwright/test@1.62.1` falló con `EAI_AGAIN` intentando resolver `registry.npmjs.org`, aun cuando la política declarada figuraba como `allow-all`. Comprobación adicional: `getent hosts` sin resultado, `curl` HTTP `000`. Ambos Sandboxes se detuvieron. **No** se transmitieron secretos.
- Vercel QA Preview `dpl_ChybsTx83wf3btzY66197Cjz46as`, commit `3f2e09b404af9dc7ea2285ae28dca875d78f2ebe`: **READY**; prebuild con pruebas de seguridad, Auth 4 usuarios / 2 empresas, RLS y soporte **PASS**; Chromium autenticado **SKIPPED** deliberadamente.
- Consulta independiente a Supabase QA: `0` usuarios Auth, perfiles, organizaciones, membresías, tickets y mensajes falsificados temporales.

## Pendiente antes de E2E real

1. Resolver DNS/salida a npm dentro del Sandbox **sin secretos**, confirmar instalación de las bibliotecas y lanzamiento de Chromium en esa imagen.
2. Verificar el flujo de credenciales mediante un broker con autorización limitada al endpoint QA y vida útil estrictamente temporal; no activar flags de escritura en Preview hasta validar los controles y la limpieza.
3. Ejecutar login/UI de las cuatro cuentas, permisos de administrador, aislamiento de empresas, cierre de sesión y borrado verificado.

**Estado:** código y contratos avanzados; E2E autenticada y certificación integral todavía **BLOCKED**. No fusionar ni desplegar a producción.
