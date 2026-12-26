# Garciloga 360° · Bloque 2: Academia · corte 22/10/2026

**Estado:** desarrollo iniciado en rama aislada; NO liberado ni certificado E2E.
**Base:** main d2e580628ec5f942e81e5b9b1d3c2c900d24c45b.
**Rama:** feat/academic-microlearning-review-20261022.
**No modificar:** producción, Stripe Live, RLS, migraciones, APK ni Zona de abordaje #76.

## Inventario verificado para no duplicar funcionalidades

- Prácticas y muestras: lib/practice-learning.ts, lib/role-practice-cases.ts y /practice.
- Avance privado opcional por usuario: lib/practice-progress.ts y API de práctica.
- Simulaciones y replay: lib/simulation-replay.ts y simulador actual.
- Laboratorios: lib/tool-labs.ts, lib/tool-labs-advanced.ts, /tool-labs.
- Casos por puesto y revisión: /role-training/review, matriz y rúbricas existentes.
- Revisión editorial y borradores: /admin/curriculum/reviews, docs/curriculum-drafts.
- Ya existe persistencia de intentos de laboratorio; no equivale a historial de repetición
  espaciada de cada actividad. No crear segundas tablas sin reconciliación.

## Incremento 2.1 · Código incluido en esta rama

- Microlecciones de tres minutos para proceso/lógica, Python, SQL, APIs, seguridad
  y comunicación, cada una con ejemplo y pregunta de reflexión.
- Selección transparente por puesto y brechas de las muestras ya resueltas,
  con un enlace a la práctica existente.
- Se recomienda una muestra pendiente antes de un refuerzo, sin inferir aptitud.
- Los datos permanecen en el estado privado de práctica existente. Cero APIs,
  migraciones, correos, cuotas o costes nuevos.
- Pruebas unitarias de pertenencia al puesto, priorización, deduplicación, casos
  límite y ausencia de resultados de certificación.

**Limitaciones expresas:** las muestras actuales no tienen fecha/historial de
intentos individuales. Por eso este incremento es repaso orientativo, NO motor de
repetición espaciada ni aprendizaje adaptativo calibrado. La interfaz debe decirlo.

## Entregas siguientes, en orden de dependencia

| Paquete | Reutilizar | Resultado verificable / aceptación | Dependencia |
| --- | --- | --- | --- |
| AC-02 Historial de repaso | activity_attempts y progreso privado | Eventos con actividad/version/fecha, idempotencia, RLS por usuario/empresa, retención, deduplicación; test QA con 2 empresas | Diseño de datos y privacidad |
| AC-03 Repetición espaciada | AC-02 | Calendario estable y explicable 1/3/7/14 días configurable; fechas derivadas SOLO de revisiones registradas; sin saltear bloqueos ni calificar exámenes | AC-02 |
| AC-04 Simulaciones conectadas | Motor existente de escenarios y replay | Versionado de escenario y decisiones; rewind sin puntos fantasma, autorización por rol, sin duplicar efectos | QA de sandbox |
| AC-05 Plantillas y evaluación integral por puesto | Rúbricas y capstones existentes | Plantillas copiables y versionadas por puesto, evidencia privada; evaluación supervisada, nunca aprobado por clicar terminar | Revisión curricular |
| AC-06 Laboratorios por puesto | tool-labs existentes | Ruta por competencia, resultados servidor, errores explicados, traducción beta; no duplicar 11 laboratorios existentes | AC-04/05 |
| AC-07 Editor de cursos | Revisión editorial y drafts | Crear borrador, versionar, previsualizar, aprobar con roles y auditoría; nunca autopublicar ni exponer respuestas | Permisos y diseño editorial |
| AC-08 Talleres guiados | AC-07 + asignación equipos | Agenda, recursos, ejercicios, asistencia y evaluación diferenciadas; accesibilidad móvil y permisos multiempresa | AC-07 |

## Puertas para pasar a Zona y desplegar

1. Unit + typecheck + build en **SHA exacto**, no heredar resultados de otro PR.
2. QA funcional autenticado en ES/EN/PT/FR beta; foco visible, contraste,
   320/360/390/412 px; Android físico para aprobar experiencia móvil.
3. E2E roles persona/manager/empresa, aislamiento entre organizaciones, escritura
   y reintento idempotente cuando se agregue persistencia.
4. Validación de privacidad y autoría académica. Sin empleabilidad ni score de
   contratación generado por estas prácticas.
5. Integración en Zona #76 únicamente tras validación y aprobación de release.

## Estado de cada paquete

- AC-01 Microlecciones y recomendación por brechas: **código en rama, QA pendiente**.
- AC-02–08: **planeados, NO implementados por este incremento**.
- Porcentajes de avance de este bloque: **sin denominador verificado de esfuerzo;
  no se publica porcentaje inventado**.

## AC-02 · Historial versionado e idempotente de repaso (código, sin aplicar)

