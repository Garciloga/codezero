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

### Addendum de continuación — 2026-10-16

- Checkpoint de implementación de contraseña y centro de seguridad: commit `154dcf1df74b24d274d7b10110e3e08ea5f84fa1`; 8 archivos tocados en ese commit, solo en dominio de identidad.
- Corrección posterior del registro Free: commit `96ebc49c4b338ea2ef6df785648fa8e2561deabc` cambia el mínimo de contraseña para **signup** de 8 a 12 usando `MINIMUM_NEW_PASSWORD_LENGTH`; el mínimo heredado de login sigue siendo 8 para no impedir el acceso a cuentas preexistentes.
- Último test repetido: `node --test tests/identity-access.test.mjs tests/identity-password-change.test.mjs` → 15/15 PASS, Node 22.16.0. La aplicación completa y la actualización del formulario Free **no tienen E2E/CI verde**.
- GitHub / compare `main...workstream/identity-access` al revisar `96ebc49c...`: **4 commits delante de main, 0 detrás**; sin alteraciones en producción, PR #76, Zona de abordaje, DB cloud ni otros frentes.
- GitHub no devolvió check-runs para el HEAD `96ebc49c...` a la hora de esta revisión. No interpretar ausencia de checks como éxito de CI.
- Próximo trabajo: integración de Auth/SMTP/RLS en base de pruebas aislada, corroborar política de cambio seguro (reanálisis de nonce y `current_password`), rate limiting y build de Next.js, antes de finalización.

### Continuación — endurecimiento del cambio de contraseña — 2026-10-16

- Implementado `authorizePasswordChangeAttempt()`, control de tasa por ID obtenido de Supabase Auth (no por correo ni campos del usuario), **5 solicitudes/900 segundos**, con rechazo `429` y cabecera `Retry-After`. Fallos del servicio de control retornan `503` sin permitir ejecutar la operación.
- El endpoint `POST /api/identity-access/password` aplica el control **antes** de comprobar la contraseña anterior y no usa caché. Reutiliza el contador existente `consumeRateLimit`, sin cambiar configuración global ni migraciones.
- `/identity-access/change-password` requiere sesión válida desde el layout de servidor. El formulario distingue `429` de errores de contraseña.
- **Evidencia local real:** `node --test tests/identity-access.test.mjs tests/identity-password-change.test.mjs tests/identity-password-throttle.test.mjs`: **19/19 PASS, 0 FAIL**, Node 22.16.0. Los cuatro archivos TypeScript nuevos o modificados se analizaron con el parser de TypeScript 5.8.3: **sin errores de sintaxis**. Hashes Git del material de prueba cotejados con los blobs publicados.
- **No es una prueba E2E ni de compilación de toda la app.** Queda por comprobar disponibilidad del RPC `consume_api_rate_limit` en un entorno Supabase aislado, conexión real de correo, MFA/reauth del proveedor, flujos de sesión/roles y políticas RLS, `npm run typecheck`, `npm run build` y CI del HEAD.
- No modificar otros frentes, PR #76, Zona de abordaje, entornos compartidos, producción ni migraciones cloud.

### Verificación de compatibilidad y QA (lectura exclusiva) — 2026-10-16

