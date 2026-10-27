# Detroid · Frente 3 · Inteligencia de competencias

**Estado:** candidato en rama aislada. No habilitado en aplicación, API ni producción.
**Base:** detroid / PR #262 DRAFT, SHA fd8be3ca651be71040e143ce688a525cc404cf45.
**Rama exclusiva:** feat/detroid-chat-03-competencias.
**Avance de Detroid:** alcance base 27% documentado; alcance ampliado N/D. Estos commits no justifican subirlo sin QA y denominador revisado.

## Inspección realizada
Leídos: lib/competency-matrix.ts, lib/detroid/competency-view.ts, evidence-candidates.ts, evidence-mapping.ts, academic-evidence.ts, academic-feedback.ts, supabase-academic-evidence.ts, attempt-service.ts, lib/role-training-server.ts, lib/role-training-content.ts, lib/professional-passport.ts, app/competencies/page.tsx, app/pasaporte/page.tsx, docs/detroid/INTEGRATION-ROADMAP-20261026.md y PROGRESS.md.

## Contratos implementados
- A / lib/detroid/decision-signals.ts: proyección PRIVADA de decisiones persistidas terminadas. Guarda elección, justificación, asistencia declarada, versión, nodo, criterio, clave de caso y procedencia. ObservedAt y autonomía observada permanecen null. No infiere niveles.
- B / lib/detroid/reviewed-competency-links.ts: revisiones humanas del lector autorizado; verifica sujeto, organización, versiones de escenario y rúbrica, fuente, revisor y revisión. Una corrección con revisión superior desplaza la anterior. Revisión aceptada solo significa consideración; NO es una fila académica válida ni certificación.
- C / lib/detroid/competency-coverage.ts: estados sufficient/incomplete/pending_review/no_evidence reutilizando canonicalCompetencyView. La ausencia de pruebas no se transforma en bajo desempeño, nivel cero ni brecha evaluada.

## Seguridad y límites
Los módulos son funciones puras sobre snapshots que deben ser autorizados en origen. El argumento canRead no sustituye comprobaciones del servidor, RLS o membresía vigente. No usar el contenido libre de decision-signals.ts en respuestas públicas del pasaporte. No se escribe la matriz canónica ni se expone información a otra organización.
El histórico académico existente usa vinculaciones de submissions y revisión autorizada; no insertar los candidatos directamente en learning_evidence_history. Las fechas desconocidas no se sustituyen por readAt. Repetir un caso no crea diversidad independiente.
No se modificaron Detroid motor/API/UI/escenarios, archivos de los otros frentes, lib/competency-matrix.ts, app/competencies, app/pasaporte, SQL, Supabase, Stripe, producción o el PR DRAFT principal.

## Pruebas
Nuevo archivo: tests/detroid-front3-competencies.test.mjs (trece casos). Cubre sin evidencia, revisión pendiente/rechazada, rúbrica y escenario incompatibles, acceso revocado, aislamiento sujeto/organización, procedencia, idempotencia y relectura tras corrección humana.
El bloque D agrega pruebas de catálogos no publicados, deshabilitados o no autorizados. Inscripción real corresponde al bloque E y al integrador; no se marca como cubierta.
- GitHub readback/aislamiento: PASS. Compare desde SHA base: cinco archivos exclusivos, ocho commits inicialmente; detroid y PR #262 DRAFT permanecieron intactos.
- Node focal: NOT RUN (el entorno de Chat carece del checkout completo y el shell no resuelve github.com). Ejecución pendiente: node --experimental-strip-types --test tests/detroid-front3-competencies.test.mjs.
- TypeScript: NOT RUN; npm run typecheck.
- Build y regresión general: NOT RUN.
- Auth real, RLS, permisos y QA navegador: NOT RUN.
- PASS de QA del frente: ninguno reclamado sin ejecución.
- FAIL: ninguno demostrado, no equivale a PASS.

## Contratos al integrador
1. Resolver sesión, membresía activa y autorización de lectura de Academia por petición; filtrar en la fuente y pasar únicamente snapshots del mismo sujeto/empresa.
2. Recuperar correspondencia editorial versionada de confianza; completar rúbricas y fecha observada auténtica si el motor la captura más adelante.
3. Reutilizar la revisión académica con FK y auditoría. Tras corrección de revisión, volver a consultar trainingPerson y recomputar competencias y pasaporte existentes. No crear un segundo motor ni matriz.
4. Para D/E: emplear solo catálogo verdaderamente publicado, vigente, autorizado e inscribible; recomendación no asigna, no inscribe, no evalúa.
5. Para F/G: usar /pasaporte actual y agregados con población/ventanas autorizadas; el gemelo es una hipótesis formativa, no productividad observada ni aptitud laboral.

**Siguiente al recibir CONTINÚA:** E · lógica de Academia adaptativa, metas, historial, prerequisitos y permisos de inscripción, sin inscribir automáticamente.
Corte verificable de código/pruebas antes de actualizar este informe: e67cb1447f978c870edf584569bad1018619d969. No hay nueva puntuación de avance atribuible a pruebas no ejecutadas.


