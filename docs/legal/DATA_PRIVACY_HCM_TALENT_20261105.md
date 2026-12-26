# Garciloga · Protección de datos laborales y expedientes Talent
**Fecha:** 2026-11-05 · **Rama:** feat/legal-trust-p0-20261105 · **Estado:** desarrollo propuesto; no desplegado.

## Ampliación: minimización de ausencias (2026-11-05)
- **Business Operations · Coverage:** se retiró el campo de nota libre del formulario, la lectura SQL y el renderizado. El servidor ignora la clave `note` que envíe un cliente antiguo. Se conservan las fechas, el tipo operativo y los permisos de las acciones.
- **Garciloga Free · Time Off:** las solicitudes básicas guardan `p_note:''` y ya no ofrecen un campo de motivo ni muestran a propietarios comentarios históricos. La consulta de solicitudes elimina la columna `note` de la proyección. Los comentarios de jornada de `Clock In` son independientes y se mantienen sin cambios.
- **Cobertura:** `lib/business-operations/queries.ts` y el CSV de continuidad ya utilizan únicamente fechas de ausencia, no narrativas.
- **Regresión obligatoria:** `tests/hcm-leave-minimization-20261105.test.mjs` verifica que no se consulten, almacenen ni expongan notas libres en los dos formularios; el script `test:legal-trust` se ejecuta antes de `next build`.

### Riesgo residual y corrección pendiente en BD
- Los registros antiguos de `business_ops_absences.note` y `free_time_off_requests.note` permanecen en la BD, sin eliminación automática. No declaramos cerrada su conservación ni borrado.
- En Supabase producción, la política de lectura `absence_read` permite a líderes autorizados leer las filas de ausencias de su organización. Las políticas RLS son por **fila**, no por columna. El hecho de ocultar las notas desde la interfaz **no revoca** una posible capacidad de leerlas mediante API directa.
- Se requiere diseñar en QA una restricción por columna o una migración segregando notas heredadas, con inventario de los consumidores de la tabla, revisión legal de conservación y verificación de que calendarios/reportes sigan funcionando. **No aplicar REVOKE/DROP o borrados directamente a producción sin esa conciliación.**
- No se cargan justificantes médicos ni diagnósticos en Coverage/Free Time Off. El canal privado de RR. HH. requiere controles independientes aún pendientes.

### Endurecimiento adicional en QA — 2026-11-05
- Se aplicó a `garciloga-qa` la migración versionada `20261105091139_business_ops_absences_note_least_privilege_20261105`.
- La tabla conserva RLS por organización/usuario. Para `authenticated` se retiraron los permisos de columna `note` en `SELECT`, `INSERT` y `UPDATE`, manteniendo permisos explícitos para las columnas operativas, así como el derecho de eliminación ya existente bajo RLS.
- Resultado QA comprobado por `has_column_privilege`: `read_notes=false`, `insert_notes=false`, `update_notes=false`; `read_user=true`, `insert_dates=true`, `delete_allowed=true`.
- El contexto administrativo conserva la capacidad de gestionar legalmente notas heredadas. No se ha borrado ningún historial.
- Se actualizó `scripts/business-ops-db-check.mjs` para que el ensayo de cobertura use solo las columnas permitidas.
- **No se ha aplicado esta migración a producción.** La aplicación publicada todavía puede solicitar `note`. La secuencia correcta es fusionar y desplegar la nueva versión de la aplicación tras sus revisiones, comprobar Coverage/Time Off y después restringir `business_ops_absences.note` en producción. Ejecutar la migración antes de corregir consumidores podría romper el módulo.
- Quedan pendientes pruebas de usuarios reales/fixtures en QA y revisión de conservación y acceso histórico de RR. HH.

## Principios de diseño
1. **Aislamiento de organizaciones**: jamás resolver el acceso a un CV por un UUID aislado. La clave de autorización efectiva incluye organización, identidad autenticada, candidato y recurso.
2. **Mínima exposición**: una pantalla pública no puede contener expedientes, detalles de incapacidad, diagnósticos, teléfonos o CV. No enviar información personal en logs o telemetría.
3. **Acceso por finalidad**: propietario, administración/RR. HH., líder, empleado y candidato deben ver únicamente información necesaria para su función. El rol en la interfaz no sustituye la comprobación del servidor y RLS.
4. **Revocación y retención**: la revocación impide nuevas divulgaciones cuando corresponda; no promete borrar copias ya exportadas ni registros protegidos por obligaciones legales.
5. **Seguridad por defecto**: buckets privados, enlaces efímeros solo tras autorización, no logs de documentos, no lectura de datos de otros empleados con service role.

## Controles implementados en esta entrega

