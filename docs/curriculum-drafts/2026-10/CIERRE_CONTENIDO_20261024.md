# Garciloga 360° · Cierre de contenido — 2026-10-24

Rama `ccr-d36c70b9-b10vg5`, basada en `main` @ `6ed09ed`. **Ningún contenido de este lote está publicado ni conectado a calificaciones, certificados ni cobros.**

## Inventario de los 15 cursos solicitados

| # | Curso | Fuente | Estado anterior | Estado actual |
|---|---|---|---|---|
| 1 | Retención | practice-packs/retention.json (8 niveles) | Borrador con 72 textos `undefined` | Borrador corregido, pendiente de revisión |
| 2 | Upsell | upsell.json (8) | Borrador con 48 `undefined` | Borrador corregido |
| 3 | Cross-sell | cross-sell.json (8) | Borrador con 48 `undefined` | Borrador corregido |
| 4 | QBR y revisión ejecutiva | next-20261011.json (ficha) | Solo ficha editorial | **Paquete nuevo**: 5 niveles, 15 unidades, 75 prácticas |
| 5 | Forecast y pipeline | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 6 | Discovery y objeciones | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 7 | Laboratorio de métricas | metrics-lab.json (5) | Borrador con 30 `undefined` | Borrador corregido |
| 8 | Detector de red flags | red-flags.json (8) | Borrador con 72 `undefined` | Borrador corregido |
| 9 | Conversaciones difíciles | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 10 | Incidentes y crisis | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 11 | Escritura profesional | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 12 | IA aplicada al puesto | ai-at-work.json (5) | Borrador | Sin cambios (sin defectos detectados) |
| 13 | Idioma profesional | professional-languages.json (5) | Borrador | Sin cambios |
| 14 | GRC avanzado | grc-advanced.json (15) | Borrador | Sin cambios |
| 15 | Casos por industria (SaaS, fintech, logística, retail) | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |

Totales de paquetes de práctica (borrador, solo propietario): 19 cursos, 351 unidades, 1.755 prácticas (antes 12 / 246 / 1.230).

## Qué contiene cada paquete nuevo
Por unidad: principio, caso trabajado, cálculo con datos sintéticos independientes (valor esperado calculado en `scripts/author-next-practice-packs.py`), procedimiento de 8 pasos, error típico, 5 prácticas (auditoría de evidencias, cálculo, decisión encadenada, entregable, defensa), rúbrica 5×20, errores críticos, revisión humana obligatoria y `publication.enabled=false`. Umbral por nivel 80→90; nivel 5 es capstone.

## Validación ejecutada (real)
- `npm run typecheck`: sin errores.
- `npm test`: 1153/1153 PASS (incluye `tests/draft-practice-next-packs.test.mjs`, nuevo: estructura, IDs únicos, longitudes mínimas, rúbricas, ausencia de `undefined` en todos los paquetes, registro solo en módulo `server-only`).
- `npm run build`: ver informe final de la sesión.

## No hecho / bloqueado (requiere intervención)
- Revisión académica humana de los 19 paquetes: **no realizada** (no se inventan dictámenes).
- Traducciones EN/PT/FR: `beta-pending`; no se generó traducción automática.
- 8 laboratorios avanzados, rutas, A01–A09 y calibraciones: no modificados en este lote; no auditados a fondo.
- Notion, Supabase de producción y APK: sin cambios.
- PR #140 (Zona #76) abierto desde 2026-10-19, desfasado respecto a `main`; no se usó.

## Actualización 2 · expansión a 15 niveles (sin CI de GitHub)
- Los 7 cursos nuevos tienen temario de 15 niveles en `FIFTEEN_LEVEL_TOPICS` y banco de decisiones en `lib/draft-branch-scenarios.ts`; el editor de expansión cubre ahora 19 cursos (285 niveles, 1.710 lecciones de borrador).
- 33 textos nuevos con traducción EN/PT/FR **beta** (redactada en esta sesión, sin revisión nativa) en `lib/localization/*-complete.json`.
- `scripts/localization-sections.mjs`: las librerías de borradores (solo servidor) ya no se copian a los catálogos que descarga el navegador; esto evitó superar el límite de 230 KB del catálogo FR «learning».
- La asignación de cursos en sandbox (`DRAFT_COURSES`) sigue limitada a los 12 originales: ampliarla es una decisión del propietario.
- Validación local: typecheck sin errores, `npm test` 1153/1153, `npm run build` correcto.
- GitHub Actions no se ejecuta en `main` ni en el PR #231 (los jobs no arrancan; probable facturación/límite de gasto). Copia portable: `git bundle` y parche en el directorio temporal de la sesión.