## Bloque D · recomendador explicable y determinista

**Archivo:** lib/detroid/learning-recommendations.ts.
**Pruebas:** tests/detroid-front3-recommendations.test.mjs (18 casos escritos).

Reutiliza competencias del diagnóstico canónico y objetivos tipados desde `DevelopmentGoal` existente; no crea otra matriz, otro plan, asignaciones ni estado académico. Devuelve IDs/versiones de catálogo, procedencia, referencias de evidencia, estado observado y códigos de explicación, nunca un nivel certificado o una inscripción. Si hay ausencia de evidencia, la razón es exploración; si hay un nivel revisado inferior al objetivo, la razón es brecha sustentada; lo pendiente de revisión permanece pendiente. No se interpreta autonomía declarada como autonomía observada.

**Puerta cerrada por defecto:** la función pura exige (a) usuario/contexto coincidentes, (b) permiso de recomendación actual declarado por lector de servidor, (c) snapshots completos y recientemente comprobados (máximo dos minutos), (d) fuentes tipadas, publicación vigente, feature flag activa, derecho de acceso, derecho a iniciar, cuota/licencia habilitada, elegibilidad para cursos, (e) requisitos previos completados y presentes en catálogo autorizado, (f) actividad no completada. Elementos borrador, archivados, futuros, vencidos, ajenos, sin prerequisitos o permiso desaparecido son excluidos. Datos corruptos, revisiones de catálogo duplicadas o cortes incompletos se rechazan. La selección es determinista y diversifica competencias antes de repetir un mismo objetivo.

**Advertencia de frontera de confianza:** `canRecommend`, `canStart`, `entitlementActive`, `enrollment` y `complete` deben salir de lectores de servidor autorizados y actuales, NUNCA del cliente. Dos minutos de frescura no hacen que el snapshot por sí mismo sea un límite de seguridad: el lector revalida membresías, RLS, licencias y permisos en CADA solicitud; si no puede demostrar la elegibilidad, NO genera recomendaciones. El recomendador puro no consulta bases de datos ni añade rutas o enlaces visibles.

### Fuentes concretas investigadas para integrar D
- `lib/published-courses-server.ts`: `listPublishedCourses` ya recupera solamente versiones con state=published y cursos no archivados, pero utiliza un cliente admin y **NO comprueba por sí mismo permisos ni licencia de un alumno**.
- `lib/published-courses.ts`: `publishedCoursesEnabled` protege el flag de visualización. El adaptador deberá consultarlo en el contexto real.
- `lib/role-training-content.ts`: `TRAINING_ACTIVITIES` y `findTrainingActivity` describen contenido, pero su mera presencia en código no prueba publicación ni autorización individual.
- `lib/role-training-policy.ts`: `roleTrainingEnabled` exige flag explícita y guardas de entorno.
- `lib/course-prerequisites.ts`: `unmetPrerequisites` calcula desbloqueos internos de lecciones; no autoriza acceso global al curso.
- `lib/course-assignments-server.ts` y `lib/entitlements.ts`: contratos de asignación y cuotas preexistentes; este frente no los escribe ni los sustituye.

El integrador debe construir `AuthorizedLearningCatalog` por sesión, organizar claves estables de actividad y convertir resultados publicados desde los lectores anteriores, manteniendo en la capa de servidor las reglas reales de visibilidad y licencias. Los cursos editoriales, prácticas por puesto y Detroid no se consideran activos automáticamente. Una recomendación es una sugerencia informativa, no una inscripción, asignación, avance o nivel académico.

### QA D (candidato, no ejecutado)
- 18 escenarios escritos: catálogo publicado y elegible, draft/archivado/flag/entitlement, cursos y política de enrollment, ventana temporal, prerequisitos y fuentes ocultas, actividades terminadas, contexto ajeno y revocación, snapshot vencido, cobertura desconocida y revisión pendiente, meta, orden estable, diversificación, catálogo vacío legítimo, duplicados, suplantación del tipo de fuente y objetivos ya alcanzados.
- **Node focal:** NOT RUN. Comando: `node --experimental-strip-types --test tests/detroid-front3-recommendations.test.mjs tests/detroid-front3-competencies.test.mjs`.
- **TypeScript/build/regresión completa:** NOT RUN.
- **Permisos/RLS remotos, catálogo real, QA multiempresa y navegador:** NOT RUN.
- **Verificación GitHub:** commits y lectura de archivos reportables cuando el integrador los reconcilie; NO equivale a aprobar QA.

**Se conservan 27% base, ampliado N/D.** No se sube ningún porcentaje por código no probado ni se modifica el PR principal.


## Bloque E · Academia adaptativa (candidato aislado)

