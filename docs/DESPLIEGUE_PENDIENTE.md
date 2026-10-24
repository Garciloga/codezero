# Despliegue pendiente · checklist único

Todo lo de esta lista está programado y probado en sus ramas, pero **nada se ha desplegado ni aplicado en Supabase**. El objetivo es que, al desplegar, todo quede encendido de una vez.

## 1. Orden de integración a `main`

1. `ccr-e366edc4-hib87z`: identidad y contacto, UX-05 (tareas y avisos), UX-06 (modo concentración) y UX-09 (sistema de diseño).
2. PR #192 y después PR #198 (`feat/ux-first-visit-20261022`): Bloque 1 UX y UX-10 (guía de primera visita, también para manager y empresa).
3. PR #194 (`feat/academic-microlearning-review-20261022`): Bloque 2 completo (AC-01 a AC-08) y división del catálogo de traducciones.
4. PR #195 (`feat/b3-enterprise-training-coverage-20261022`): B3.1, B3.2 (planes de formación), B3.3 (academias privadas), B3.4 (competencias validadas), B3.5 (credenciales internas), B3.6 (feedback y mentorías), B3.7 (sucesión y partners) y B3.8 (impacto y retorno).

5. PR #196 (`feat/roadmap-b4-differentiators-20261022`): Bloque 4 (SkillProof, Career GPS, Mission Control, Team Radar y Scenario Studio). Sin migraciones.
6. PR #197 (`feat/expansion-resource-hub-20261022`): Bloque 5 (5.1 a 5.8). Porta la misma división del catálogo `learning` que #194.

7. `ccr-404b1519-jv02v3` (RV-4 · calidad y certificación del release): E2E con sesión sintética, regresión móvil 320–412 px, protocolo de Android físico y escáner de secretos limpio. Sin migraciones ni interruptores; solo cambia en producción el texto público de RV-4 en `/roadmap`. Detalle: `docs/qa/RV4_CALIDAD_CERTIFICACION_20261023.md`.

8. PR #231 (`ccr-d36c70b9-b10vg5`): 19 cursos de práctica en borrador con acceso por empresa, entrega de prácticas y revisión humana; traducciones EN/PT/FR de los 7 cursos nuevos. Detalle: `docs/curriculum-drafts/2026-10/CIERRE_CONTENIDO_20261024.md`.

