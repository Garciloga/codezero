# Nara QA — autonomía técnica, 1 noviembre 2026

## Alcance confirmado
- Repositorio `Garciloga/codezero`, PR #385 **DRAFT** en `feat/nara-qa-master-modular-certification-20261031`. Sin merge y sin modificación de producción.
- QA Supabase: `lfbviwinvgcydgcpfezp`. Solo cuatro identidades y dos organizaciones transitorias durante las pruebas de backend.
- Preview verificada: `dpl_8LCfkU5ePjThqxknMDGAsWGHgX1L`, SHA `25fdc6e0f049dc64fdb51148668e29cc984a7d38`, **READY**.
- Attestation de la Preview: HTTP 200 con SHA exacto y proyecto QA, `Cache-Control: private, no-store`; enlace temporal revocado.
- Registros QA independientes después de ejecución: 0 usuarios Auth, 0 perfiles, 0 organizaciones, 0 membresías, 0 tickets y 0 mensajes de inyección.
- Logs: Auth/RLS/perfiles/soporte **PASS**, prueba de Chromium autenticada **SKIPPED** deliberadamente.

## Trabajo incorporado en la rama
1. `qa/browser/Dockerfile`: imagen con Node 24, Playwright 1.62.1, Supabase JS 2.118.0, Chromium y librerías del sistema, instaladas al construir la imagen, no durante cada ejecución.
2. `scripts/qa-master-remote-sandbox.mjs`: solo acepta un tag `nara-qa-browser:...` revisado y arranca con red **deny-all**; no instala npm o Chromium en el Sandbox. Requiere verificación SHA/QA OIDC antes de cualquier fixture. Usa el intermediario de credenciales únicamente para el `POST` del endpoint exclusivo QA, nunca la clave de servicio de Supabase.
3. `scripts/qa-master-readiness.mjs`: ejecutado automáticamente en cada build QA con JSON `reports/qa-master/readiness.json` y logs resumidos; nunca reclama certificación.
4. `scripts/qa-master-autonomous-browser.mjs` y `scripts/qa-master-browser-dispatch.mjs`: disparo automático condicionado a rama QA, dos flags explícitos, tag de imagen, token limitado y preview/sha validados. Selección excluyente local/remota; no duplica navegadores ni permite fallos silenciosos.
5. Contratos unitarios que aseguran bloqueo en producción, ausencia de credenciales en VM y no-certificación falsa.
6. Automatización ChatGPT `Vigilar autonomía Nara QA`, ID `6ae6f37e942c8191a52934dc70043172`, revisión diaria condicionada a avances o regresiones. Es una vigilancia **de estado**, no sustituye la ejecución de tests.

## Bloqueos que aún no permiten certificación
1. `nara-qa-browser:qa-review-20261101` no está disponible en VCR. Vercel respondió **404 Image not found** al probar el arranque de ese tag en un Sandbox QA sin credenciales. No se ha afirmado que ningún otro tag exista o no exista.
2. GitHub Actions en `Garciloga/codezero` sigue reportando jobs fallidos con `steps=0`, por lo que no hay runner fiable para construir/subir la imagen ni ejecutar Playwright.
3. El Sandbox estándar confirmó Ubuntu 26.04; anteriormente la instalación npm falló por DNS `EAI_AGAIN`. La ruta de imagen preinstalada elimina esta descarga **durante la prueba**, pero no construye/publica el artefacto por sí sola.
4. `GARCILOGA_QA_BROWSER_E2E=0` y `GARCILOGA_QA_AUTONOMOUS_FIXTURES=0` continúan apagados, deliberadamente. No activarlos antes de verificar la imagen y el broker en una Preview exacta.

## Próxima secuencia verificable
- Usar `qa/browser/README.md` para publicar la imagen revisada una única vez en el VCR del proyecto `codezero` sin revelar tokens. En Vercel debe aparecer el tag esperado.
- Arrancar esa imagen en un Sandbox sin credenciales y sin red, probar Playwright + Chromium y registrar PASS.
- Preparar y verificar una Preview QA con el broker de usuarios temporales, cabeceras y aislamiento, con clave administrativa **solo** en el servidor attestado; comprobar borrado.
- Activar exclusivamente en la rama QA las variables `GARCILOGA_QA_BROWSER_IMAGE`, `GARCILOGA_QA_BROWSER_E2E`, `GARCILOGA_QA_AUTONOMOUS_FIXTURES`, `GARCILOGA_QA_BROWSER_AUTORUN`. Hacer un build y exigir login real de learner/manager/owner/outsider, permisos, aislamiento, logout y teardown PASS.
- Añadir evidencia persistente/revisión de certificados por módulo. Ningún PASS parcial da permiso de fusionar o desplegar producción.

**Estado:** backend y supervisión automática operan, E2E Chromium autenticada permanece **BLOCKED** hasta resolver la distribución de la imagen y el entorno que la ejecuta.
