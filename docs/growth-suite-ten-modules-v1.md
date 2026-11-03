# Suite de desarrollo integral · 10 módulos · V1 de integración segura

> Actualización de contexto · 2 de noviembre de 2026: este documento registra varias fases. La tabla V1 siguiente no reemplaza el catálogo ejecutable lib/growth-suite/catalog.ts ni las ampliaciones descritas más adelante. El estado de cada acceso se calcula con el contexto real de cuenta y organización. Consultar [inventario actual](platform/PLATFORM_OVERVIEW_20261102.md).

## Alcance real
Se prioriza **reutilizar** los sistemas empresariales y profesionales ya presentes. La vista `/suite-desarrollo` integra diez accesos con comprobaciones de organización y rol, en cuatro idiomas y con indicación explícita cuando el sistema está deshabilitado. No declara completadas prestaciones que todavía no existen.

| # | Concepto solicitado | Implementación de esta entrega | Persistencia nueva |
|---|---|---|---|
| 1 | GrowthPlan 90 días | **Nuevo** `/plan-90`: plan sugerido de 30/60/90 días usando la matriz canónica de evidencias revisadas. | No; propuesta regenerable por sesión |
| 2 | Academia Corporativa | Integra `/teams/[org]/academy` con recursos, branding y edición empresarial ya existentes. | Reutiliza organización y academia |
| 3 | Conversation Lab | Integra `/detroid/conversaciones`: simulaciones causalmente encadenadas, guardadas solo cuando está autorizado. | Reutiliza Prisma |
| 4 | MentorMatch | Integra `/teams/[org]/feedback`: mentorías internas con consentimiento mutuo. **Emparejamiento automático no implementado.** | Reutiliza pares |
| 5 | Onboarding Empresarial | Integra hitos auditables 30/60/90 del equipo y la ruta personal existente. | Reutiliza onboarding |
| 6 | One-on-One | **Nueva** `/one-on-one`: plantilla de cuatro puntos que permanece en memoria de la pestaña y solo se copia voluntariamente. Vincula al feedback empresarial. **No crea reuniones en calendario ni guarda minutas.** | No |
| 7 | Learning ROI | Integra `/teams/[org]/impact`: estudios con línea base, comparación y límites de causalidad; owner/admin. | Reutiliza estudios |
| 8 | ProjectProof | **Nueva** `/project-proof`: vista privada de entregables/proyectos personales ya aprobados; enlaces al portafolio voluntario. **No certifica proyectos de empresa.** | No |
| 9 | Training Campaigns | **Nueva** `/teams/[org]/training-campaigns`: agrupación de asignaciones de cursos existentes por curso/mes, plazos, lecciones y vencimientos. **No envía correos ni campañas automáticas.** | No |
| 10 | Career Mobility | Integra `/growth/mobility`: comparación de roles internos, perfiles y evidencias propias, con celdas pequeñas ocultas. | Reutiliza movilidad |

## Seguridad
- `accountNavigation()` + perfil activo para nuevas pantallas individuales. No se confía en organization_id arbitrario: los enlaces de la suite solo se generan con UUID de una membresía activa.
- Para campañas, `courseAssignmentContext(org)` revalida los permisos de manager y el conjunto visible de usuarios; los datos agregados no contienen nombres ni IDs de personas.
- Para proyectos, `personalPortfolioData(account.user.id)` conserva la política de evidencia personal aprobada; no modifica `public_portfolios`.
- Para el plan personal, `trainingPerson(account.user.id,org)` usa el lector canónico RLS de evidencias y perfil; un nivel con menos de 3 evidencias **no se trata como debilidad**, y un objetivo sugerido no se marca automáticamente como cumplido.
- Las notas One-on-One no se envían al servidor, no usan localStorage ni se registran en la aplicación: el usuario copia el texto por decisión propia.
- Los flujos administrativos existentes conservan sus propios guardas y flags. No hay nuevas migraciones, Stripe, pagos, llamadas de IA ni notificaciones automáticas.

