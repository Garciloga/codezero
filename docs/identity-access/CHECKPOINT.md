# Garciloga · Frente 1 · identidad y acceso

## Checkpoint: 2026-10-16 — `workstream/identity-access`

**Estado:** parcial; sin merge, sin despliegue, sin tocar PR #76, Zona de abordaje, Supabase QA compartido ni producción. **Base:** `main` (`c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`).

### Confirmación de avances previos
- Commit `0786b4c6c5341adfd5624a86286098ffac29573a`: política de roles, permisos por organización, consulta de sesión y revocación global de sesiones de refresh.
- Commit `5325305c134fe4b66f36dd21d7ad39aaf3441afb`: consolidación de registro con confirmación de correo, callback PKCE y recuperación de contraseña procedentes del trabajo existente de `gpt-work/fast-track-auth-integration-20261015`.
- Sin modificar archivos de Recursos Humanos, CRM, facturación, soporte, configuraciones globales ni migraciones existentes.

### Nuevo trabajo de este checkpoint
- `POST /api/identity-access/password` cambia la contraseña de una cuenta autenticada y con correo verificado, después de comprobar la contraseña anterior por medio de un cliente Supabase independiente y efímero.
- La verificación con `signInWithPassword` se hace **fuera** del cliente SSR de la sesión activa: no se sobreescriben cookies por volver a autenticar. El cliente temporal comprueba `getUser` y después se cierra con `scope:'local'`. Si la limpieza o la identidad falla, se deniega.
- Antes de modificar se repite `getUser` de la sesión auténtica y se verifica que el usuario y correo coinciden. Actualización con `auth.updateUser({password,current_password})`, validación de identidad de respuesta, mínimo de 12 caracteres y límite de 256, validación JSON y cuerpo acotado a 4096 bytes, origen estricto y errores sin revelar secretos.
- `/identity-access` presenta el centro de seguridad con cierre de sesiones global y `/identity-access/change-password` ofrece el formulario de cambio de contraseña, sin editar el perfil compartido.
- Los access tokens JWT de otras sesiones pueden seguir vigentes hasta expirar: revocación global **no implica revocación inmediata del JWT**.

### Pruebas verificables
- `node --test tests/identity-access.test.mjs tests/identity-password-change.test.mjs`: **15 pruebas PASS / 0 FAIL** ejecutadas en Node 22.16.0 local, con casos negativos y dobles de Supabase.
- Parser TypeScript global en modo TS/TSX: **4 archivos nuevos de página/ruta sin errores de sintaxis**.
- Los blobs subidos a GitHub se cotejaron con `git hash-object` de los ficheros ejecutados y tienen el mismo SHA.
- **Aún no ejecutado:** `npm run typecheck`, `npm run build`, tests de todos los módulos, pruebas End-to-End contra Supabase Auth, RLS real o confirmación SMTP. CI del checkpoint anterior: sin checks reportados para el commit.

### Bloqueos y próximos pasos
1. Probar la nueva contraseña con Auth real en aislamiento, incluyendo proveedor con políticas `reauthenticate` y `current_password`; verificar bloqueos por rate limit e invalidación posterior.
2. Validar registro, callback PKCE, recuperación y restablecimiento con correo real en sandbox aislado y Safari/Chromium.
3. Compilar Next.js 16 con `node_modules` y ejecutar el CI; solo marcar rutas integradas cuando sea verde.
4. Verificar la matriz RLS y los RPC multiempresa con dos empresas y múltiples roles en base local aislada antes de preparar migraciones; no aplicar parches cloud.
5. Completar configuración y gestión de organizaciones, cambios de roles, invitaciones, auditoría y último propietario dentro del dominio de identidad; contratos hacia otros frentes, sin editar sus archivos.
6. Incorporar enlaces a este centro de seguridad durante integración coordinada del shell y comprobar UX accesible.

**NO finalizado.** `Continúa` desde el SHA más reciente de `workstream/identity-access`.