- Migración aditiva `20261024090000_practice_review_events.sql`: eventos fechados por muestra (`samples-v1`), `unique(user_id,request_id)`, RLS de solo lectura propia, sin visibilidad para empresas.
- `record_practice_review` toma la identidad de `auth.uid()`; un reintento devuelve el mismo evento y reutilizar el id para otra muestra se rechaza. Límite de 200 eventos/24 h.
- Retención: 400 días, `purge_practice_review_events()` solo para `service_role`. Clasificada en `lib/data-contract.ts`.
- API `POST /api/practice-review` y registro best-effort al superar una muestra en `/practice`; nunca bloquea la práctica.
- Los eventos son autodeclarados (calificación en navegador): base para AC-03, no evidencia de competencia.
- Pendiente: aplicar la migración en QA con rollback, prueba multiusuario de RLS y QA autenticado.

## AC-03 · Repetición espaciada explicada (código, sin desplegar)

- `lib/spaced-review.ts`: calendario 1/3/7/14 días derivado solo de eventos AC-02; repasar antes de la fecha no adelanta la etapa; después, mantenimiento cada 14 días. Días en zona `America/Mexico_City`.
- Sección «Repaso programado» en `/practice`: pendientes de hoy, próximos y botón «Marcar como repasado» (evento `reviewed`, idempotente).
- La página lee solo eventos propios con RLS; si la lectura falla, oculta el calendario en lugar de inventarlo.
- Traducciones EN/PT/FR de AC-01 y AC-03. `/practice` usa ahora el catálogo `focus`; las cadenas de práctica ya no inflan `learning`.
- Riesgo: el catálogo `learning` en francés está a ~240 bytes de su límite de 230 000 (ya estaba a ~700 antes). Conviene repartirlo antes de añadir más texto en `app/components`.
- Pendiente: migración AC-02 aplicada en QA, QA autenticado con fechas reales y revisión móvil.

## AC-04 · Simulaciones conectadas con el motor de intentos (código, sin aplicar)

- `lib/simulation-attempts.ts` repite las elecciones en el motor puro del simulador; el servidor recalcula puntaje y resultados. El cliente nunca envía puntos.
- `POST /api/simulator/attempt` usa `record_activity_attempt` (`activity_kind='situation_sim'`), idempotente por `request_id`, con límite de 60 envíos/10 min.
- Un `request_id` por partida: volver a decidir (replay) no genera un intento nuevo ni puntos duplicados; Reiniciar sí crea uno.
- Migración `20261024100000_situation_simulator_attempts.sql`: solo amplía el tipo permitido. La vista de empresa y la métrica de laboratorios del centro de mando siguen filtrando `tool_lab`.
- Catálogo i18n: `learning` ahora sigue los imports de sus rutas (fr 163 719 / 230 000 bytes).
- Pendiente: aplicar ambas migraciones en QA, QA autenticado y prueba de reintentos de red.

## AC-05 / AC-06 · Evaluación integral y laboratorios por puesto (código, sin desplegar)

- Ya existían: rúbrica por competencia con revisión humana (`/role-training/review`), plantillas de entregable por actividad y perfil por puesto (`competencyProfile`). No se duplicaron.
- Nuevo `lib/role-practice-map.ts`: asigna los 11 laboratorios de herramientas y los 4 escenarios del simulador a los 16 puestos; cada puesto recibe al menos una práctica, sin contenido nuevo.
- `/role-skills` muestra «Laboratorios y simulaciones de tu puesto» con avance propio (RLS) y enlace a la evaluación con revisión humana. Se presenta como práctica: no califica el puesto ni decide contrataciones.
- Pendiente: validar con una persona experta las asignaciones puesto↔práctica, QA autenticado y móvil.

## AC-07 · Editor y aprobaciones de cursos (código, sin aplicar)

- Migración `20261024110000_course_editorial.sql`: `course_drafts`, `course_draft_versions` (inmutables al enviarse, una abierta y una publicada por curso) y `course_editorial_events` (auditoría). Sin acceso de cliente: todo pasa por el servidor.
- Estados: borrador → en revisión → aprobado → publicado, con «cambios solicitados» y «reabrir». Publicar marca la anterior como reemplazada.
- Regla de cuatro ojos en SQL y en la interfaz: nadie que haya escrito en una versión puede aprobarla, devolverla ni publicarla. Estado y huella esperados evitan pisar cambios ajenos.
- Permisos nuevos `academic.edit` y `academic.approve`, concedidos por persona desde el equipo interno; los roles aprobados no cambian (el dueño los tiene todos).
- Pantallas `/internal/academic/courses` (cola editorial y listado) y `/internal/academic/courses/[id]` (editor, acciones e historial). Apagado salvo `GARCILOGA_COURSE_EDITOR=1`.
- Publicar aún no muestra el curso a alumnos: falta decidir cómo convive con el catálogo actual, que vive en código.

## AC-08 · Talleres guiados (código, sin aplicar)