## Validación y límites
- `tests/growth-suite-ten-modules.test.mjs` como gate de prebuild, con perfiles, localizaciones, delimitación de evidencia, campañas y autorización.
- Preview Vercel + TypeScript para esta entrega; no se considera production-ready sin validación de un usuario real con sus permisos.
- E2E y GitHub Actions permanecen omitidas por decisión previa del propietario; NO se reportan como PASS.
- **Desarrollo futuro** aún necesario para completar totalmente los diez conceptos: plan 90 días persistente y editable con aceptación humana; emparejamiento interno inteligente consensuado; agenda/actas de 1:1 persistidas con ACL; proyectos empresariales vinculados a validadores; campañas programadas de mensajes; evaluaciones operacionales de impacto antes de autorizar marketing.
- El PR queda en **Zona de abordaje**, no desplegado en producción automáticamente.

## Ampliación de funciones acordadas (31 oct 2026)
El PR permaneció en **DRAFT** porque la V1 inicial NO completaba el alcance de los diez módulos. Este incremento implementa:

- **GrowthPlan: persistencia y consentimiento**. Se añade `/teams/[organizationId]/growth-plan` para que el líder, dentro de sus personas autorizadas, proponga 1 a 3 objetivos con brecha **medida** (>=3 evidencias independientes) y una actividad tipo entregable del catálogo vigente. `/plan-90` muestra los planes guardados en `learning_development_plans` y permite al titular **aceptar o comentar** con revisión optimista, usando `propose_learning_development_plan` y `respond_learning_development_plan` ya presentes en la base. No supone que una propuesta está aceptada hasta que la persona lo confirma.
- **Efecto colateral importante**: el RPC de propuesta existente **asigna inmediatamente prácticas de refuerzo** al colaborador. La interfaz y la API obligan a confirmar ese efecto antes de enviar. Aceptar el plan y recibir prácticas son dos estados distintos.
- **One-on-One: feedback registrado**. `/one-on-one` mantiene la agenda local de preparación y añade solicitud 180° a través de `/api/teams/feedback`, respetando manager asignado, consentimiento, ventana de respuesta y privacidad de feedback ya existentes. No agenda videollamada ni conserva una minuta bilateral de reunión.
- **ProjectProof: revisión corporativa real**. `/teams/[organizationId]/project-proof` consulta `learning_project_review_runs` únicamente para miembros visibles desde `organizationView`, con estado de revisión y evidencia final aprobada, sin comentarios privados. Ofrece acceso a los flujos de revisión humana ya existentes.

**Aún sin completar del alcance avanzado**: Matching automático y voluntario MentorMatch; agenda y minutas bilaterales persistentes en One-on-One; automatización de campañas y avisos programados con políticas anti-spam; entrega/asignación propia de proyectos de trabajo corporativos; objetivos GrowthPlan libremente editables, replanificables y firmados por ambas partes; evaluación end-to-end de cada módulo con usuarios de distintos roles. Algunas funciones de Academia, Conversation Lab, Onboarding, ROI y Career Mobility son reutilizadas, no desarrolladas nuevamente, y requieren todavía revisión de aceptación frente al alcance original.

Ningún cambio de esquema ni ejecución SQL productiva en este incremento: se usan tablas, RLS y RPC ya existentes. Ninguna asignación ni notificación se ejecutó contra usuarios reales durante el desarrollo. No fusionar a producción por el estado READY de una preview.

## Avance de desarrollo V2 — funciones avanzadas aisladas

**Fecha de corte: 31/10/2026. El PR continúa DRAFT, no integrar ni desplegar.**

