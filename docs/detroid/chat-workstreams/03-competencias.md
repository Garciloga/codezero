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
**Pruebas:** tests/detroid-front3-recommendations.test.mjs (17 casos escritos).

Reutiliza competencias del diagnóstico canónico y objetivos tipados desde \`DevelopmentGoal\` existente; no crea otra matriz, otro plan, asignaciones ni estado académico. Devuelve IDs/versiones de catálogo, procedencia, referencias de evidencia, estado observado y códigos de explicación, nunca un nivel certificado o una inscripción. Si hay ausencia de evidencia, la razón es exploración; si hay un nivel revisado inferior al objetivo, la razón es brecha sustentada; lo pendiente de revisión permanece pendiente. No se interpreta autonomía declarada como autonomía observada.

**Puerta cerrada por defecto:** la función pura exige (a) usuario/contexto coincidentes, (b) permiso de recomendación actual declarado por lector de servidor, (c) snapshots completos y recientemente comprobados (máximo dos minutos), (d) fuentes tipadas, publicación vigente, feature flag activa, derecho de acceso, derecho a iniciar, cuota/licencia habilitada, elegibilidad para cursos, (e) requisitos previos completados y presentes en catálogo autorizado, (f) actividad no completada. Elementos borrador, archivados, futuros, vencidos, ajenos, sin prerequisitos o permiso desaparecido son excluidos. Datos corruptos, revisiones de catálogo duplicadas o cortes incompletos se rechazan. La selección es determinista y diversifica competencias antes de repetir un mismo objetivo.

**Advertencia de frontera de confianza:** \`canRecommend\`, \`canStart\`, \`entitlementActive\`, \`enrollment\` y \`complete\` deben salir de lectores de servidor autorizados y actuales, NUNCA del cliente. Dos minutos de frescura no hacen que el snapshot por sí mismo sea un límite de seguridad: el lector revalida membresías, RLS, licencias y permisos en CADA solicitud; si no puede demostrar la elegibilidad, NO genera recomendaciones. El recomendador puro no consulta bases de datos ni añade rutas o enlaces visibles.

### Fuentes concretas investigadas para integrar D
- \`lib/published-courses-server.ts\`: \`listPublishedCourses\` ya recupera solamente versiones con state=published y cursos no archivados, pero utiliza un cliente admin y **NO comprueba por sí mismo permisos ni licencia de un alumno**.
- \`lib/published-courses.ts\`: \`publishedCoursesEnabled\` protege el flag de visualización. El adaptador deberá consultarlo en el contexto real.
- \`lib/role-training-content.ts\`: \`TRAINING_ACTIVITIES\` y \`findTrainingActivity\` describen contenido, pero su mera presencia en código no prueba publicación ni autorización individual.
- \`lib/role-training-policy.ts\`: \`roleTrainingEnabled\` exige flag explícita y guardas de entorno.
- \`lib/course-prerequisites.ts\`: \`unmetPrerequisites\` calcula desbloqueos internos de lecciones; no autoriza acceso global al curso.
- \`lib/course-assignments-server.ts\` y \`lib/entitlements.ts\`: contratos de asignación y cuotas preexistentes; este frente no los escribe ni los sustituye.

El integrador debe construir \`AuthorizedLearningCatalog\` por sesión, organizar claves estables de actividad y convertir resultados publicados desde los lectores anteriores, manteniendo en la capa de servidor las reglas reales de visibilidad y licencias. Los cursos editoriales, prácticas por puesto y Detroid no se consideran activos automáticamente. Una recomendación es una sugerencia informativa, no una inscripción, asignación, avance o nivel académico.

### QA D (candidato, no ejecutado)
- 17 escenarios escritos: catálogo publicado y elegible, draft/archivado/flag/entitlement, cursos y política de enrollment, ventana temporal, prerequisitos y fuentes ocultas, actividades terminadas, contexto ajeno y revocación, snapshot vencido, cobertura desconocida y revisión pendiente, meta, orden estable, diversificación, catálogo vacío legítimo, duplicados, y suplantación del tipo de fuente.
- **Node focal:** NOT RUN. Comando: \`node --experimental-strip-types --test tests/detroid-front3-recommendations.test.mjs tests/detroid-front3-competencies.test.mjs\`.
- **TypeScript/build/regresión completa:** NOT RUN.
- **Permisos/RLS remotos, catálogo real, QA multiempresa y navegador:** NOT RUN.
- **Verificación GitHub:** commits y lectura de archivos reportables cuando el integrador los reconcilie; NO equivale a aprobar QA.

**Se conservan 27% base, ampliado N/D.** No se sube ningún porcentaje por código no probado ni se modifica el PR principal.