Conflictos esperados: `app/layout.tsx` (imports de CSS), `lib/localization/*-suggestions.json`, `lib/data-contract.ts`, `docs/localization-section-sizes.json`, `lib/localization/section.ts` y `scripts/localization-sections.mjs` (#194 y #196 agregan rutas al catálogo `focus`), y la línea de enlaces de `app/teams/[organizationId]/skills/page.tsx` (#195 y #196). Tras cada merge, regenerar con `node scripts/localization-sections.mjs` y correr `npm run build`.

## 2. Migraciones de Supabase (en este orden; primero QA con rollback)

| Archivo | Rama | Qué hace |
|---|---|---|
| `20261024090000_practice_review_events.sql` | #194 | AC-02 historial de repaso |
| `20261024100000_situation_simulator_attempts.sql` | #194 | AC-04 simulaciones en `activity_attempts` |
| `20261024110000_course_editorial.sql` | #194 | AC-07 editor de cursos y permisos `academic.edit/approve` |
| `20261024120000_guided_workshops.sql` | #194 | AC-08 talleres |
| `20261024130000_training_plans.sql` | #195 | B3.2 planes de formación |
| `20261024140000_company_academies.sql` | #195 | B3.3 academias privadas |
| `20261024150000_internal_credentials.sql` | #195 | B3.5 credenciales internas y tarea diaria `credentials.reminders` |
| `20261024160000_feedback_and_mentoring.sql` | #195 | B3.6 feedback 180°/360° y mentorías internas |
| `20261024170000_succession_and_partners.sql` | #195 | B3.7 sucesión y miembros partner (redefine `save_company_academy` y `colleagues`) |
| `20261024180000_impact_studies.sql` | #195 | B3.8 estudios de impacto |
| `20261024190000_enterprise_api_keys.sql` | #197 | 5.4 llaves de la API de empresa |
| `20261025160000_draft_courses_practice_flow.sql` | #231 | Cursos de práctica en borrador: asignaciones, versiones e importación, claves de respuesta privadas, entregas, revisión por unidad, traducciones y publicación con aprobación. Ya probada en QA (17/17) y sobre esquema limpio (`draft-course-production-migration-db-check.mjs`). |

Todas son aditivas (no borran datos). Después de aplicarlas, actualizar `docs/data/production-permissions-*.json` con el inventario real.

## 3. Interruptores en Vercel (producción y preview)

Ya encendidos en producción: `GARCILOGA_SITUATION_SIMULATOR`, `GARCILOGA_TOOL_LABS`, `GARCILOGA_INTERNAL_CENTER_ENABLED`.

Encender al desplegar:

| Variable | Valor | Enciende |
|---|---|---|
| `GARCILOGA_COURSE_EDITOR` | `1` | AC-07 editor de cursos (`/internal/academic/courses`) |
| `GARCILOGA_WORKSHOPS` | `1` | AC-08 talleres (`/workshops` y `/internal/academic/workshops`) |
| `GARCILOGA_PUBLIC_API` | `1` | 5.4 API de empresa (`/teams/[org]/api`, `/api/v1/assignments`). Encender solo si alguna empresa la va a usar. |
| `GARCILOGA_DRAFT_COURSES_PRODUCTION` | `1` | #231 cursos de práctica en borrador: asignación desde la ficha de equipo, `/learn/draft-practice`, `/learn/draft-progress` y revisión del manager. Requiere también `CODEZERO_WORKSPACE_PRODUCTION=1`. |

Verificar al desplegar (hoy solo aparecen en preview):

- `CODEZERO_WORKSPACE_PRODUCTION=1` y `CODEZERO_ENVIRONMENT=production` en producción. Las pantallas de equipo, el guardado de práctica, el historial de repaso (AC-02/03) y los planes (B3.2) dependen de ellos. Si ya funcionan los equipos en producción, están definidos por otra vía; confirmarlo antes de dar por encendido AC-02/03.

Sin interruptor (se encienden al integrar el código): identidad y contacto, UX-05, UX-06, UX-09, UX-10, AC-01, AC-05/06 en `/role-skills`, B3.1, B3.2, B3.3, B3.4, B3.6, B3.7, B3.8, B3.5 (su tarea diaria corre en el ejecutor existente `/api/cron/ops`).

### Contenido a importar tras la migración (#231)

Con la clave secreta de producción en el entorno (`NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SECRET_KEY`):

```
node scripts/draft-course-import.mjs --project kwfzhpapvpdatdfwhouf            # simulación: 19 cursos, 351 unidades
node scripts/draft-course-import.mjs --project kwfzhpapvpdatdfwhouf --apply --publish
```

Importa los 19 cursos con sus traducciones, registra la aprobación del propietario (2026-10-24) y publica. Es idempotente: repetirlo no duplica nada. Rollback de una versión no publicada: `rollback_draft_course_version(curso, versión)`.

## 4. Permisos a conceder tras desplegar

- `academic.edit` y `academic.approve` a las personas del equipo académico (desde el equipo interno, como excepción de permisos). El dueño ya los tiene. Para aprobar se necesita una segunda persona distinta de quien escribió.

## 5. Comprobaciones después de desplegar

- `/contact`, `/notifications?vista=todo`, modo concentración en `/learn`, guía en Inicio (alumno, manager y empresa).
- `/practice`: superar una muestra y ver «Repaso programado».
- `/simulator`: terminar, volver a decidir y confirmar que no se duplica el intento.
- `/role-skills`: sección «Laboratorios y simulaciones de tu puesto».
- `/internal/academic/courses`: crear, enviar, aprobar con otra persona y publicar.
- `/workshops` e `/internal/academic/workshops`: crear, publicar, inscribirse, entregar y confirmar asistencia.
- `/teams/[org]/plans`: crear, activar y ver el avance.
- `/teams/[org]/academy/edit`: escribir, publicar y ver `/teams/[org]/academy` como persona de la empresa con y sin puesto.
- `/teams/[org]/evidence`: niveles oficiales, detalle por competencia y descarga del CSV.
- `/teams/[org]/credentials`: definir, otorgar a otra persona, renovar y revocar; comprobar el aviso en «Tareas y avisos» y que `credentials.reminders` aparece en `/internal/operations`.
- `/teams/[org]/feedback`: 360° con 3 colegas (ver que con 2 respuestas no se muestran), compartir con el manager y verlo desde su cuenta; proponer y aceptar una mentoría.
- `/teams/[org]/succession`: crear puesto, nominar, aceptar desde la cuenta candidata y ver la banca; marcar un partner y comprobar qué ve en la academia.
- `/diferenciadores`: misiones, desglose de SkillProof, comparación de puesto; `/diferenciadores/escenarios`; `/teams/[org]/radar` con menos y con más de 5 personas.
- `/resources` desde el menú; `/growth/mobility`; importar un Excel con una fila vacía y un nombre con caracteres invisibles; crear una llave en `/teams/[org]/api` y llamar `GET /api/v1/assignments` con y sin la llave.
- `/teams/[org]/impact`: crear un estudio, capturar los cuatro valores y revisar que el método y el retorno coincidan con un cálculo a mano.
- Móvil 320–412 px y modo claro/oscuro en todo lo anterior.
- RV-4: `/roadmap` muestra el nuevo estado de RV-4 en ES/EN/PT/FR. Con una cuenta de prueba autorizada, repetir sobre el SHA desplegado los recorridos A01–A09 de `tests/e2e/authenticated.spec.mjs` (entrar, contraseña errónea, recargar, perfil propio, `/admin` denegado/permitido, cerrar sesión y Atrás) y cerrar la aceptación `production-auth`.
- RV-4: con el APK vigente en un teléfono Android real, llenar `docs/qa/android-physical/AAAA-MM-DD-modelo.json` desde la plantilla y validar con `node scripts/android-physical-evidence.mjs --check`.

- #231: asignar un curso a una persona desde su ficha de equipo, abrir `/learn/draft-practice` con esa cuenta, entregar las 5 prácticas de la primera unidad, revisarla desde la cuenta del manager y comprobar que se abre la unidad 2. Repetir en inglés para un curso nuevo. Una cuenta sin asignación no debe ver ningún curso.

## 6. Pendientes conocidos

- GitHub Actions no ejecuta jobs (incidencia #85; revisar Settings → Billing). Sin eso no hay CI PASS por SHA ni corrida WebKit de la certificación.

- Prueba de traducciones: falla desde `main` por textos sin traducir en `app/components/appearance-settings.tsx` y `app/components/vivo-shell.tsx`.
- Publicar un curso en el editor aún no lo muestra a alumnos (decisión pendiente sobre el catálogo en código).
- Falta un acceso a «Talleres» en el menú.
- 5.3: tras integrar B3.7, excluir partners de los conteos de movilidad (comentario en `app/growth/mobility/page.tsx`).
- 5.6: las reglas de derechos aún no se conectan a `/modules`; hoy funcionan como regla y candado de precios.