### Nuevos flujos que requieren una migración aún no aplicada
- `20261103150000_growth_suite_advanced_workflows.sql` prepara cuatro tablas: `suite_mentor_preferences`, `suite_one_on_ones`, `suite_enterprise_projects` y `suite_training_campaigns`. Cada tabla activa RLS; las tres tablas de trabajo/reuniones/campañas solo permiten escrituras por API validada; el directorio de mentores es voluntario y las preferencias pertenecen a cada usuario.
- `CODEZERO_GROWTH_ADVANCED=1` es obligatorio para habilitar rutas y backend. **No encender** hasta que el esquema haya sido validado en QA, probado el aislamiento multiempresa y aprobado el despliegue productivo.
- **MentorMatch**: preferencia por temas e idioma, consentimiento de aparición explícito, retirada voluntaria, recomendaciones deterministas entre colegas autorizados de una misma empresa; propuesta de mentoría utiliza el RPC existente de doble aceptación. No califica ni perfila empleados.
- **One-on-One bilateral**: agendar propuesta, aceptar la invitación, escribir acuerdos como responsable, aprobar el acuerdo como empleado para cerrar, cancelar, historial visible solo a los participantes activos y protección de concurrencia `revision`.
- **ProjectProof corporativo**: líder autorizado asigna un proyecto con criterios y plazo, empleado entrega evidencia, responsable aprueba o solicita cambios. No transforma automáticamente la revisión en certificación ni hace pública la evidencia.
- **Training Campaigns**: programa notificaciones **internas** únicamente para personas con el curso efectivamente asignado. Worker autenticado con `CRON_SECRET` ejecuta diariamente 12:15 UTC, revalida membresía y asignación antes de avisar, deduplica por campaña y usuario, conserva preferencias de notificación y permite cancelar antes de envío. **No implementa envío automático de email**; requiere consentimiento de comunicación/canal SMTP verificado y un flujo de bajas antes de implementarlo.

### Pendientes para declarar los diez completos
QA aplicando la migración y verificando RLS con distintos usuarios y organizaciones; E2E de los nuevos formularios; edición bilateral de GrowthPlan con historial y revisiones firmadas; pruebas end-to-end de Academia, Conversation Lab, Onboarding, Learning ROI y Career Mobility con evidencias auténticas; correo programado sujeto a consentimiento del destinatario y proveedor autenticado. **No afirmar cierre del alcance sin estas evidencias.**

## Integración avanzada: pruebas en QA y alcance actualizado (31/10/2026)

### Funciones nuevas verificadas en código, sin despliegue productivo
- **GrowthPlan 90 días** ahora tiene propuestas persistidas con aceptación/comentarios y trece registros semanales privados (`suite_growth_checkins`), texto y próximos pasos; cada registro solo se comparte con la jefatura mediante consentimiento explícito. `/plan-90` guarda con el usuario y `/teams/[organizationId]/growth-plan` lee únicamente los registros que se compartieron.
- **Conversation Lab** agrega tres casos originales en cuatro idiomas: negociación de contrato, cliente molesto/escalamiento y conflicto de liderazgo; en total seis simulaciones en el motor causal de Prisma. No equivalen a certificaciones. Prueba de compilación real del catálogo integrada en `tests/growth-suite-conversations.test.mjs`.
- **MentorMatch**: perfil de intereses e idioma opcional y revocable, búsqueda interna autorizada, propuesta humana con aceptación bilateral existente.
- **One-on-One**: reuniones privadas con propuesta, confirmación por invitado, acuerdos escritos por responsable y cierre aceptado por empleado; guardas de versión, estado y línea de reporte.
- **ProjectProof**: asignación, entrega, feedback de revisión y aprobación interna de proyectos, sin publicación automática.
- **Training Campaigns**: programación UTC de avisos internos, revalidación de asignación/membresía al ejecutar, cancelación y correo opt-in mediante la infraestructura de `notification_email_outbox` existente. Envíos externos requieren `CODEZERO_GROWTH_CAMPAIGN_EMAIL_DISPATCH=1`, además de las banderas existentes de email y el modo del proveedor; todo permanece desactivado salvo aprobación explícita.

### Migraciones realmente aplicadas únicamente en Supabase QA
- `20261103150000_growth_suite_advanced_workflows.sql`: tablas base del conjunto avanzado con RLS.
- `20261103150100_growth_suite_advanced_permission_hardening.sql`: elimina privilegios heredados (`TRUNCATE`, `TRIGGER`, etc.) de roles públicos/autenticados. Verificado mediante `information_schema.table_privileges`, donde mentoría tiene SELECT/INSERT/UPDATE/DELETE bajo RLS y las demás tablas solo SELECT.
- `20261103150200_growth_suite_weekly_checkins.sql`: seguimiento semanal propio con compartición optativa.
- El QA carecía de los contratos de planes originalmente presentes en producción; se restauró en QA exclusivamente el fragmento de esquema/RPC del fichero histórico `20261008212753_learning_growth_and_notices.sql` (no las notificaciones ni el resto del SQL de esa migración).

