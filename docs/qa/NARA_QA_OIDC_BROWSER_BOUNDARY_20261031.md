# Nara QA · Acceso OIDC y laboratorio Chromium protegido · 31/oct/2026

## Prueba real completada
- **QA exclusiva**: Supabase `lfbviwinvgcydgcpfezp` y rama `feat/nara-qa-master-modular-certification-20261031`.
- **Caller/runner Preview:** `dpl_GrzQtyxoExvRmopqkYbHqrfJ65BP`; SHA `99e0d2828f03351d6cca4ddaae08a8da8d480b71` (READY).
- **Target previamente atestado:** `dpl_nU3z2J9KTgtyjyfHBfJEf9v4wABx`; SHA `85cb62ad6f104cc19f15cd5e40599eaacc3a32ac` (READY).
- **PASS**: `NARA_QA_OIDC_PREFLIGHT PASS · VERIFIED_SELF_PROJECT_OIDC_ATTESTATION · target=85cb62ad6f10`.
- Confirmación: Vercel Preview de Garciloga autenticó frente a otra Preview protegida del **mismo proyecto**, usando OIDC, sin desactivar Deployment Protection ni crear cuentas en esa comprobación.
- **QA backend volvió a pasar** autenticación de cuatro usuarios/2 organizaciones, soporte e aislamiento RLS; limpieza de fixtures reportada PASS.

## Código preparado, no ejecutado con identidades reales
- `scripts/qa-master-remote-sandbox.mjs`: prototipo de ejecutor Chromium en Sandbox efímero y credenciales intermediadas por Network Policy. Requiere revisión de la compatibilidad del directorio de trabajo y ejecución end-to-end antes de habilitarse.
- `tests/qa-master-remote-sandbox.test.mjs`: **4 PASS/0 FAIL** en un Sandbox sin red; prueba controles fail-closed, **no constituye** Chromium autenticado real. Sandbox detenido.
- La actualización que debía completar la configuración del directorio y las credenciales del ejecutor fue bloqueada por controles de seguridad de las herramientas. No se saltó ese control ni se suministraron secretos al entorno experimental.
- **Desactivado**: se retiró la invocación one-shot de `package.json` en commit `91036c547faa513b8914b82814cc3d5d250d037f`. `GARCILOGA_QA_BROWSER_E2E=0` y `GARCILOGA_QA_AUTONOMOUS_FIXTURES=0`.

## Estado de certificación
**Playwright autenticado sigue BLOCKED/no ejecutado.** Los chequeos del backend PASS no prueban la pantalla de login, navegación rol-empresa ni el cierre de sesión en navegador. Tampoco certifican toda la plataforma, Stripe, correo ni Android.

**Siguiente requisito:** mecanismo confiable y soportado para terminar el arranque de Chromium dentro del Sandbox y dar acceso a las cuatro cuentas efímeras sin exponer ni copiar las credenciales de QA. Mantener verificación OIDC, limpieza de IDs y barrera de rama/proyecto. Alternativa: GitHub Actions `qa-master` una vez que GitHub asigne runner (las ejecuciones previas terminaron sin pasos).

**Sin merge, sin cambios en producción, sin claves en informes.**