## Actualización 3 · aprobación del propietario e importación (zona de abordaje)
- **2026-10-24 · aprobación del propietario:** el propietario aprobó la revisión académica de los 19 paquetes y las traducciones. Queda registrada como decisión del propietario, no como dictamen de un revisor académico independiente.
- **Aclaración sobre traducciones:** lo aprobado son los 33 textos de interfaz y temario EN/PT/FR de esta sesión. El contenido de las lecciones y prácticas de los 19 paquetes sigue solo en español (`localeStates` = beta-pending): no existe traducción de esas unidades.
- **Importación a Supabase (solo sandbox, sin aplicar):** `supabase/sandbox/migrations/20261024120000_draft_course_content_import.sql`
  - Tablas versionadas `draft_course_versions` / `draft_course_units`; claves de respuesta en `draft_course_unit_keys`, sin acceso para alumnos.
  - `import_draft_course_version`: idempotente por hash SHA-256; rechaza cambios bajo una versión existente.
  - `approve_draft_course_version`: registra la aprobación; publicar sigue siendo un paso aparte y la base de datos lo impide sin aprobación.
  - `rollback_draft_course_version`: elimina solo versiones no publicadas.
  - Constructor de payload: `scripts/draft-course-import-payload.mjs` (19 cursos, 351 unidades).
  - Prueba: `scripts/draft-course-import-db-check.mjs` (PGlite en memoria), 6/6 PASS, incluida en `npm run test:database`.
- **Pendiente antes de producción:** al publicar, la lectura queda abierta a cualquier usuario autenticado. Falta limitarla por organización y plan, la interfaz del alumno, el flujo de entrega y revisión, y el QA en navegador y móvil.
- **Estado: ZONA DE ABORDAJE.** Rama `ccr-d36c70b9-b10vg5`, PR #231 en borrador. No fusionar ni desplegar hasta que el propietario lo pida.

## Actualización 4 · acceso por empresa, entrega, revisión y pantallas (zona de abordaje)
- **Migración solo para sandbox, sin aplicar:** `supabase/sandbox/migrations/20261024130000_draft_course_practice_flow.sql`
  - Las asignaciones aceptan los 19 cursos (`DRAFT_COURSES` y `assign_draft_learning_route`).
  - **Acceso por empresa:** un curso publicado solo lo lee quien tiene una asignación activa con membresía activa en su organización. Sustituye la lectura abierta de la Actualización 3.
  - Entrega por práctica (`submit_draft_course_practice`): exige un curso publicado, la práctica de esa versión, el mínimo de palabras de la práctica y la aprobación previa de la unidad anterior. Permite reenviar tras «requiere cambios».
  - Revisión por unidad (`review_draft_course_unit`): solo con las 5 prácticas entregadas. El revisor debe ser owner o admin, o el manager directo, nunca el propio alumno. Se aprueba con 5 puntuaciones ≥ 3, sin error crítico y con el umbral del nivel (80/84/88/90). Queda historial de intentos.
- **App:** `/learn/draft-practice` (alumno, lectura vía RLS, sin claves de respuesta); `/api/learn/draft-practice`; `/api/teams/course-unit-review`; componente `DraftUnitReview` en la ficha de persona del equipo, con guía privada solo para revisores autorizados. Todo responde 404 fuera del sandbox (`CODEZERO_DRAFT_COURSE_ASSIGNMENTS=1` y sandbox).
- 34 textos nuevos con traducción EN/PT/FR beta.
- **Validación ejecutada:** typecheck sin errores; `npm test` 1157/1157; `npm run test:database` completo (nuevo `draft-course-practice-db-check.mjs`: 8/8, que cubre acceso, secuencia, revisión independiente y aislamiento entre empresas); `npm run build` correcto.
- **QA visual acotado:** componente real del revisor con datos del paquete QBR en Chromium a 390 px y 1280 px: sin desplazamiento horizontal y todos los campos con etiqueta. **No ejecutado:** flujo completo en navegador con sesión real (requiere el proyecto Supabase sandbox o QA; aquí no hay daemon Docker para un Supabase local) ni prueba en dispositivo Android.
- **Estado: ZONA DE ABORDAJE.** No fusionar ni desplegar hasta que el propietario lo pida.

