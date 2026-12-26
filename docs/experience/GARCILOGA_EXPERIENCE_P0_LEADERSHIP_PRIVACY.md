# P0 Garciloga Experience · Liderazgo multinivel y tarjetas entre compañeros

Issue #281 · PR #282 · rama `feat/garciloga-experience-p0-pc-android`.
Sin despliegue, merge o SQL remoto.

## Matriz funcional

- Todos, incluidos owner/admin/manager/supervisor: **Mi avance** independiente de otros permisos. Un líder puede ser subordinado de otro y también liderar personas/equipos.
- Owner y admin de organización: vista de toda su organización RLS-autorizada; avance propio separado de los agregados; puede activar/desactivar tarjetas por equipo.
- Manager/Team Leader o supervisor con reportes: **reportes directos** e **indirectos** si pertenecen a su alcance visible; acceso delegado solo con `organization_team_grants.can_view`. Compartir un equipo de líderes NO concede por sí mismo visibilidad gerencial de los compañeros. Managers/supervisores pueden activar tarjetas solo en equipos explícitamente delegados o donde son miembros con un subordinado directo.
- Empleado del equipo: sin controles de gestión; solo tarjetas de colegas del mismo equipo si admin/líder autorizado activó ese equipo. Su propia ruta no cambia. Tarjetas sin detalle, nombre ni enlaces al árbol.
- Grupo de líderes: quien reporta al líder superior sigue mostrando su avance en la jerarquía superior; conserva su dashboard individual y sus propios subordinados en su sesión, sin exponer datos de otros líderes por mera membresía compartida.

## Contrato de tarjetas compartidas (default OFF)
`organization_teams.peer_progress_visible=false` inicialmente.
RPC `team_peer_progress(org,team)` requiere:
1. sesión auth.uid y perfil activo/no eliminado;
2. organización activa, membresía activa del observador **en ese equipo exacto**;
3. opción encendida para ese equipo;
4. integrantes destinatarios activos y no eliminados, del mismo equipo y organización; excluye al observador;
5. salida exclusivamente `user_id`, `progress_percent` y `has_photo`.

`progress_percent` = actividades asignadas únicas y completadas / actividades asignadas únicas de la misma organización, redondeado. Sin asignaciones = **—** (no cero). No equivale a competencia, desempeño laboral, calificación, certificación ni avance de Prisma.

El endpoint de foto exige nuevamente la misma RPC y verifica que el destinatario tiene foto; el binario se lee del bucket privado después de autorizarlo. `Cache-Control: private, no-store` y ningún URL público de storage. La UI presenta **solo foto/ícono de ausencia y porcentaje**, sin nombres, enlaces, árbol, decisiones, respuestas, comentarios, resultados de examen, evidencia o pasaporte.

Una foto permite reconocer a la persona; el propietario debe actualizar el aviso de privacidad aplicable al uso empresarial. Desactivar el ajuste detiene futuras lecturas desde el servidor.

## Código
- `lib/leadership-progress.ts` y `lib/leader-dashboard-server.ts`: jerarquía y agregados sobre datos autorizados, sin generar permisos.
- `app/components/experience/leadership-dashboard.tsx`: personal/directos/indirectos/por grupo.
- `lib/team-peer-visibility-server.ts` y `team-peer-visibility-control.tsx`: equipo permitido y control.
- `app/components/experience/peer-progress-section.tsx`: Inicio personal con tarjetas minimalistas.
- `app/api/teams/peer-progress/**`: lectura segura, escritura autorizada, y foto privada.
- `supabase/migrations/20261028190000_team_peer_progress_visibility.sql`: **BORRADOR**; migración NO aplicada; normalizar con CLI oficial y probar contra Postgres desechable antes de liberarla.

## Pruebas y limitaciones verificadas
- `node --experimental-strip-types --test leadership-progress.test.mjs`: **4/4 PASS** en runtime local con una copia del núcleo puro.
- Lectura cruzada de 12 archivos y 14/14 contratos estáticos PASS.
- `tests/team-peer-progress-privacy.test.mjs` creado, **aún no ejecutado en un checkout completo**.
- **No verificado:** migración SQL real, funciones security-definer en PostgreSQL, RLS de foto/miembros en sesión multirol, typecheck total, compilación Next, interacción real PC/Android y compatibilidad de firma APK.