### Evidencia QA realizada
- Las cuatro tablas avanzadas tuvieron lectura con rol autenticado simulado y autorización de la organización, dentro de una transacción con `ROLLBACK`: datos propios 1/1/1/1 y datos de otra empresa 0/0/0/0; no quedó ninguna fila de prueba.
- MentorMatch permitió insertar un perfil consentido con autenticación y RLS; el registro fue revertido.
- GrowthPlan semanal permitió escritura solo del titular y rechazó lectura cruzada entre organizaciones. Todas las escrituras de prueba se revirtieron.
- Asesor de seguridad de Supabase QA no reportó hallazgos en las nuevas tablas `suite_*` revisadas; persisten lints anteriores sin relación al conjunto.
- No se ejecutaron correos reales, nuevos pagos ni mutaciones en producción.

### Puertas que faltan para publicación y cierre completo
1. Build Preview final `READY` y pruebas de todas las nuevas conversaciones con motor canónico.
2. Pruebas E2E autenticadas de cada flujo sobre QA con perfiles owner, manager, learner y outsider, inclusive cambios concurrentes y revocaciones.
3. Revisión funcional integral de los motores existentes de Academia Corporativa, Onboarding, Learning ROI y Career Mobility (ya presentes, no reconstruidos), confirmando criterios originales con una empresa cliente.
4. Verificar cron real, cuotas de proveedor, salidas de correo, opt-out, fallos y recuperación antes de habilitar campañas.
5. Aplicar migraciones a producción solo con aprobación posterior, control de rollback y bandera avanzada inicial apagada.
6. Corregir las partes de GrowthPlan que dependan de edición/replanificación formal y de permisos bilingües antes de declararlo 100 %.
Estas puertas son necesarias para considerar los **diez módulos terminados y listos para Zona de abordaje**, no solo desarrollados.

## GrowthPlan: replanificación bilateral (31/10/2026)
- Migración nueva `20261103150300_growth_suite_plan_revisions.sql`: tabla `suite_growth_amendments`, RLS limitado a empleado/responsable autorizado, índice único de una propuesta pendiente por plan y dos RPC con `security invoker` restringidos a service role.
- El líder autorizado puede proponer nuevas metas basadas en evidencia vigente dentro de un plan previamente aceptado o comentado; no sustituye las metas antiguas mientras la propuesta permanece pendiente.
- El empleado puede **aceptar o pedir cambios**. Una aceptación actualiza las metas, el vencimiento, la revisión y el historial en una única transacción. La API revalida sesión, organización y destinatario antes de llamar al RPC.
- La replanificación **no asigna ejercicios automáticamente**, a diferencia del RPC original de primera propuesta.
- Un ajuste del plan no altera el inicio de sus 13 semanas: se toma la primera aceptación del empleado en el historial. Las notas semanales anteriores permanecen asociadas al plan.
- Aplicada y probada **solo en Supabase QA**. Una prueba de aceptación con participantes autorizados dentro de una transacción con `ROLLBACK` resultó en `plan_version=2`, `new_target=4`, `amendment_state=accepted`, `history_entries=1`. No quedaron datos de prueba.
- Se añade `tests/growth-suite-replans.test.mjs` al gate de prebuild, con controles de roles, transacciones y consentimiento.

**Alcance todavía sin validar**: todos los recorridos E2E autenticados, condiciones concurrentes adversas de los flujos nuevos, localización editorial detallada de todas las pantallas avanzadas y las integraciones existentes de Academia, Onboarding, Impacto y Movilidad. Se mantiene PR DRAFT y flags apagados; no usar estado de Preview como aceptación del producto completo.

## Continuación: MentorMatch y Training Campaigns (31/10/2026)

