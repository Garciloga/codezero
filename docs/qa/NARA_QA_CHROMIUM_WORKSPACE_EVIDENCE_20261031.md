# Nara QA · Corrección del arranque Chromium y estado de infraestructura — 31 de octubre de 2026

## Alcance y cambios

- PR #385 permanece **DRAFT**: no hubo merge, dominio de producción, cambios Stripe, modificaciones de producción ni credenciales compartidas.
- Código: `scripts/qa-master-remote-sandbox.mjs`, corrección `e74fed5037d296d863691fbf06dcebcb3546b5ae`: crea explícitamente `/vercel/sandbox/scripts` y `/vercel/sandbox/lib/qa-master` antes de ejecutar `npm` con `cwd=/vercel/sandbox`. El Sandbox de prueba anterior había rechazado un comando por inexistencia de ese directorio.
- Contrato: `tests/qa-master-remote-sandbox.test.mjs`, commit `35bd2173f869fd1b7d12fececf5bc5faa4d8cc35`, verifica el orden de creación y prohíbe la regresión.
- Vercel documenta que las rutas de `writeFiles` son relativas a `/vercel/sandbox`, que su contenido es un `Buffer`, que `cwd` debe existir y que la instalación de dependencias nativas requiere `sudo`. La implementación cumple estos requisitos de manejo de archivos/ubicación, pero **aún no se ha ejecutado de extremo a extremo en un nuevo Sandbox**.
- Verificación independiente del motor: Chromium 144.0.7559.96 arrancó en el contenedor local con Playwright y completó la escritura de un campo email ficticio. **No es una prueba de login Garciloga**, pues el contenedor carece de acceso directo a la Preview protegida.
- La ruta `/login` de la Preview QA ya atestada devolvió HTTP 200, formulario con `#account-panel`, email, contraseña y submit, con `Cache-Control: private, no-store`. Es una comprobación HTML/HTTP, no una E2E de navegador autenticado.
- El build QA de `35bd2173f869fd1b7d12fececf5bc5faa4d8cc35` ejecutó el contrato de preparación del Sandbox y volvió a reportar PASS en Auth de 4 roles, RLS, intentos de actualización ilegítimos y flujo persistente de soporte. Se verificaron 0 usuarios, perfiles, empresas, membresías, tickets y mensajes de prueba restantes en Supabase QA.
- GitHub Actions run `41226548327` (CodeZero CI, 31/oct/2026) mostró 4 jobs fallidos con `steps=0`. Esto impide utilizarlo como evidencia de Chromium E2E. No se atribuye una causa específica de facturación o configuración sin acceso al diagnóstico de GitHub.
- La creación de un nuevo Sandbox desde el conector fue bloqueada por controles de seguridad; no se transfirieron credenciales, y no se intentó eliminar esa barrera mediante una ruta de bypass.

## Decisión de seguridad

Los controles de Vercel Preview `GARCILOGA_QA_BROWSER_E2E=0` y `GARCILOGA_QA_AUTONOMOUS_FIXTURES=0` siguen en cero. La invocación automática al ejecutor remoto permanece fuera de `prebuild`. Los únicos usuarios temporales creados fueron los cuatro de la suite de backend QA, eliminados tras la ejecución.

## Criterio de cierre todavía pendiente

Prueba real de Chromium autenticado de principio a fin: ingreso por UI de learner, manager, owner y outsider; perfil identidad; roles administrativos; aislamiento por empresa; cierre de sesión; y eliminación de todas las identidades. Requiere runner autorizado que pueda instalar Chromium, acceder a la Preview QA atestada y gestionar la credencial de fixture en una frontera protegida. **Estado: BLOCKED; no certificar ni fusionar.**