- Repositorio: `package-lock.json` fija `@supabase/supabase-js@2.117.2` y `@supabase/auth-js@2.117.2`. La comprobación de compatibilidad de `auth.updateUser({password,current_password})` se realizó con la documentación de passwords de Supabase y la definición `UserAttributes.current_password` de auth-js; **no se modificaron dependencias compartidas**.
- Supabase QA `garciloga-qa` (`lfbviwinvgcydgcpfezp`): lectura de `pg_proc` confirmó que `public.consume_api_rate_limit(p_bucket_key text,p_limit integer,p_window_seconds integer)` existe; EXECUTE por `service_role=true` y por `authenticated=false`. Esto valida la dependencia de metadatos, **no** que el RPC procese exitosamente una solicitud: no se invocó ni se alteraron contadores.
- Supabase QA: tablas `organizations`, `organization_memberships`, `organization_team_grants` tienen RLS habilitada y policies SELECT autenticadas que consultan `codezero_private.organization_access`; **cero filas organizacionales** en la lectura de inventario. No puede marcarse aislamiento real E2E hasta probar dos tenants y actores sintéticos en ambiente aislado.
- Seguridad QA reportó una advertencia de protección de contraseñas filtradas deshabilitada; configurar a nivel Auth únicamente después de revisar disponibilidad y costos. Los avisos de tablas Stripe sin policies **corresponden al Frente 4 y no son propiedad de este frente**.
- Commit de este ciclo `853727c089d0bb1dcdd4e04c6c588235fff91319`; 19/19 pruebas unitarias locales. GitHub no reporta checks CI para ese commit; `npm run build` / E2E / ejecución real de Auth y RLS todavía pendientes. Sin cambios en QA, producción ni ramas ajenas.

### Ciclo de confirmación PKCE — 2026-10-16

**Implementación y pruebas aisladas:**
- `lib/signup-confirmation.mjs` requiere coincidencia estricta entre el usuario devuelto en `exchangeCodeForSession`, la identidad de su sesión y el resultado verificado de `getUser`. El correo debe figurar confirmado en la identidad intercambiada y en el servidor. Parámetros duplicados, `token_hash` o tokens de sesión mezclados en la URL se rechazan antes de llamar al proveedor.
- `app/auth/callback/route.ts` responde con 303 a una ruta de login sin código PKCE, mediante `signupCallbackResponse()`, no refleja material sensible en `Location`, y fija `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer` y `X-Robots-Tag`. La URL canónica debe ser HTTP local o HTTPS; se rechazan esquemas inseguros o credenciales incorporadas a la URL.
- `app/(public)/login/page.tsx` presenta mensajes genéricos para enlaces inválidos o indisponibilidad del proveedor. No se toman decisiones de autorización desde ese parámetro de consulta.
- Se añadieron `tests/signup-confirmation-secure.test.mjs` y `tests/signup-route-wiring.test.mjs`, que comprueban coincidencia de identidades, tokens repetidos/malformados, caídas del proveedor, respuestas del callback, seguridad del redirect y ausencia de códigos en la URL.
- **Pruebas ejecutadas localmente con Node 22.16.0:** `node --test tests/*.test.mjs` = **27 PASS, 0 FAIL**. Se verificaron los hashes Git de los archivos locales contra los blobs remotos de esta implementación. El archivo route.ts pasó parseo TypeScript.
- **Pendiente:** CI y build completo del repositorio, prueba de cookies SSR al redirigir, confirmación de correo real con un buzón sintético, expiración y reenvío de enlaces, y pruebas Auth/RLS PostgreSQL de dos empresas en entorno aislado. No se han enviado correos ni aplicado cambios a Supabase.
- Sin modificaciones a `main`, PR #76, Zona de abordaje, producción, QA compartido ni archivos de otros frentes. **No finalizado.**

### Continuación — selector multiempresa con autorización de cuenta — 2026-10-16