**Módulos nuevos**
- `lib/detroid/adaptive-academy.ts` — función pura `selectAdaptiveAcademyNext`: elige hasta cinco pasos de aprendizaje (por defecto tres) entre las recomendaciones elegibles del Bloque D, después de cotejar un historial académico completo, fresco y del mismo usuario/tenant.
- `lib/detroid/adaptive-learning-pipeline.ts` — función `planAdaptiveAcademy`: compone el recomendador existente `recommendLearningActivities` con `selectAdaptiveAcademyNext` sin crear otro motor, catálogo o ruta HTTP.
- `tests/detroid-front3-adaptive-academy.test.mjs` — 23 pruebas unitarias escritas, aún no ejecutadas.

**Acciones y reglas**
1. `start`: actividad publicada, autorizada y elegible sin historial impeditivo.
2. `resume`: actividad ya iniciada, de la misma versión autorizada; no crea una nueva inscripción.
3. `revise`: revisión humana solicita corrección y el lector autorizado declara explícitamente `canRevise=true`.
4. `submitted/under_review`: bloquea otro intento; informa solo cuenta de candidatos en espera de revisión.
5. `completed/reviewed`: no reabre actividad ni concede competencia/certificación; la matriz canónica conserva la única evaluación de habilidades.
6. `withdrawn`: solo vuelve a mostrar la actividad si el catálogo actual sigue autorizando iniciar.
7. Cada catálogo y snapshot histórico requiere `complete=true`, contexto estricto, revisión, marca temporal vigente de máximo dos minutos, y eventos no posteriores al corte del historial; permisos actuales obligatorios.
8. El recomendador D conserva las prioridades explicables por meta/brecha sustentada/falta de evidencias; E prefiere correcciones, después reanudaciones y al final nuevas prácticas, respetando orden estable en cada grupo y `maxNext`.
9. Cambios de versión de actividad con historial sin reconciliar, correcciones humanas contradictorias en la misma revisión, referencias desconocidas en recomendaciones, prerequisitos sin completar y eventos externos se rechazan o excluyen sin revelar datos.
10. La salida distingue `noAuthorizedActivities` y `noActionableActivities`: espera de revisión no se presenta como ausencia de catálogo.
11. `requiresUserAction=true`, `assignsActivity=false`, `enrollsUser=false`, `awardsCompetency=false`, `approvesReview=false`, `changesLearningRecords=false` son invariantes sin escrituras.

**Fuentes del producto revisadas para E**
- `lib/training-plans.ts`: progreso y asignaciones planificadas (no prueba habilidad).
- `lib/course-assignments.ts`: estado de lectura y política de asignación.
- `lib/published-courses.ts` / `lib/course-prerequisites.ts`: visibilidad publicada y requisitos internos de lecciones.
- `lib/role-training-policy.ts`: activación explícita de capacitación por puesto.
- `lib/role-training-reader.ts`: lector de evidencias canónicas del sujeto/organización.

**Integración pendiente para Frente 6**
- Construir el `AuthorizedAcademicHistory` desde el lector de Academia y revisiones existentes, aplicando permisos de fila y membresía activa al consultar (no después de filtrar en cliente). En un cambio de permisos se deben invalidar las proyecciones y repetir lectura.
- Reutilizar progreso, entrega, revisión y corrección, respetando la versión de contenido y las FKs existentes. Traducir los estados del producto a los estados del adaptador de forma explícita; si no hay mapeo seguro, denegar navegación adaptativa.
- El catálogo D debe incluir solo publicaciones realmente vigentes, features activadas, derechos/licencias y permiso actual de inscripción: el flag o la presencia de un archivo no prueba autorización. La selección NO reemplaza las verificaciones transaccionales reales del endpoint de inscripción al hacer clic.
- La página `/competencies`, `/pasaporte` y toda UI quedan sin editar. Se entregan contratos al integrador; no crear sistema paralelo ni exponer la justificación privada del participante.
- El adaptador no instala migraciones, no activa flags, no reescribe `learning_evidence_history`, no asigna cursos ni modifica certificados.

**Verificación E**
- 23 pruebas escritas sobre ausencia/historia vacía, inicio/reanudación/revisión, corrección humana, restricciones de catálogo, permisos revocados, licencias, inscripción, prerequisitos, cambios de versión, aislamiento cross-user/cross-org, vistas inconsistentes/expiradas, tiempos futuros, determinismo y separación de revisión pendiente.
- Ejecutar cuando haya checkout Node utilizable: `node --experimental-strip-types --test tests/detroid-front3-adaptive-academy.test.mjs tests/detroid-front3-recommendations.test.mjs tests/detroid-front3-competencies.test.mjs`.
- Unit Node: **NOT RUN**. TypeScript: **NOT RUN**. Next build/CI: **NOT RUN**. Auth/RLS de Supabase, navegador, sesiones multiempresa reales: **NOT RUN**.
- Avance Detroid base conservado **27%**; ampliado **N/D**. Ningún candidato incrementa porcentajes sin pruebas ni denominador global reconciliado.

**Próximo bloque F:** contratos de proyección hacia el pasaporte profesional existente, solo lectura, con evidencia/revisión/procedencia y autorización. Sin crear nueva pantalla ni certificados.