- Migración `20261024120000_guided_workshops.sql`: `workshops` y `workshop_participants`. Cupo bajo bloqueo, inscripción idempotente, ejercicio desde el inicio hasta 7 días después y asistencia confirmada solo por la persona facilitadora o el dueño (nunca por uno mismo).
- El enlace de la sesión no se concede al cliente: el servidor lo entrega solo a personas inscritas desde 15 minutos antes hasta el final.
- Evidencia de participación = asistencia confirmada + ejercicio entregado. No acredita competencias, no emite certificados, no se comparte con empresas.
- `/workshops` (alumnos, catálogo `learning`) y `/internal/academic/workshops` (equipo con `academic.edit`). Apagado salvo `GARCILOGA_WORKSHOPS=1`.
- Pendiente: aplicar las migraciones AC-02, AC-04, AC-07 y AC-08 en QA, QA autenticado por rol, recordatorios por correo (Lote 2 de avisos) y un acceso a talleres desde el menú.

## Estado del Bloque 2

AC-01 a AC-08 con código, pruebas y build en esta rama. Nada aplicado en Supabase ni desplegado.

## Cierre de pendientes AC-07 y AC-08 (código, sin aplicar, sin diseño)

- **AC-07 · Cursos publicados para alumnos.** Decisión: el catálogo editorial publicado convive *aparte* del catálogo en código. `/courses` y `/courses/[slug]` leen solo la versión `published` de cursos no archivados (servidor, `service_role`) y revalidan el contenido al leer. Avance de lectura propio en `course_lesson_reads` (migración `20261025110000_published_course_reads.sql`): el alumno solo lee/borra sus filas; marcar como leída pasa por `mark_course_lesson_read`, que comprueba versión publicada y lección existente. Leer no acredita competencias. Apagado salvo `GARCILOGA_PUBLISHED_COURSES=1`.
- **AC-08 · Recordatorios de talleres (Lote 2 de avisos).** Migración `20261025100000_workshop_reminders.sql`: nueva categoría de aviso `workshop`, función `workshop_reminders` y trabajo `workshops.reminders` (cada 60 min) en la cola de operación. Aviso en la app y correo por `notification_outbox` dentro de las 24 h previas; deduplicado por taller y persona, respeta preferencias y supresiones, nunca incluye el enlace de la sesión. Remitente: `CODEZERO_NOTIFY_FROM` (o `CODEZERO_INVITATION_FROM`). La misma migración corrige la restricción de `notice_preferences`, que no permitía apagar «operations».
- **Menú.** «Cursos publicados» y «Talleres guiados» aparecen en *YO APRENDO* solo con su bandera activa (`academyLinks` en `VivoShell`).
- Pendiente: aplicar ambas migraciones en QA, QA autenticado y **diseño visual**.

### Contrato para el diseño (sin estilos todavía)

Las pantallas usan solo clases existentes (`wrap`, `card`, `pill`, `btn`, `btn secondary`, `muted`, `grid grid2`) y estos ganchos nuevos sin CSS: `published-courses`, `published-courses-list`, `published-courses-empty`, `published-course-card`, `published-course-meta`, `published-course-progress` (con `data-percent`), `published-course`, `published-course-header`, `published-course-layout`, `published-course-index` (cada `li` leído lleva `data-read="true"`; la lección actual `aria-current="page"`), `published-course-lesson`, `published-course-body`, `published-course-pager`.

## Asignar cursos completos por competencia y equipo (producción, sin aplicar, sin diseño)

- Sustituye en producción al borrador de sandbox (`organization_course_assignment_drafts`, que se conserva para el laboratorio de decisiones) usando los **cursos publicados** de AC-07.
- Migración `20261025120000_course_assignments.sql`: `organization_course_assignments` (una asignación activa por persona y curso; revocar conserva historial), `assign_published_course` y `revoke_course_assignment`. Solo owner/admin/manager/supervisor; cada persona debe ser gestionable (`organization_access.can_manage`), comprobado en SQL. Con un equipo se incluyen sus integrantes. Repetir no duplica y conserva el plazo más cercano. Aviso en la app a cada persona y registro en la bitácora.
- `/teams/[org]/courses`: formulario (curso, competencia, intensidad, fecha, equipo o personas) y tabla de asignaciones con lecciones leídas y estado. El avance son solo conteos de lectura: no evalúa desempeño ni certifica.
- `/courses` destaca primero los cursos asignados con su fecha objetivo. Menú *MI EQUIPO* → «Asignar cursos». `/roadmap` deja de anunciarlo como «próximamente» cuando está activo.
- Apagado salvo `GARCILOGA_COURSE_ASSIGNMENTS=1` (requiere también `GARCILOGA_PUBLISHED_COURSES=1`).
- Prueba de base de datos real (PGlite) de las tres migraciones nuevas: `scripts/academy-assignments-db-check.mjs`, incluida en `npm run test:database`.
- Team Radar excluye a partners externos (B3.7), igual que movilidad interna.
- Ganchos de clase sin CSS para diseño: `team-courses`, `team-courses-form`, `team-courses-people`, `team-courses-list` (filas con `data-status`), `published-course-assigned` y `data-assigned="true"` en la tarjeta del curso.