### Casos críticos para la validación de Postgres
1. Apagado: empleado A pide tarjetas del equipo; 0 filas, foto 404.
2. Encendido por admin; empleado B del mismo equipo ve únicamente foto+porcentaje de A; otro equipo no ve nada.
3. No miembro de equipo y usuario anon: RPC sin filas y foto 404.
4. Manager con equipo de líderes pero sin subordinados ni grant: no puede activar; la membresía no concede vista de otros líderes.
5. Manager miembro con reportes directos o grant explícito: activa solo ese equipo; supervisado también reporta a superior.
6. Quitar membresía, desactivar equipo, eliminar cuenta o cerrar sesión revoca acceso en la siguiente lectura.
7. Sin asignaciones: no mostrar 0%; errores de base no convertirse en resultados falsos.
8. Foto no existente: ícono de ausencia. Nunca usar el endpoint de foto personal de terceros.

## Control de publicación
QA/E2E completos no son exigencia de entrada a Sala, **pero no publicar visibilidad de datos entre compañeros sin validar controles de autorización y consentimiento/aviso de privacidad**. PR #282 permanece DRAFT, sin fusionar a #267 ni main y sin tocar Supabase remoto/Stripe/producción.

## Ejecución real 28-oct-2026 · entorno de pruebas, no producción

### Supabase QA
- Proyecto `garciloga-qa` (ref `lfbviwinvgcydgcpfezp`). Migración aplicada correctamente con nombre `garciloga_experience_team_peer_progress_visibility`, versión `20261028105117`.
- Lectura después de aplicar: columnas `peer_progress_visible` (NOT NULL, DEFAULT FALSE), `peer_progress_changed_by`, `peer_progress_changed_at` presentes. Ambas funciones registradas, configuración `search_path=''`, ejecución `authenticated=true`, `anon=false`. Lectura sin sesión: cero filas.
- Prueba transaccional SQL sobre un equipo temporal de QA: **PASS sin errores** para apagado inicial, activación por owner, lectura por compañero del mismo equipo, ausencia de acceso de otro equipo, denegación de cambio por tercero y revocación al desactivar.
- Ejecución contenida en `BEGIN`/ `ROLLBACK`; comprobación independiente posterior: **0 equipos de QA** (los registros de prueba no persistieron).
- Esta prueba es de contrato SQL con JWT simulado desde el propio Postgres. No sustituye pruebas HTTP con sesiones reales ni auditoría de RLS sobre todos los perfiles.

### Advertencias de seguridad abiertas
- Supabase Security Advisor informó **2 advertencias `authenticated_security_definer_function_executable`** en las dos funciones RPC. El acceso `authenticated` es deliberado y cada función valida autorización, pero su combinación con `SECURITY DEFINER` requiere revisión de seguridad y prueba de acceso real antes de activar la función públicamente.
- Guía del asesor: https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- Mantener este punto como bloqueo de publicación; no suprimir, no dar por aprobado implícitamente.

### Preparación de compilación
- Script sin GitHub Actions: `node scripts/garciloga-experience-p0-build.mjs`, opcional `--web-only` o `--android-only`.
- Ejecuta contratos Node, TypeScript y `next build`; Android `testDebugUnitTest` y `assembleDebug`, emite `reports/experience-p0/build-report.json` y SHA256 de APK debug, sin copiar binarios a carpeta pública.
- `lib/leadership-progress.ts` original de rama: comprobación `tsc --noEmit --strict` **PASS** en entorno local aislado y las cuatro pruebas de jerarquía **4/4 PASS**, verificada huella git de fichero original.
- **NO ejecutados aún** el typecheck completo, `next build`, Gradle, APK ni tests HTTP: el entorno local de este chat no puede clonar el repositorio privado (DNS bloqueado), no dispone del checkout completo ni SDK Android. No hay nuevo APK válido para distribuir.
- CI de GitHub no reporta ejecuciones asociadas al HEAD del PR #282; no confundir con PASS.

### Política
No aplicar migración en proyecto `codezero` de producción, no fusionar #282, no hacer deploy de Vercel ni reemplazar la APK 1.3.0 sin autorización de publicación. Los controles de privacidad y firma nativa son puertas de salida aunque QA/E2E integrales no sean requisito de Sala.