### MentorMatch — seguimiento real de la mentoría
- Nueva tabla `suite_mentoring_sessions` en `20261103150400_growth_suite_mentoring_sessions.sql` con RLS, revisiones y sin escritura directa del rol autenticado.
- Pantalla `/teams/[organizationId]/mentoring-sessions` (ES/EN/PT/FR): **proponer sesión → aceptar por la otra persona → mentor documenta acuerdos → aprendiz confirma los resultados y cierra**; cualquiera puede cancelar antes del cierre. Requiere `mentoring_pairs` aceptada por ambas partes, activa, y membresía vigente.
- API `/api/teams/mentoring-sessions`: autoriza pareja, empresa, los dos miembros, acción, estado y revisión; validación de fecha UTC de 1h a 90 días; limita textos y solicitudes. No emite certificados ni rankings.
- Migración `20261103150500_growth_suite_mentoring_read_access.sql` **corrige un bloqueo de acceso real**: `mentoring_pairs` no tenía una política SELECT para los participantes y la política anidada de sesiones no podía funcionar. Ahora SELECT de acuerdos solo para participantes activos. QA verificó sesión propia=1, otra empresa=0, todo dentro de ROLLBACK.
- El cron existente, protegido por `workerAuthorized` y `CODEZERO_GROWTH_ADVANCED`, agrega avisos internos de sesiones aceptadas de MentorMatch y One-on-One dentro de las siguientes 48h: reválida membresía, vínculo jerárquico o pareja consentida y `notify_in_app` deduplicado; **no envía emails de reuniones**. Requiere probar cron y cancelaciones en QA autenticado.

### Training Campaigns — reprogramación segura
- La misma persona que creó una campaña puede cambiar fechas de inicio/vencimiento **solo mientras no fue despachada**, con bloqueo optimista por `updated_at`, fechas UTC válidas y verificación de organización.
- La UI muestra formulario de reprogramación para cada campaña programada, con etiquetas ES/EN/PT/FR.
- `tests/growth-suite-mentoring-sessions.test.mjs` incluye transiciones, consentimiento, fechas, RLS, cron y validaciones de reprogramación.

### Estado de implementación y puesta en marcha
- Las migraciones nuevas se instalaron **solo en Supabase QA**; no se aplicaron en producción.
- No se enviaron recordatorios ni correos reales y no se crearon reuniones de clientes.
- `CODEZERO_GROWTH_ADVANCED` continúa desactivada; QA RLS y pruebas unitarias **no sustituyen pruebas E2E con usuarios reales**.
- La infraestructura de email de QA difiere de la de producción: **NO habilitar campañas de correo** hasta reconciliar y verificar proveedor, opt-in, reintentos y entregas.
- El PR #382 permanece DRAFT y fuera de producción hasta los gates documentados.

## Continuación funcional (31/10/2026): Academia, Onboarding, Learning ROI y Career Mobility

**Academia Corporativa**
- `suite_academy_read_progress` (migración `20261103150600_growth_suite_academy_read_progress.sql`) agrega lectura voluntaria por usuario, organización y material, sin emitir competencias, calificaciones ni certificados. RLS de escritura/lectura propia, membresía activa y academia publicada; sin `TRUNCATE` para autenticados.
- `POST /api/teams/academy/progress` valida sesión, origen, límites, membresía, academia publicada y audiencia/puesto del elemento antes de aceptar una marca; el estudiante puede retirar una marca. `/teams/[organizationId]/academy` muestra progreso únicamente sobre material visible en su organización, con etiquetas ES/EN/PT/FR.
- La academia compartida conserva editor, contenido y filtros por puesto preexistentes. Un registro `read_at` solo indica la acción voluntaria de la persona.

**Onboarding Empresarial**
- Nueva ruta `/teams/[organizationId]/my-onboarding`: evalúa exclusivamente al actor autenticado con `onboarding_state_v2(p_actor=id,p_user=id)`. Presenta hitos verificados, fases de 30/60/90 días y siguiente acción; no permite a empleados confirmar hitos manuales ni ver datos de colegas. Pantalla ES/EN/PT/FR.
- El catálogo de diez módulos enruta empleados al panel personal, y líderes a su tablero de onboarding existente. El líder conserva el control sobre confirmaciones y revocaciones auditadas.

