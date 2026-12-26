# Cursos propios por empresa — primera entrega (1 de noviembre de 2026)

## Alcance implementado en rama de desarrollo
- Catálogo privado por organización, separado de cursos oficiales de Garciloga.
- `owner`, `admin`, `manager` y `supervisor` pueden crear borradores; un autor solo puede editar su propio borrador.
- Cada curso incluye título, objetivo, hasta 12 lecciones con texto, minutos y enlace HTTPS opcional a recursos externos (por ejemplo, video corporativo).
- Flujo `draft → in_review → published` o `changes_requested → draft`. Solo `owner/admin` de la misma empresa puede aprobar/publicar y debe ser distinto del autor.
- Managers y supervisores pueden asignar un curso publicado a colaboradores que están autorizados a gestionar; también pueden incluir equipos completos y una fecha objetivo.
- Cada empleado asignado puede ver lecciones, marcar/desmarcar lectura y ver su propio avance.
- El responsable ve conteos de lectura de sus colaboradores autorizados y puede retirar asignaciones; retirar no destruye historial de lectura.
- Escrituras a través de rutas autenticadas con comprobación de origen, rate limit, validación del contenido y RPC con comprobaciones de organización y rol en SQL.
- Tablas sin acceso directo `anon` ni `authenticated`; RLS habilitado y acceso exclusivo de `service_role` en backend.

## Activación
Se entrega **desactivado por defecto**. Requiere:
1. Revisar y aplicar la migración `supabase/migrations/20261101230000_company_course_publishing.sql` **solo en Supabase QA** y confirmar su historial.
2. Configurar `GARCILOGA_COMPANY_COURSES=1` únicamente en Vercel Preview asociado a Supabase QA (además de los flags de Workspace existentes).
3. Abrir `/teams/<organizationId>/academy` → **Cursos de la empresa**.
4. Confirmar E2E con usuarios QA; solo después considerar producción. No activar sobre producción por el mero merge.

## Pruebas de aceptación exigidas
1. Manager A crea y edita un borrador; otro manager y un learner no pueden verlo ni modificarlo.
2. Manager A envía a revisión; el contenido queda bloqueado y el autor no puede autoaprobarse (también si es admin).
3. Admin B, miembro activo de la misma organización, rechaza con nota o aprueba/publica; admin de otra organización recibe denegación.
4. Manager A intenta asignar a integrantes de otro equipo/no gestionables y falla toda la operación atómicamente; asigna a sus colaboradores autorizados.
5. Reasignar no duplica; fecha límite nueva más tardía no sobrescribe la anterior; revocar mantiene historial.
6. Learner asignado abre su curso y marca lecciones; learner no asignado y empleado de otra organización no acceden a lecciones.
7. Progreso solo incluye las lecciones marcadas, no certifica ni emite calificaciones; los responsables solo ven destinatarios autorizados.
8. Pruebas responsivas PC y Android, claro/oscuro, navegación, errores y doble envío.
9. Probar regresión de editor interno Garciloga, cursos publicados globales y academia privada preexistente.

## Fuera de esta primera entrega
- Carga de archivos binarios y alojamiento/streaming de videos; por ahora se enlazan recursos HTTPS externos.
- Evaluaciones calificadas, exámenes, certificados automáticos, IA de creación y versionado de cursos publicados.
- Activación de producción, precios/seats y comercio de cursos.

## Estado de verificación
La migración se ejecutó dentro de una transacción con `ROLLBACK` en Supabase QA; consulta posterior confirmó **0 tablas creadas**. Esto valida el DDL de forma no persistente, no reemplaza una prueba real de alta/asignación/lectura.