- `/identity-access/organizations` lista las empresas **activas** del usuario autenticado, junto con su rol vigente, respetando las políticas RLS. Se limita a `profiles`, `organization_memberships` y `organizations` mediante consultas filtradas por identidad; no se usa `service_role`, no se leen miembros de terceros.
- `POST /api/identity-access/organizations/select` exige `workspaceEnabled()`, cabecera Origin del mismo origen, usuario verificado vía `auth.getUser()`, formulario acotado a 2048 bytes y **un solo** `organization_id` válido. Solo una membresía activa del mismo usuario con empresa activa permite cambiar el contexto.
- El cambio escribe únicamente `codezero_organization` como cookie `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS, `Path=/`, máximo 30 días; este valor es una **preferencia**, jamás autoriza consultas sin revalidar roles/RLS. Respuesta 303 sin caché hacia una ruta interna fija. Organización suspendida, ajena, sin permisos o malformed no escribe cookie.
- Manejo cerrado ante errores, filas corruptas y colecciones de más de 200 membresías: no se truncan silenciosamente. Lista vacía válida.
- Se agregó enlace condicional desde `/identity-access`. Ningún archivo de menú compartido fue editado.
- Verificación local: `node --test tests/*.test.mjs` dentro del conjunto aislado de identidad → **39 PASS / 0 FAIL** (27 previas, 12 nuevas). Sintaxis TypeScript TS/TSX válida en 3 archivos comprobados con TypeScript instalado. Las nuevas pruebas verifican la ruta con dobles de NextResponse/Supabase; **no son E2E reales**.
- Supabase QA `garciloga-qa`: comprobación **solo lectura** de `pg_class` y `has_table_privilege` confirmó RLS activado y SELECT habilitado para el rol `authenticated` en `profiles`, `organizations`, `organization_memberships`. Su integridad multi-tenant debe comprobarse aún con actores sintéticos separados; las tablas QA siguen sin registros de organización para esas pruebas en la última inspección.
- El RPC existente `rebuild_organization_access` ya exige al menos un propietario activo; se revisó su definición de forma read-only y no se duplicó ni alteró ese contrato.
- Faltan `npm run typecheck` del repositorio íntegro, `npm run build`, pruebas reales de cookies SSR, correo, Auth, cambios de rol y escenarios RLS multiempresa. Sin merge, sin deploy ni cambios en Supabase QA/producción, PR #76, Zona de abordaje u otros frentes.
- **Estado: NO terminado.**

### Continuación — limpieza del contexto al cerrar todas las sesiones — 2026-10-16

- `POST /api/identity-access/sessions`: tras comprobar el origen y revocar exitosamente sesiones globales mediante el proveedor, retorna `204` y elimina la cookie `codezero_organization` con `NextResponse.cookies.delete`. Si la revocación falla, la petición no altera esa cookie; evita mantener un contexto de empresa residual en el navegador después del cierre global.
- `GET /api/identity-access/sessions` sigue siendo un contrato mínimo sin datos identificables; no modifica cookies de organización.
- Pruebas nuevas `tests/identity-signout-route.test.mjs`: éxito, usuario ausente, fallos del proveedor, Origin omitido o ajeno, y GET de estado. Pruebas acumuladas **42 PASS / 0 FAIL** con dobles de proveedor; sintaxis TS parseada sin errores.
- Los tokens de acceso ya emitidos pueden seguir siendo válidos hasta su caducidad; no se promete revocación inmediata de JWT en otros dispositivos.
- Sin despliegues, sin alteraciones de base de datos, ramas ajenas, PR #76, Zona de abordaje ni producción. Estado pendiente de E2E/CI/compilación y matriz RLS multiempresa.

### Continuación — control de cambios de rol y membresía — 2026-10-16

- Se incorporó exclusivamente a Frente 1 `POST /api/identity-access/memberships/update` con validación del usuario vía `auth.getUser()`, `workspaceEnabled()`, Origin coincidente, formulario de hasta 2048 bytes, un solo campo por nombre y límite de **10 solicitudes/10 minutos** por identidad verificada.
- `lib/identity-access/membership-update.mjs`: contrato puro que verifica la cuenta activa, organización activa, membresía activa del actor en **esa** organización, rol del actor `owner` o `admin`, pertenencia del destino, y si corresponde superior activo con rol autorizado. Rechaza cambios sobre uno mismo y evita que un admin otorgue `owner` o cambie a un propietario.
- Para ejecutar, la ruta usa el RPC ya existente `update_workspace_member` con `p_actor` tomado del usuario autenticado, **nunca del formulario**. Las consultas de autorización se hacen con cliente de usuario sujeto a RLS, no con el cliente de servicio. El RPC conserva las reglas transaccionales de último propietario activo, no ciclos de subordinación, reconstrucción de accesos y auditoría; no se duplicaron migraciones ni se tocó RR. HH.
- Contrato de respuestas sin filtrar mensajes privados: `204` éxito, `400` entrada inválida, `401` sin sesión, `403` no autorizado, `404` destino ausente, `409` conflicto de RPC, `429` tasa excedida, `503` proveedor no disponible o respuesta RPC incompleta. `Cache-Control: private, no-store`.
- **Evidencia local:** `NODE_PATH=$(npm root -g) node --test tests/*.test.mjs` desde `/mnt/data/garciloga-identity` → **57/57 PASS** (42 anteriores y 15 adicionales). Esta carpeta replica **solo** los archivos de identidad y pruebas pertinentes, no el repositorio completo. Parser TypeScript en nuevos `route.ts` y `.d.mts` sin errores sintácticos. Hashes Git cotejados con blobs creados por GitHub.
- **Evidencia QA, solo lectura:** en `garciloga-qa` existe `public.update_workspace_member(p_org,p_actor,p_target,p_role,p_reports,p_active)`, el permiso `EXECUTE` pertenece a `service_role`, no a `authenticated`. Su implementación llama a `rebuild_organization_access`, que rechaza la desaparición del último propietario activo y ciclos; se inspeccionaron las definiciones, **sin invocarlas**.
- **Pendientes:** un ensayo transaccional en Postgres aislado con dos organizaciones, comprobación real de `update_workspace_member`/RLS/concurrencia, build Next.js y typecheck global, autenticación end-to-end y CI. No hay autorización para afirmar cobertura funcional del 100% por estas pruebas unitarias.
- **Restricciones respetadas:** rama exclusiva sin merge, sin cambios a producción, Supabase QA compartido, PR #76, Zona de abordaje ni otros frentes. **No terminado**.

### Ciclo: consola de accesos empresariales con lectura RLS — 2026-10-16

- Implementación nueva `readManageableMemberships(client,actorId,organizationId)` en `lib/identity-access/member-directory.mjs`: consulta exclusivamente con cliente autenticado (`profiles`, `organizations`, `organization_memberships`), requiere perfil y organización activos y rol propio `owner` o `admin`. Devuelve solo identificador, nombre, rol y superior de las **membresías activas** visibles por RLS. No consulta perfiles de terceros, cuentas de otros tenants ni usa `service_role`.
- Lista defensiva de máximo **200** miembros; más de 200 produce error explícito sin truncar silenciosamente. Rechaza IDs, roles, relaciones y nombres incoherentes, filas duplicadas y errores de consulta.
- Página SSR `/identity-access/organizations/[organizationId]/memberships` presenta los accesos. La selección de organizaciones enlaza esta vista solo si el rol del usuario es propietario o administrador; el servidor vuelve a verificar autorizaciones independientemente de la navegación.
- Formulario de cliente `membership-editor.tsx`: no ofrece cambios sobre la propia cuenta ni sobre propietarios a administradores, solicita confirmación para desactivar y comunica resultados. Envía mutaciones a `POST /api/identity-access/memberships/update`, que realiza **una nueva verificación completa** y usa el RPC transaccional existente. La UI no es la barrera de autorización.
- **12 pruebas nuevas**: filtrado tenant/activo, roles y perfiles suspendidos, datos corruptos, duplicados, errores RLS, exceso de miembros, análisis sintáctico TSX, vínculos solo para owner/admin, y controles de formularios POST. En el entorno aislado de identidad, `NODE_PATH=$(npm root -g) node --test tests/*.test.mjs` → **69 PASS / 0 FAIL**, Node 22.16.0. **No es el conjunto completo del repositorio ni una prueba E2E**.
- Parser TS 5.8.3: verificados `member-directory.d.mts` y las 3 páginas/componentes TSX involucrados, cero diagnósticos de sintaxis. Los SHA Git de 7 archivos locales se cotejaron con los blobs publicados al crear el checkpoint.
- La política de Supabase QA `qa_org_membership_read` limita SELECT a membresías activas que figuran en `codezero_private.organization_access`; verificado **solo lectura**. Por ello el panel no intenta reactivar usuarios inactivos sin un contrato específico seguro.
- **Pendiente**: E2E de dos organizaciones con roles y cambio real de miembro en Postgres aislado, build y typecheck de todo Next.js, CI del HEAD, invitaciones, revocación completa de acceso y flujos Auth/SMTP reales. No se cambió la base compartida, producción, PR #76, Zona de abordaje, `main` ni los otros frentes. **NO terminado.**

### Ciclo — consulta y revocación de invitaciones pendientes (2026-10-16)

- Confirmada **mediante SELECT/read-only** en `garciloga-qa` la existencia de `public.revoke_company_invitation(p_org uuid,p_actor uuid,p_invite uuid)`, ejecutable por `service_role` y no por `authenticated`, además de la política `qa_invitation_read` con verificación de `codezero_private.organization_access.can_manage`. **No se ejecutó el RPC ni se cambiaron datos en QA**.
- Nueva ruta SSR `/identity-access/organizations/[organizationId]/invitations`, enlazada desde consola de membresías. Lista solo invitaciones vigentes, no aceptadas ni revocadas, autorizadas por la organización del actor y por RLS; devuelve nombre, email, rol, fecha de expiración e identificador, sin exponer códigos ni secretos de aceptación.
- Nueva política de identidad `lib/identity-access/invitation-admin.mjs`: actor autenticado con perfil activo, membresía activa `owner/admin` en organización activa; límite de 100 invitaciones, validación estricta y denegación si una fila o la consulta son inconsistentes. No usa servicio para leer datos personales.
- Nueva API `POST /api/identity-access/invitations/revoke`: Origin estricto, correo del usuario confirmado, `workspaceEnabled`, formulario acotado a 2048 bytes, exactamente un UUID para organización e invitación, limitador persistente de **10 solicitudes/10 minutos** por usuario, autorización por RLS y comprobación de invitación no aceptada, no revocada, no vencida. Solo entonces se invoca `revoke_company_invitation` con `p_actor` del usuario verificado. Éxito 303 hacia URL interna fija sin tokens; 4xx/5xx sin mensajes de SQL.
- **16 pruebas adicionales ejecutadas realmente:** `NODE_PATH=$(npm root -g) node --test tests/*.test.mjs` en carpeta local aislada de identidad = **85/85 PASS, 0 FAIL** (69 previas + 16). Las pruebas usan mocks y parser TS para la ruta; se verificaron los SHA Git de los siete archivos modificados con hashes locales (`git hash-object`), coincidencia exacta con blobs de GitHub. Parser TS del código nuevo y página modificada: **0 errores de sintaxis**.
- **Limitaciones:** comprobación real de revocación concurrente/idempotencia y escrituras PostgreSQL con dos tenants requiere DB de pruebas aislada: la versión observada de `revoke_company_invitation` no rechaza explícitamente `revoked_at` en su propio cuerpo, aunque la ruta sí revisa ese campo. No se marca idempotencia transaccional como verificada. Continúan pendientes Auth/SMTP E2E, compilación TypeScript/Next.js global, CI, pruebas RLS reales de múltiples organizaciones y flujo de invitación completo.
- Se conservaron `main`, PR #76, Zona de abordaje, producción y Supabase QA compartido; solo rama `workstream/identity-access`. **Frente 1 NO terminado.**

### Ciclo — borrador transaccional para revocación concurrente — 2026-10-16

- **Hallazgo verificado solo mediante lectura:** en Supabase QA, `accept_company_invitation` bloquea la organización y la invitación con `FOR UPDATE`, mientras que el `revoke_company_invitation` vigente bloquea la organización pero **no** la invitación; además no revisa `revoked_at` en la transacción. Repeticiones simultáneas pueden producir revocación/auditoría duplicada. El chequeo previo en la API HTTP no elimina esa condición de carrera.
- Se preparó `docs/identity-access/sql/20261016_revoke_company_invitation_atomic.DRAFT.sql` como reemplazo revisable **NO APLICADO** de la función existente, conservando la firma `(p_org uuid,p_actor uuid,p_invite uuid)`, permisos/rol de ejecución, `SET search_path TO ''`, `company_can_invite` y autorización del creador/administradores. No agrega `SECURITY DEFINER` ni `GRANT` a clientes.
- El borrador obtiene `FOR UPDATE` sobre la organización **antes** del `FOR UPDATE` sobre la invitación (el mismo orden que la aceptación); valida en la transacción los estados de aceptación, revocación y expiración, hace un `UPDATE` condicional con `RETURNING`, marca `revoked_by` y escribe **una** auditoría exclusivamente tras confirmar una transición.
- Se ejecutó realmente: `node --test tests/identity-invitation-atomic-contract.test.mjs` → **7/7 PASS**, Node 22.16.0. Tests estáticos verifican firma, orden de locks, autorización, predicados, transición, auditoría, cambios de ámbito e inexistencia de grants peligrosos. Hashes `git hash-object` cotejados con GitHub para los dos archivos.
- **No confundir con E2E/función publicada.** El código SQL no está instalado en QA ni producción. Quedan pendientes ejecución con dos organizaciones sintéticas en DB aislada, dos revocaciones concurrentes, aceptar contra revocar en paralelo, un solo registro de auditoría, revisión de privilegios y adaptación de reglas ante evoluciones de otros frentes.
- Sin modificaciones a `main`, PR #76, Zona de abordaje, Supabase QA compartido, producción ni otros nueve frentes. El estado del Frente 1 continúa **NO terminado**.

### Ciclo — comprobador PostgreSQL aislado para revocación (2026-10-16)

- Se implementó `scripts/identity-invitation-db-check.mjs` como comprobador **de ejecución real en PGlite de memoria** cuando estén instaladas las dependencias del repositorio. Usa la dependencia ya declarada `@electric-sql/pglite`, sin conexión externa ni URL de base de datos.
- Instala un esquema sintético independiente de Supabase, dos empresas, propietarios/empleados de prueba, invitaciones pendientes/aceptadas/revocadas/vencidas y un permiso delegado. Se inicializa la versión previa de `revoke_company_invitation` con privilegios restringidos y se aplica **literalmente** el SQL DRAFT de Frente 1 sobre la base efímera mediante `db.exec`.
- Incluye ocho comprobaciones ejecutables de base de datos: preservación de `EXECUTE` solo para service_role, revocación/auditoría única, segunda revocación denegada, acceso denegado cross-tenant, estados aceptado/caducado/revocado, permiso delegado, rollback cuando falla la auditoría por trigger y revocación legítima en la otra empresa.
- **Evidencia ejecutada AHORA:** `node --check scripts/identity-invitation-db-check.mjs` sin errores y `node --test tests/*.test.mjs` en entorno parcial local → **14/14 PASS** (7 de contrato SQL anteriores + 7 nuevos en `tests/identity-invitation-db-harness.test.mjs`); comparación exacta de hashes Git locales con los blobs nuevos de GitHub.
- **Evidencia aún NO disponible:** no se ejecutaron los ocho casos SQL de PGlite porque en este contenedor no hay `@electric-sql/pglite` instalado y no se pudo descargar desde el registro. Para correrlos en un clon con dependencias: `node scripts/identity-invitation-db-check.mjs`. No se afirma PostgreSQL PASS.
- **Concurrencia real continúa pendiente:** PGlite en una única sesión verifica transiciones secuenciales y rollback, pero no prueba dos conexiones PostgreSQL simultáneas ni aceptación en paralelo con revocación. Hace falta un test con dos sesiones en una base aislada separada de QA y producción antes de instalar el parche SQL.
- La rama `workstream/identity-access` sigue aislada: ninguna migración aplicada, sin modificación de infraestructura compartida, `main`, PR #76, Zona de abordaje ni otros frentes. **No terminado.**

### Ciclo — CI aislado para pruebas reales de identidad (2026-10-16)

- Nueva automatización de GitHub Actions `.github/workflows/identity-access-qa.yml`, estrictamente limitada a pushes de `workstream/identity-access` que cambien archivos de identidad/QA o a invocaciones manuales. No modifica el CI general, no actúa sobre `main`, no despliega y solo solicita permisos `contents: read`.
- Único job con límite de 15 minutos: `npm ci --ignore-scripts` desde `package-lock.json`, pruebas de identidad/registro, ejecución **real** prevista de `scripts/identity-invitation-db-check.mjs` con PGlite efímera, `npm run typecheck` y `npm run build` con URL/keys de ejemplo sin acceso al backend real.
- Nuevo `tests/identity-ci-workflow.test.mjs` comprueba el ámbito de rama, ausencia de permisos de escritura, secretos o comandos de despliegue, pasos de pruebas y placeholders de compilación. **Ejecutado localmente**: `node --test tests/*.test.mjs` en el conjunto parcial de archivos → **18/18 PASS** (14 anteriores + 4), cero fallos; YAML parseado sin errores. Los hashes Git de ambos archivos cotejados con blobs de GitHub.
- `@electric-sql/pglite@0.5.8` está declarado en `package.json` y `package-lock.json`, pero ausente en el contenedor de este chat; una llamada breve al registro npm devolvió `EAI_AGAIN`. Por ello la base PGlite **todavía no se declara ejecutada satisfactoriamente** hasta que exista un resultado de CI comprobado.
- **Pendientes**: revisar estados/logs del nuevo workflow, corregir fallos reales en la rama exclusiva, probar PostgreSQL con dos conexiones concurrentes en base aislada, verificar Auth/SMTP E2E y permisos RLS multiempresa. Mantener patch SQL DRAFT sin aplicación a QA o producción.

### Ciclo — cierre del origen de redirección PKCE y diagnóstico de CI (2026-10-16)

- `lib/identity-access/signup-callback-response.mjs`: eliminado el uso de cualquier `request.url` HTTPS de producción como destino al faltar `NEXT_PUBLIC_APP_URL`; esto permitiría reflejar el Host recibido en una redirección. Ahora la redirección de confirmación exige la URL canónica explícita en despliegues no locales, con HTTPS, sin credenciales, path distinto de `/`, query ni fragmento. Solo HTTP(S) en localhost/127.0.0.1/[::1] puede usar su origen durante desarrollo si no existe variable canónica. Configuración inválida responde 503 sin `Location`, sin reflejar código PKCE.
- `tests/identity-callback-origin.test.mjs`: cinco nuevas pruebas verifican que se eliminan tokens/código, que no hay fallback a hosts arbitrarios ni a URL configurada inválida, la excepción de desarrollo local, los estados permitidos y cabeceras de privacidad.
- **Ejecución local real:** `NODE_PATH=$(npm root -g) node --test tests/*.test.mjs` en la carpeta parcial aislada de identidad → **23 PASS, 0 FAIL** (18 anteriores + 5). Hashes `git hash-object` cotejados con los blobs creados en GitHub.
- **Primera ejecución de CI identidad**: workflow creado y activado en GitHub, run `38950585553`, job `117140660246`, estado `failure`. El job devolvió `steps: null` / cero pasos en las consultas de GitHub; los logs solicitaron una URL temporal y GitHub respondió `BlobNotFound` (404). **Por tanto no se puede atribuir ese fallo a tests, PGlite o build, ni afirmar que se hayan ejecutado.** La causa de arranque de runner queda sin verificar; no se insistirá con despliegues.
- Nueva exigencia de entorno: establecer `NEXT_PUBLIC_APP_URL` como origen público HTTPS correcto y con raíz `/` antes de probar Auth PKCE en previews no locales. Ninguna variable de producción se ha leído ni modificado.
- Siguen pendientes: CI real con logs, PGlite, concurrencia PostgreSQL independiente, typecheck/build completos, Auth E2E; ningún merge ni cambio en QA/producción/otros frentes. **NO terminado.**

### Ciclo — endurecimiento del callback de invitaciones OTP y corrección de prueba heredada (2026-10-16)

- Detectado en `app/auth/invite/route.ts` un fallback no confiable: `new URL(..., process.env.NEXT_PUBLIC_APP_URL ?? req.url)` permitía seleccionar el host de la solicitud cuando faltaba `NEXT_PUBLIC_APP_URL`. También se aceptaban parámetros duplicados de enlace. El callback está limitado a sandbox; la corrección no cambia la activación de producción.
- Implementado `lib/identity-access/invitation-callback-response.mjs` con archivo de tipos `.d.mts`. Deriva el destino de la política canónica **ya comprobada** por `signupCallbackResponse`: origen HTTPS explícito en dominios remotos, o HTTP(S) solo en localhost/127.0.0.1/[::1] cuando falta la variable. Enlaces externos sin origen canónico: **503 sin Location**.
- El callback verifica antes del `verifyOtp` que haya un único `invitation_id`, un único `token_hash`, UUID válido y token acotado con caracteres seguros; rechaza códigos de acceso/refresh y parámetros de error inyectados. La validación del destino sucede **antes de consumir el token OTP**.
- Tras la validación, los resultados son solamente `/teams/join?id=<uuid>` para OTP válido o `/teams?result=invite_failed` ante rechazo o indisponibilidad, sin añadir hash OTP, tokens ni detalles internos a la URL de redirección. Se preservan cabeceras de privacidad. No hay cambio en el contrato `POST /api/teams/accept`.
- Se corrigió `tests/signup-confirmation-secure.test.mjs`, que seguía esperando equivocadamente el antiguo fallback remoto eliminado en `c54522d8`; ahora requiere 503 sin URL canónica y conserva excepción local de desarrollo.
- **Evidencia local ejecutada:** `NODE_PATH=$(npm root -g) node --test tests/*.test.mjs` desde el subconjunto materializado en `/mnt/data/garciloga-identity` → **36 PASS / 0 FAIL**. Incluye **7 pruebas nuevas** del callback de invitaciones, 6 de confirmación PKCE con la expectativa corregida y las 23 existentes locales. Parser TypeScript de la nueva ruta transpila sin diagnósticos. Los hashes Git de los 5 archivos de código/pruebas se compararon con los blobs subidos a GitHub.
- **Bloqueo CI observado, no diagnosticado:** las ejecuciones `38950585553` y `38951027880` finalizaron como `failure` aproximadamente cuatro segundos después del arranque, con `steps=null` y sin logs descargables (`BlobNotFound`). No hay evidencia de fallo en una etapa particular ni de ejecución de PGlite/typecheck/build. Evitar afirmar que el build se validó; consultar permisos de runner/Actions/billing desde UI administradora antes de atribuir causa.
- Sigue pendiente integración real de Supabase OTP/SMTP, ejecución completa CI, base PostgreSQL aislada y pruebas concurrentes de invitaciones. No se alteraron `main`, producción, Supabase QA compartido, PR #76, Zona de abordaje ni otros frentes. **No terminado**.