**Learning ROI**
- `impactEvidenceChecks` verifica disponibilidad de línea base, periodo posterior, fuentes, tamaño mínimo de muestra y grupo de comparación; no inventa exactitud causal.
- `GET /api/teams/impact/report` exporta reporte CSV de promedios, tamaños de muestra, fuentes, metodología, ROI estimado y advertencias, solo para owner/admin **activos** de la organización. Revalida `organization_id` del estudio y evita respuesta cacheada. Los campos de texto CSV impiden ejecución de fórmulas; los valores numéricos negativos legítimos se conservan.
- El CSV no contiene registros individuales ni se presenta como auditoría financiera o prueba causal definitiva.

**Career Mobility**
- Migración `20261103150700_growth_suite_private_career_target.sql`: objetivo personal por usuario/empresa con RLS estricta del propietario, sin lectura por empleadores. No cambia el puesto, sueldo ni genera una solicitud laboral.
- `POST /api/growth/mobility-target` guarda o elimina interés únicamente para un puesto que existe entre miembros activos de esa empresa, con sesión, origen, validación de rol y rate limit.
- `/growth/mobility` muestra el objetivo guardado, los gaps comprobados del perfil existente y un formulario de edición ES/EN/PT/FR. Sin predicciones de contratación.

**QA y seguridad**
- Las dos migraciones se aplicaron **solo en Supabase QA**. Prueba transaccional autenticada con datos sintéticos de academia y carrera: titular vio `read_items=1` y `career_goals=1`; persona de otra empresa vio `0` en ambos. `ROLLBACK` confirmado y ningún registro de prueba conservado.
- Roles autenticados: Academia SELECT/INSERT/DELETE; Career SELECT/INSERT/UPDATE/DELETE, ambos bajo RLS. Asesor Supabase QA sin hallazgos asociados a las nuevas tablas.
- `tests/growth-suite-remaining-modules.test.mjs` cubre autorizaciones, límites, confidencialidad, integridad y protección contra fórmulas CSV; agregado a `prebuild`.

**Gates pendientes**
- Certificación E2E con sesiones reales de owner/admin, líder, empleado y usuario externo; cambios simultáneos de preferencias/avance; comprobación de UI PC/Android; pruebas de accesibilidad de formularios.
- Verificar en condiciones reales la apertura/revisión de materiales, la carga correcta de onboarding, los estudios históricos y sus exportaciones, y la persistencia de objetivos. Un `READY` de Vercel solo acredita compilación, **no** estos flujos.
- Aprobación explícita para aplicar migraciones a producción y encender `CODEZERO_GROWTH_ADVANCED`. No se debe fusionar el PR #382 ni publicar este lote antes de dichas verificaciones.

### Endurecimiento de acceso de la Academia (QA)
- Migración correctiva `20261103150800_growth_suite_academy_audience_guard.sql` aplicada exclusivamente a QA: la base de datos, además de la API, comprueba el puesto y la audiencia de cada material al registrar una lectura.
- Prueba RLS con empleado autenticado y dos materiales sintéticos: material permitido marcado correctamente (1 registro); intento de marcar contenido reservado a partners rechazado (estado `blocked`). Todo dentro de `ROLLBACK`, sin datos persistidos.
- Verificación adicional: `onboarding_state_v2(p_actor=id,p_user=id)` devolvió exactamente un registro de incorporación del propio usuario en el entorno QA de muestra.
- Primer Preview del desarrollo de los cuatro módulos `dpl_ASPFAcvaZ9c4MuoqwAkCahDP8miY` confirmado READY sobre SHA `0051e801038181b4d72e185367fd294f27b8898e`, con prebuild, Next.js y TypeScript. Se requiere una Preview nueva del SHA final tras los ajustes de seguridad.

## Continuación funcional: trazabilidad ProjectProof y Training Campaigns (31/10/2026)

**ProjectProof — historial persistente de revisiones**
- Migración nueva `20261103150900_growth_suite_project_history.sql` instalada **solo en Supabase QA**: columna `last_actor_id`, tabla `suite_enterprise_project_events` con RLS, y trigger transaccional `suite_project_audit`.
- Cada creación y cambio con nueva `revision` genera, en la misma transacción, un evento con actor autenticado por API, estado anterior/posterior y copia de la evidencia y revisión. El cliente autenticado solo puede consultar el historial de proyectos ya visibles bajo la política existente; no tiene permisos de modificación del historial.
- `/teams/[organizationId]/enterprise-projects` presenta la línea cronológica de revisiones y evidencias históricas en el proyecto propio o asignado por responsable autorizado.
- QA: creación → evidencia entregada → cambios solicitados produjeron **3 eventos ordenados**, con dos instantáneas de evidencia conservadas. Prueba RLS con usuario titular **1 fila visible** y usuario de otra empresa **0**. Ambas pruebas `ROLLBACK`; cero registros QA persistidos.