| Riesgo | Control concreto | Archivos |
| --- | --- | --- |
| CV de otra empresa/usuario descargado mediante metadatos o path alterado | Se exige ruta exacta `organizationId/userId/uuid.pdf`, además de la consulta filtrada por `organization_id`, `candidate_id` y `id`; el descargable sigue privado | `lib/talent/candidate/private-document-policy.ts`, `app/api/talent/candidate/[organizationId]/route.ts` |
| Borrado de documento ajeno por identificador cruzado | Comprobar ruta propia antes de tocar Storage y añadir `candidate_id` al filtro de borrado de metadatos | `app/api/talent/candidate/[organizationId]/route.ts` |
| Vinculación de archivo externo a entrega de candidato | Validar la pertenencia de `document_path` al candidato autenticado antes de guardarlo como evidencia | Misma API de candidato |
| Invitación de evaluación asociada a otra empresa | La consulta de cuenta exige tanto `id=request.account_id` como `owner_user_id=invite.owner_user_id` | `app/api/talent/on-demand/evaluations/candidate/route.ts` |
| Ejercicio privado accesible después de revocar o declinar | Ocultar `prompt` y `rubric` si la invitación ya no permite aceptar o carece de consentimiento vigente | Misma API de evaluación |
| Notas de ausencia de otros empleados recuperadas por un cliente con service role | Filtrar en la base por `user_id` desde la consulta cuando no es propietario, manteniendo filtro de `organization_id` | `lib/free-time-server.ts` |
| Regresión de permisos por mantenimiento futuro | Pruebas del contrato de rutas e invariantes de lectura/borrado | `tests/talent-sensitive-privacy-boundary-20261105.test.mjs` |

## Evidencia de infraestructura (solo metadatos, sin leer expedientes)
- Proyecto Supabase `codezero`: el bucket `talent-candidate-private` figura con `public=false`.
- Existen políticas `talent_candidate_storage_read`, `talent_candidate_storage_insert` y `talent_candidate_storage_delete` que restringen al bucket privado y a rutas relacionadas con la cuenta autenticada.
- `talent_candidate_documents` presenta políticas de lectura, inserción y eliminación basadas en `talent_private.portal_owns(organization_id, candidate_id)`; la inserción exige ruta con organización y actor.
- Estas evidencias **no equivalen a una prueba de acceso en vivo con dos empresas ni avalan el resto de tablas Talent y HCM**.

## Matriz por tipo de dato
| Datos | Sensibilidad | A quién debe exponerse | Pendiente obligatorio |
| --- | --- | --- | --- |
| CV, certificados, portafolio | Personal / privado | Candidato, personal autorizado de la misma organización, cliente externo solo con consentimiento efectivo y alcance específico | Revisar exportaciones, expiración y autorización de cada descarga |
| Entrevistas, evaluaciones y scorecards | Personal / laboral | Participantes autorizados por expediente | Separar deliberación interna y datos compartibles, registrar revisión humana |
| Incapacidades y justificantes médicos | Potencialmente sensibles | Titular y RR. HH. estrictamente autorizado | Inventariar contenido real, finalidad/base aplicable, controles de archivo y caducidad; evitar diagnósticos en vistas de líderes |
| Ausencias y vacaciones | Laboral | Empleado, responsables necesarios según jerarquía y función | Auditar RLS para cada flujo, reportes y exportaciones; retirar notas no necesarias |
| Registro de asistencia, geolocalización y biometría | Laboral / puede ser sensible | Titular y personal con función legítima | Revisar necesidad, base jurídica, permisos por país, retención y canal de oposición |
| Solicitudes ARCO, revocaciones, reclamaciones | Confidencial | Titular y personal de privacidad autorizado | Separar cola confidencial de soporte general y verificar identidad fuera de tickets sin anexos |

## Trabajo pendiente antes de activación comercial
- Aislamiento autenticado de **dos organizaciones distintas y dos empleados** para GET, download, upload, delete, exportación y revocación de consentimientos. No afirmar PASS E2E aún.
- Auditoría de `business_ops_absences` y otras tablas de incapacidad: acceso a notas, adjuntos, permisos de supervisor y anonimización.
- Separar la revisión de datos médicos de la cadena de supervisión laboral; el administrador general no debe obtener datos clínicos automáticamente por su rol.
- Diseño de ciclo de vida para CV, postulaciones y expedientes; supresión bajo solicitud y prohibición de borrar registros financieros obligatorios indiscriminadamente.
- Analizar permisos de `talent05_documents` y descarga de adjuntos base64, exportaciones Talent Network, documentos de onboarding y archivo personal.
- Pruebas de RLS y Storage en QA, análisis de políticas de consentimiento, verificación con asesoría legal mexicana y locales extranjeros aplicables.
- Establecer un proceso seguro para archivos heredados que no sigan el patrón de ruta propio: migración autorizada antes de habilitar la política. No habilitar excepciones genéricas de path.
- Resolver CI actual y validar compilación de los nuevos cambios antes de merge.

**Sin SQL aplicado, sin datos reales leídos o eliminados y sin activar flags ni cobros.**