## Actualización 5 · aplicado en Supabase QA (`garciloga-qa`, lfbviwinvgcydgcpfezp) · 2026-10-24
- Producción (`codezero`, kwfzhpapvpdatdfwhouf) **no se tocó**. GitHub no se tocó: este commit es solo local.
- Migraciones aplicadas en QA: `course_assignment_drafts`, `draft_course_content_import`, `draft_course_practice_flow_part1` (vía MCP) y parte 2 (3 cambios destructivos sobre tablas vacías, ejecutada por el propietario en el SQL Editor). Verificado: solo existen las reglas de lectura por asignación, la lista acepta 19 cursos y `authenticated` no puede ejecutar las funciones.
- Contenido en QA: versión de prueba `qbr_executive / qa-smoke-20261024` (2 unidades reales de QBR, 10 prácticas), aprobada por el propietario y publicada **solo en QA**. Los 19 cursos completos (1,6 MB) no se importaron por esta vía; usar `node scripts/draft-course-import-payload.mjs` y llamar `import_draft_course_version` con la clave de servicio de QA.
- **Flujo completo en la base de QA, 17/17 PASS** con las dos empresas QA (propietario y alumno en cada una): asignación; bloqueo de asignación entre empresas; el alumno asignado lee 2 unidades y el no asignado 0; claves de respuesta y funciones denegadas a alumnos; no se puede saltar la unidad; respuesta corta rechazada; no se revisa una unidad incompleta; no hay autorrevisión ni revisión desde otra empresa; nota 2 → «requiere cambios»; reenvío → aprobado; unidad 2 desbloqueada; historial de 2 revisiones; aislamiento de entregas y revisiones entre empresas.
- Datos de prueba que quedan en QA: 2 asignaciones, sus entregas y 2 revisiones. Limpieza (si se desea): borrar las filas de `organization_course_assignment_drafts` con `course_key='qbr_executive'` (las entregas y revisiones caen en cascada), despublicar la versión y llamar `rollback_draft_course_version('qbr_executive','qa-smoke-20261024')`.
- Pendiente: prueba visual de `/learn/draft-practice` con sesión real en el preview de QA, importar los 19 cursos completos, traducir lecciones y prácticas, CI de GitHub y prueba en Android.

## Actualización 6 · traducción EN/PT/FR de los 7 cursos nuevos
- Decisiones del propietario: producción **espera** hasta el día del despliegue; traducir los **7 cursos nuevos** (los 12 anteriores siguen solo en español).
- `scripts/localize-next-practice-packs.py` + `scripts/next-practice-packs-i18n/{en,pt,fr}.json` generan `practice-packs/i18n/{en,pt,fr}/*.json`: 21 paquetes, 105 unidades y 525 prácticas por idioma. IDs, cifras de referencia, datos y mínimos de palabras idénticos al español (los nombres de variables de los datos, como `horas_ahorradas`, quedan como identificadores). Estado: `beta-owner-approved-no-native-review`.
- Integración: migración `20261024140000_draft_course_translations.sql` (columna `translations` por unidad e importación que la rellena; **aplicada en QA**); el payload incluye las traducciones sin claves de respuesta; `/learn/draft-practice` muestra el texto en el idioma del alumno si existe y en español si no.
- Validación: `npm test` 1160/1160 (nuevo `draft-practice-i18n.test.mjs`); typecheck sin errores; checks de base de datos locales 7/7 y 8/8 (incluye 105 unidades con EN/PT/FR, 246 sin traducción y ninguna clave de respuesta en las traducciones).
- **Pendiente:** la comprobación con datos reales en QA quedó detenida por la confirmación de Supabase sin respuesta; importar los 19 cursos completos requiere la clave de servicio de QA (`QA_SUPABASE_SERVICE_ROLE_KEY` como secreto del entorno); prueba visual con sesión real; Android en dispositivo; aplicar en producción el día del despliegue.

## Actualización 7 · preparado para «despliega todo»
- **Interruptor de producción:** `GARCILOGA_DRAFT_COURSES_PRODUCTION=1`, apagado por defecto. Solo se activa con `CODEZERO_WORKSPACE_PRODUCTION=1`, `VERCEL_ENV=production` y la base de producción (`draftCoursesProductionEnabled`). El sandbox sigue igual. Las 9 pantallas y rutas usan `draftCoursesActive()`.
- **Migración de producción:** `supabase/migrations/20261025160000_draft_courses_practice_flow.sql` reúne las 4 de sandbox y añade `publish_draft_course_version`, que exige aprobación. Verificado: producción tiene las tablas base y ninguna de las nuevas. Comprobación sobre esquema limpio: 4/4 (importa los 19 cursos con traducciones, publica solo con aprobación, funciones cerradas a usuarios). `publish_draft_course_version` también aplicada en QA.
- **Importador:** `scripts/draft-course-import.mjs --project <ref> [--apply] [--publish]`. Simula por defecto y se niega si la URL no corresponde al proyecto.
- **Textos:** «Solo sandbox» cambia a «Borrador · revisión humana» / «Borrador · sin certificación» (con EN/PT/FR).
- **Contrato de datos:** tablas `draft_course_*` clasificadas en `lib/data-contract.ts`.
- **Lista única:** `docs/DESPLIEGUE_PENDIENTE.md` incluye el PR #231, la migración, el interruptor, la importación y las comprobaciones posteriores.
- **Validación:** `npm test` 1161/1161; typecheck sin errores; `npm run test:database` completo; `npm run build` correcto.
