# Garciloga · Gate de evidencia antes del examen final (DRAFT)

**Fecha:** 13/oct/2026 · **Responsable:** Frente 2 académico · **PR:** [#83](https://github.com/Garciloga/codezero/pull/83). Base apilada en PR #77. No es una migración, certificación comercial ni función activada en producción.

## Incidencia y resolución

La ruta `POST /api/exams/submit` podía tratar una consulta fallida a `level_projects` como ausencia de proyecto obligatorio: un error al consultar los proyectos provocaba `project=null` y omitía la comprobación de evidencia de aprobación. La puerta de exámenes también contaba filas completadas, no los IDs únicos de todas las lecciones publicadas, y en reintentos de examen podía etiquetar `failed` cuando la lectura de la nota anterior había fallado.

### Criterios académicos de aceptación

1. Si Supabase falla al consultar nivel, lecciones, progreso, proyecto obligatorio, aprobación del proyecto, preguntas o soluciones, la ruta responde **503 `ACADEMIC_PROGRESS_UNAVAILABLE`** antes de calificar o invocar `finish_exam_sitting`.
2. Se exige que **cada lección publicada** tenga su propio ID marcado `completed`; contar filas duplicadas no desbloquea el examen. Fuente: `lib/academic-exam-eligibility.ts`, función pura `hasCompletedEveryPublishedLesson`.
3. Sin proyecto publicado la ruta continúa de acuerdo con la regla existente; si hay proyecto publicado, debe existir una entrega `approved` del alumno autenticado. Fallo de lectura de proyecto no es prueba de ausencia.
4. `exam_id` debe ser entero positivo seguro, y un `expires_at` inválido o vencido no autoriza finalizar el intento.
5. La recuperación de un `exam_sitting` o RPC en estado replay debe conocer la nota anterior; si el historial no está disponible, responde 503 y **no inventa reprobación**.
6. No se altera la fórmula de calificación, límite de intentos, revisión humana, contratos de autenticación, asientos, RLS ni expedición de certificados. La IA sigue sin permiso para escribir calificaciones.

### Archivos y controles

- `app/api/exams/submit/route.ts`: integración de guardias, sin interfaces nuevas y sin cambiar Stripe.
- `lib/academic-exam-eligibility.ts`: política pura de completitud por IDs verificados.
- `tests/academic-exam-eligibility.test.mjs`: casos de orden, datos faltantes, duplicados, ID inválido, errores de evidencia, precedencia del bloqueo antes de la RPC y replay.

### Estado real de QA

- **Inspección de fuente:** 16/16 contratos estáticos de lectura del HEAD `9994c835` (no sustituye HTTP E2E).
- **Ensayo local aislado del helper puro:** diez casos correctos, una prueba Node `PASS`; TypeScript `tsc --strict --noEmit` sobre el helper `PASS`. Se ejecutaron fuera del repositorio, por indisponibilidad del runner, y no certifican build completo ni CI integradora.
- **CI del HEAD `9994c835`:** [Academic Draft QA #38483538289](https://github.com/Garciloga/codezero/actions/runs/38483538289) y [Local QA Guard #38483538333](https://github.com/Garciloga/codezero/actions/runs/38483538333) reportan failure, **sin pasos de job (`steps=[]`) ni logs disponibles (404 BlobNotFound)**. No hay evidencia de que se haya ejecutado una sola prueba de esos runs. [Bloqueo de infraestructura #85](https://github.com/Garciloga/codezero/issues/85).
- **Bloqueo de suite global anterior:** [issue #84](https://github.com/Garciloga/codezero/issues/84), dos pruebas i18n (820/822 sobre SHA `7ca83ab7`), ajenas al gate nuevo. No extrapolar el PASS anterior al nuevo HEAD.

### Dependencias y puertas no aprobadas

- **Frente 1:** verificar infraestructura GitHub Actions sin asumir causa, ejecutar Auth/RLS QA de dos cuentas aisladas, controles de certificados y contratos `finish_exam_sitting`/SQL reales. No cambiar base alojada desde este PR.
- **Frente 3:** corregir i18n #84 y validar experiencia de errores 503/409, navegador, Android y accesibilidad.
- **Frente 2:** confirmar dictamen humano del contenido y proyectos existentes A01–A09, dificultad escalonada y evidencia auditable; ninguno de esos expedientes se marca aprobado por estas modificaciones.
- **Release:** NO MERGE, NO DEPLOY, NO cambios a Zona de abordaje #76. Sin porcentaje de QA integral aprobado para el cambio nuevo.

## Frente 2 · segundo corte: aislamiento entre cursos y expediente de calificación · 13/oct/2026

### Hallazgo 1 · identidades de nivel
Los cursos de varios puestos pueden compartir `level_number`. El endpoint de entrega ya resolvía el examen publicado mediante `getExamLevel(examId)`, pero después buscaba un nivel con `.eq("level_number", levelNumber).single()`. Esa segunda búsqueda no estaba vinculada a `exam.level_id` y podía fallar por ambigüedad o consultar un nivel equivocado. **Corrección en DRAFT:** la segunda verificación usa `.eq("id", exam.level_id).eq("status", "published")` y valida el mismo ID numérico antes de consultar lecciones, ejercicios de nivel y aprobación del proyecto. No se modificó `lib/access.ts` (compartido).

### Hallazgo 2 · estados de RPC y emisión posterior
La función ya existente `public.finish_exam_sitting` de `supabase/migrations/20261007174240_production_learning_integrations.sql` devuelve `submitted` con `attempt_id`, `replay` o `limit`; un error puede lanzar excepción. El endpoint anterior no comprobaba que un resultado distinto de `replay`/`limit` fuera exactamente `submitted` antes de intentar expedir diplomas.

**Corrección en DRAFT:** primero comprobar `error`, luego manejar `limit`/`replay`; exigir `status='submitted'` e identificador de intento positivo seguro; consultar la fila grabada por RPC en `exam_attempts`, condicionada por `id`, `user_id` autenticado y `exam_id` publicado; comparar `score` y `passed` usando la nueva regla pura `matchesRecordedExamOutcome`. Solo la calificación coincidente y persistida puede alimentar `maybeIssueWorkspaceDiploma` y el certificado final de nivel 15. Si faltan filas, hay errores o no coincide el expediente, **no se expiden diplomas**. Las fórmulas, cuotas y contenidos académicos no cambian.

### Pruebas y límites precisos

- `tests/academic-exam-eligibility.test.mjs`: pruebas de resultado de RPC, identidad de curso/nivel, verificación de nota y expediente, errores y prevención de certificados.
- Copia exacta y aislada del helper recuperado de GitHub: **21/21 escenarios Node PASS** (10 de prerequisitos, 11 de coincidencia de intento, nota y aprobado), `tsc --strict --noEmit` del mismo helper PASS. **No** es el runner de GitHub, no prueba las rutas Next ni Auth/RLS.
- Lectura directa de fuentes del HEAD de código: **19/19 contratos estáticos** superados (scope del nivel, estado submitted, orden de guards, lectura del resultado guardado). No equivalen a pruebas E2E.
- CI de la rama tras los cambios: [Academic Draft QA #38484575059](https://github.com/Garciloga/codezero/actions/runs/38484575059) y [Local QA Guard #38484575031](https://github.com/Garciloga/codezero/actions/runs/38484575031) muestran failure con `steps=[]` en jobs consultados. La causa continúa **sin determinar**, ver [issue #85](https://github.com/Garciloga/codezero/issues/85). No afirmar que falló el código ni que se ejecutó la suite.
- Contrato pendiente con Frente 3 y 1: la pantalla `app/learn/[level]/exam/page.tsx` aún usa un enlace por `level_number` y requiere revisión por rutas de puestos: **no modificada** en este frente por ser interfaz compartida. El control de avance `getPassedLevelNumbers` también usa el número global y puede requerir una estrategia por curso; no ampliamos su semántica sin diseño de integración.
- **Aprobaciones comerciales:** ninguna. La revisión humana de proyectos, Auth/RLS de dos cuentas, calificación transaccional, seguridad integrada y QA de dispositivos siguen pendientes. La Zona #76, `main`, migraciones alojadas, Stripe, planes y funciones públicas permanecen intactas.

