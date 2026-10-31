# Suite de desarrollo integral · 10 módulos · V1 de integración segura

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