**Training Campaigns — resultados de procesamiento, no entrega**
- Migración `20261103151000_growth_suite_campaign_results.sql` instalada **solo en Supabase QA**: tabla `suite_training_campaign_results` con un evento por destinatario y campaña, RLS de responsable autorizado y escritura solo desde backend de servicio.
- El cron, bajo las condiciones de activación existentes, vuelve a verificar membresía y asignación del curso; registra `internal_created`, `not_created_or_suppressed`, `not_eligible` y si un correo fue **encolado**. No afirma entrega de correo ni lectura. Evita duplicar registros al reintentar.
- `/teams/[organizationId]/training-campaigns` enseña totales agregados del procesamiento (ES/EN/PT/FR), sin exponer datos nominales de destinatarios.
- QA: actor autorizado pudo consultar **1 fila**, otro usuario de distinta empresa **0**, y se efectuó `ROLLBACK`; tabla vacía después. Cero hallazgos específicos del asesor de seguridad para las dos tablas nuevas.
- `tests/growth-suite-project-campaign-trace.test.mjs` cubre contratos, confidencialidad y redacción honesta de estados; agregado a `prebuild`.

**Pendiente:** probar en Preview/QA los formularios autenticados con varias organizaciones y estados concurrentes; activar de forma controlada el cron y comprobar ejecución real con destinatarios de prueba; validar creación, supresión y opt-out de notificaciones. Correos reales siguen desactivados. Ninguna de estas capacidades autoriza fusionar PR #382 ni desplegar producción.

## Continuación del 31/10/2026: exclusión mutua y recuperación de campañas

- El despacho de Training Campaigns ya no obtiene campañas con una simple lectura `state=scheduled`: ahora invoca la función SQL `claim_suite_training_campaigns` con `FOR UPDATE SKIP LOCKED`, limitada a 15 campañas por lote.
- El estado `processing` identifica campañas reservadas y evita que una cancelación/reprogramación concurrente siga indicando éxito después de iniciar el despacho. Cada finalización compara `processing_started_at` como token de reserva; un worker con reserva anterior no puede dar por terminado un lote tomado por otro worker.
- Si el proceso se interrumpe, una campaña con reserva de más de 15 minutos puede reclamarse. Las claves preexistentes de `notify_in_app` y `notification_email_outbox` mantienen la deduplicación de avisos y encolados. Esta estrategia **no** equivale a prueba de entrega de correo ni elimina el posible intervalo de fallo de una operación externa.
- Migración: `supabase/migrations/20261103151100_growth_suite_campaign_claims.sql`. Aplicada **únicamente en Supabase QA** (`garciloga-qa`), no en producción.
- Verificación QA transaccional con `ROLLBACK`: primera reserva=1, segunda reserva inmediata=0, recuperación de reserva obsoleta=1, campaña cancelada reclamada=0. Filas sintéticas retenidas=0.
- Privilegios en QA: `authenticated` no ejecuta la función, `anon` no la ejecuta y `service_role` sí. El asesor de seguridad no arrojó nuevos hallazgos relacionados con la función o `suite_training_campaigns`; se mantienen avisos históricos de otras áreas.
- La regresión de fuente se agregó a `tests/growth-suite-project-campaign-trace.test.mjs`. La validación SQL en QA fue positiva; no afirmar que este cambio pasó por `node --test`, `npm run typecheck`, `npm run build` ni E2E hasta ejecutar cada uno en el nuevo SHA.
- **Puertas aún abiertas:** compilación del nuevo SHA, cron real con cuentas de QA y consentimientos/revocaciones, pruebas autenticadas de los diez módulos, y confirmación de notificaciones. La bandera avanzada y el despacho de email siguen apagados. PR #382 permanece DRAFT, sin fusión ni despliegue productivo.

