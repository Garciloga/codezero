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

**Índice del progreso:** Bloques A/B/C/D/E implementados en contratos aislados; F proyectado sin UI. Siguiente: G · gemelo analítico de competencias.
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

**Bloque F:** proyección privada del pasaporte implementada más adelante en este documento; no integrada a UI.


## Bloque F · Pasaporte Profesional (proyección privada, sin UI ni certificados)

**Archivos exclusivos:**
- `lib/detroid/passport-projection.ts` — `projectDetroidPassport`, capa de consulta pura compatible con el `passportStatus` ya existente.
- `tests/detroid-front3-passport.test.mjs` — 20 pruebas escritas (NOT RUN).

**Fuente canónica**: `app/pasaporte/page.tsx` ya usa `trainingPerson`, `summary.competencies`, `competencyView`, `passportStatus` de `lib/professional-passport.ts` y `CompetencyProvenance`. El nuevo módulo NO altera ninguno de ellos. La presentación final debe adjuntarse a esa vista privada solamente desde el integrador, con lectura fresca/autorizada.

**Contrato F**
1. El actor debe ser el dueño del Pasaporte, con permiso explícito actual para leer datos académicos y revisiones Detroid. Un supervisor/manager no puede obtener este contrato como si fuese su propio pasaporte.
2. Se exige un corte de lectura coherente y completo (misma `readAt` en matriz canónica, evidencia académica y revisiones Detroid; máximo 120 segundos). No se aceptan datos de otra organización, fechas futuras ni IDs duplicados.
3. Todas las fuentes citadas por la matriz deben resolverse en `CompetencyEvidence` real del mismo usuario/organización, con el puntaje de la competencia correspondiente; si falta un registro, se rechaza el snapshot completo.
4. Los niveles, objetivos, casos independientes y estado `Demostrada/En práctica/Por desarrollar` se calculan **exclusivamente desde el `canonicalCompetencyView` y `passportStatus` ya existentes**. La ausencia de nivel validado es `null`, no una calificación negativa.
5. Las decisiones revisadas de Detroid conservan `candidateKey`, `attemptId`, nodo, caso, escenario, versiones de escenario/rúbrica, revisión humana y procedencia `simulated=true` pero tienen `canonicalCreditEstablished=false` y `contributesToValidatedLevel=false` SIEMPRE. `reviewed_for_consideration` NO es `CompetencyEvidence` acreditada.
6. No se suma un evento de Detroid al conteo de casos independientes, ni aunque reciba una revisión positiva. Repeticiones de un caso o varias decisiones del mismo intento no inflan competencias.
7. Se proyectan revisiones pendientes, consideradas y rechazadas separadas de evidencia real. Al corregir una revisión, el lector debe recomponer el resultado: no mantener un resumen obsoleto.
8. Campos libres y privados como justificaciones de decisiones, feedback académico, borradores o datos del participante **no aparecen** en la salida; tampoco se expone al resto de equipos o al portafolio público.
9. Respuesta `visibility='owner_private'`, `shareable=false`, `certificatesIssued=0`, `certificationsChanged=false`, `changesAcademicEvidence=false`. Esas banderas describen **el efecto de esta proyección**, no afirman que el usuario carezca de certificados reales.

**Límites del integrador**: `canReadPassport` y `canReadDetroidReviews` proceden de controles reales de servidor, jamás del cliente. Revalidar membresía, RLS, identidad, consentimientos y fuente académica por petición. El corte exacto entre datasets debe estar garantizado por una misma lectura autorizada; sin ese contrato no habilitar F. No se modifica `lib/professional-passport.ts`, `app/pasaporte/page.tsx`, certificados, APIs, motor Detroid, Supabase remoto ni producción. No construir un segundo pasaporte.

**QA F**: 20 pruebas escritas: niveles canonizados, ausencia de evidencia, pendiente/aceptado/rechazado, correcciones humanas, deduplicación de casos, privacidad, usuario/tenant ajeno, snapshots parciales/vencidos, referencias huérfanas, versiones/rúbricas de procedencia, no acreditación, orden determinista y revocación. Tests Node: **NOT RUN**; TypeScript: **NOT RUN**; build/regresiones: **NOT RUN**; navegador/RLS: **NOT RUN**. Lectura del código y aislamiento GitHub no implican certificación.

**Comandos de QA pendientes (checkout completo requerido):**
`node --experimental-strip-types --test tests/detroid-front3-passport.test.mjs tests/detroid-front3-adaptive-academy.test.mjs tests/detroid-front3-recommendations.test.mjs tests/detroid-front3-competencies.test.mjs`
`npm run typecheck`
No activar Github Actions de pago para este frente; coordinar ejecución local/CI gratuita con integrador.

**Bloque G:** gemelo analítico individual y agregado documentado más adelante; integración y QA siguen pendientes.

**Avance Detroid sin variación certificada:** base 27%; alcance ampliado N/D.


## Bloque G · Gemelo Digital de Competencias (código aislado y sin activación)

**Propósito:** proyectar alternativas de *exposición a aprendizaje*, brechas de **evidencia** y capacidad hipotética de formación, sin convertirlas en habilidades futuras medidas. No simular productividad laboral, ascensos, contratación, calificaciones sintéticas, evaluaciones de desempeño ni resultados empresariales reales.

### G1 · Gemelo de desarrollo personal
- Nuevo `lib/detroid/competency-twin.ts`: `simulateCompetencyDevelopment`.
- Nuevo `tests/detroid-front3-competency-twin.test.mjs`: **20 pruebas escritas**.
- Reutiliza el `PrivateDetroidPassportProjection` del bloque F y `AdaptiveAcademyPlan` del bloque E; no duplica matrices, históricos ni recomendadores.
- Actualización acotada de `lib/detroid/adaptive-academy.ts`: añade `competencies` desde D a cada `AdaptiveNextStep` para que la simulación conozca las claves canónicas realmente abordadas por cada actividad elegible.
- Contratos: `owner_private`, identidad propietario=actor, contexto/organización exactos, permisos vigentes resueltos por el lector, snapshots frescos y coherentes, exactamente 10 claves canónicas, propuestas limitadas a IDs de pasos académicos ya autorizados, escenarios con IDs deterministas y sin duplicados.
- Muestra línea base validada **tal cual** la reporta Pasaporte: nivel (incluido null si no hay evidencia), nivel objetivo, casos independientes existentes, referencias académicas contadas, revisiones Detroid pendientes. El `minimumCaseCountShortfall` es una cuenta inferior necesaria para el mínimo de tres casos; **no** garantiza ninguna calificación, acreditación o mejora.
- Qué-sucedería-si: hasta cuatro comparaciones de rutas y hasta cinco actividades por ruta. Reporta qué competencias serían **abordadas por oportunidades formativas**, nunca nivel pronosticado, mejora causal, productividad, desempeño real ni probabilidad de ascenso. `futureValidatedLevel=null` y `futureResult='unknown_requires_review'` en TODAS las filas.
- Una ruta sin actividades disponibles muestra honestamente cero oportunidades, **no** incapacidad. Las prácticas no se marcan hechas, no conceden casos independientes, no alteran la evidencia canónica y no producen certificados. El lector debe revalidar permisos/licencias al realizar cualquier acción real.

### G2 · Gemelo agregado de capacidad formativa (organización)
- Nuevo `lib/detroid/competency-twin-cohort.ts`: `simulateCohortLearningCapacity`.
- Nuevo `tests/detroid-front3-competency-twin-cohort.test.mjs`: **15 pruebas escritas**.
- Proyección SOLO a partir de miembros y `canonicalCompetencyView` filtrados por lectores organizacionales autorizados y RLS, marcados como conjunto `complete=true`. NO se reutiliza el pasaporte privado de usuarios terceros para supervisores.
- Cohorte mínima **10 personas distintas**, mismo tenant, mismo corte `readAt` y perfiles canónicos completos. El umbral de cobertura académica es nivel validado disponible y al menos 3 casos independientes; no se comparan niveles esperados de distintos puestos.
- **Supresión dual k=5:** el número de personas con evidencia suficiente y su complemento son `null` salvo cuando AMBOS cuentan con al menos cinco integrantes. Conservar denominador y marcar `suppressed_small_cell`. No emite user IDs, niveles individuales, tablas de personas, rankings ni decisiones laborales.
- Hasta tres escenarios hipotéticos de **capacidad de plazas de capacitación** por competencia. La capacidad no supone inscripción real ni produce habilidades futuras; `possibleFutureValidatedMembers=null`, `expectedProductivity=null`, `assignsTraining=false`.
- **Obligación adicional del integrador:** una función pura y k-anonimato por celda NO bastan para garantizar privacidad frente a diferencias entre subgrupos. El endpoint servidor debe aplicar autorización verificable por sesión, pertenencia activa, política de cohortes/tamaños, límites contra múltiples consultas solapadas, no exportar cohortes individuales y revalidar políticas de privacidad. Si no puede garantizarlas, dejar esta vista deshabilitada; no exponer una API empresarial todavía.

### Verificación y handoff de G
- 20 pruebas personales escritas: alcance privado, casos faltantes vs insuficiencia, rutas alternativas, solapamiento, revocación, privilegios ajenos, tenant cruzado, duplicados, timestamps vencidos, no divulgación y ausencia incondicional de niveles futuros.
- 15 pruebas agregadas escritas: población mínima, supresión de numeradores/complementos pequeños, permiso de lectura, tenant/usuarios ajenos, eventos incompletos, horarios coherentes, escenarios acotados, orden reproducible y ninguna exposición individual.
- **Node unitarios G:** NOT RUN. **TypeScript:** NOT RUN. **Build/CI:** NOT RUN. **RLS y QA de sesiones reales:** NOT RUN. **Compatibilidad integrada móvil y navegador:** NOT RUN.
- Comando pendiente: `node --experimental-strip-types --test tests/detroid-front3-competency-twin.test.mjs tests/detroid-front3-competency-twin-cohort.test.mjs`.
- Módulos F y G no se conectan a `/pasaporte`, `/competencies`, `/inicio`, `home-insights`, endpoints públicos ni Android. El Frente 6 reconcilia las políticas y verifica las pruebas antes de plantear activación. No hay modificación de `detroid` directa ni de `main`, SQL, Stripe, Supabase remoto o producción.
- **Reconciliación QA posterior A–G**: ejecutar pruebas del frente completo, `npm run typecheck`, build del proyecto, E2E autorizados y pruebas multiempresa, revisar la paridad con `competencyProfile`, `passportStatus` y Academia; validar que el gemelo no exporte datos identificables ni cree material académico nuevo.
- **Métrica de Detroid:** 27% base previamente documentado y alcance ampliado N/D, sin aumentos atribuidos a código no probado.

**A–G tienen contratos aislados redactados, NO están integrados/certificados. Siguiente trabajo indicado al integrador:** reconciliación, controles de autorización reales y QA; no duplicar el trabajo de los otros frentes.


## Endurecimiento transversal A–G · Reconciliación preparatoria del Frente 3

Esta revisión se realizó exclusivamente en la rama `feat/detroid-chat-03-competencias`, sin habilitar módulos ni modificar el PR #262 principal. No sustituye QA de ejecución.

### Ajustes implementados
1. **G cohortes — integridad semántica:** el conteo `observedReviewedCoverage` pasa a exigir `validatedLevel>=3` y al menos tres casos independientes según la matriz existente. Nivel 1/2 (que puede reflejar evidencia sin revisión humana suficiente) ya no puede presentarse como competencia demostrada. Prueba adicional en `tests/detroid-front3-competency-twin-cohort.test.mjs` (ahora 16 casos).
2. **D recomendador — lectura coherente:** exige `catalog.checkedAt===coverage.readAt`. No basta que ambos cortes sean recientes si pertenecen a momentos diferentes. Agregada prueba de lectura mixta en `tests/detroid-front3-recommendations.test.mjs` (ahora 19 casos).
3. **E selector — lectura coherente:** exige `history.checkedAt===catalog.checkedAt` y `recommendation.provenance.coverageReadAt===catalog.checkedAt`, valida objetos de catálogo mal formados y referencias de recomendación sin procedencia. `tests/detroid-front3-adaptive-academy.test.mjs` ahora incluye 27 escenarios.
4. **D/E política de prioridad:** anteriormente E recibía las primeras diez recomendaciones de D y podía perder una actividad ya iniciada en posiciones posteriores. La composición interna trabaja ahora con un conjunto acotado de hasta **50** propuestas autorizadas, mientras la salida adaptativa sigue limitada a **3** actividades por defecto y máximo **5**. No aumenta el número de actividades visibles, licencias, permisos ni inscripciones.
5. **Integración real D/E en test:** `tests/detroid-front3-adaptive-pipeline.test.mjs`, cinco escenarios escritos para reanudar actividad fuera del top10, priorizar corrección humana, excluir contenido revocado y rechazar cortes inconsistentes.

**Dependencia nueva del integrador:** `catalog.checkedAt`, `coverage.readAt` y `history.checkedAt` deben reflejar el MISMO reloj lógico/contrato de lectura autorizado. Igualar timestamps por sí solo NO garantiza una transacción atómica, identidad vigente ni RLS. Nunca se deben falsificar instantes en el frontend para superar el control; si los lectores no pueden garantizar coherencia, rechazar las recomendaciones y requerir un nuevo corte autorizado.

**Límites de seguridad:** la supresión de grupos pequeños en G sigue siendo solo una capa. Antes de permitir vistas organizacionales, el Frente 6 debe proteger contra consultas de cohortes solapadas y diferencias sucesivas, verificar autorizaciones por sesión y auditar exposición de datos. El gemelo empresarial no debe habilitarse hasta entonces.

**Pruebas escritas tras estos ajustes:** A–C: 13; D: 19; E: 27; F: 20; G individual: 20; G cohortes: 16; D/E integración: 5. **Total en siete archivos: 120 pruebas**. Este total indica casos definidos en código, **no pruebas ejecutadas ni aprobadas**.

- GitHub diff/lectura/aislamiento: **PASS** (verificable por comparación de ramas).
- Ejecución Node: **NOT RUN** (el contenedor disponible carece del checkout privado; acceso GitHub desde shell no resuelve host).
- Typecheck: **NOT RUN**; compilación: **NOT RUN**; navegador/E2E/RLS: **NOT RUN**.
- No asignar porcentaje nuevo de progreso Detroid: base 27%; alcance ampliado N/D.

**Comando focal de verificación al obtener un checkout:** `node --experimental-strip-types --test tests/detroid-front3-competencies.test.mjs tests/detroid-front3-recommendations.test.mjs tests/detroid-front3-adaptive-academy.test.mjs tests/detroid-front3-adaptive-pipeline.test.mjs tests/detroid-front3-passport.test.mjs tests/detroid-front3-competency-twin.test.mjs tests/detroid-front3-competency-twin-cohort.test.mjs`. Luego `npm run typecheck`; después build y pruebas de autorización/tenancy bajo QA.


## Revisión adicional de integridad y preparación de QA

**Diagnóstico del entorno de ejecución:** Node v22.16.0 y `--experimental-strip-types` están disponibles, pero en el contenedor de esta conversación no existe el checkout privado `Garciloga/codezero`; `git ls-remote` devuelve `Could not resolve host: github.com`. El conector de GitHub sí permite lectura y edición puntual, pero no aporta al shell una copia ejecutable del repositorio. **No se registran falsos PASS de pruebas Node ni de TypeScript**.

**Correcciones extra de esta revisión:**
- Gemelo personal (G): cada paso autorizado debe tener el mismo reloj de cobertura/catálogo/historial que la proyección privada del Pasaporte. Rechazar datos frescos pero desalineados. Dos tests nuevos G21–G22; G personal **22 casos**.
- Pasaporte (F): `evidenceCount` coincide con las referencias canónicas; el número de casos independientes nunca supera el total de evidencias, y `lastReviewedAt` no puede ser posterior al corte. Tres pruebas F21–F23; F **23 casos**.
- Se mantiene la separación entre autorización real del servidor y funciones puras: `canRead`, `canRecommend`, `canInspectOwnDevelopment` y los flags `complete` son afirmaciones del lector de confianza, nunca permisos efectivos por sí mismos.

**Inventario auditado de test files:** A–C 13; D 19; E 27; D/E 5; F 23; G personal 22; G cohortes 16 = **125 casos escritos**. En este entorno: **Node NOT RUN**, **TypeScript NOT RUN**, **Next build NOT RUN**, **QA sesiones/RLS NOT RUN**.

**Puertas de integración para el Frente 6, por prioridad:**
1. P0: usar un checkout completo aislado de la rama del Frente 3, ejecutar `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs` y corregir los casos FAIL reales antes de cherry-pick; el asterisco no debe expandirse a tests de otros frentes no disponibles.
2. P0: ejecutar `npm run typecheck`; validar contratos importados contra `competency-matrix`, `competency-view`, `development-plan`, Academia y Pasaporte originales.
3. P0: establecer barrera coherente de snapshot desde servidor y comprobar RLS/membresía/roles por usuario/empresa en cada lector. Misma hora no prueba snapshot atómico; no inventar timestamps.
4. P0: denegar exposición de gemelo organizacional sin política real contra diferencias de consultas superpuestas y verificación de tamaño/composición de cohorte.
5. P1: conectar F con `/pasaporte` y E con Academia solo cuando se cumplan los prerrequisitos. No publicar justificaciones privadas ni sumar decisiones Detroid directamente a niveles validados.
6. P1: regresión web y Android; verificar layout, latencias y coherencia entre las mismas lecturas.
7. P1: `npm run build` y E2E en QA. Sin despliegue, merge o activación por este frente.

**Corte de validación:** solo `GitHub READBACK/BRANCH ISOLATION: PASS`. El avance global Detroid permanece **27% (base documentada), alcance ampliado N/D**, sin aumento por commits ni pruebas no ejecutadas.


## Bloque H · Continuidad académica e integridad de entradas (revisión incremental)

**Objetivo:** garantizar que una práctica personal ya iniciada o devuelta para corrección no desaparezca del plan por quedar después de los primeros cincuenta candidatos del recomendador.

**Cambios**
- `lib/detroid/learning-recommendations.ts`: parámetro opcional `priorityActivityIds` para continuidad, limitado a IDs válidos, únicos, máximo 5000 y nunca capaz de omitir controles de publicación, prerequisitos, acceso, permiso de inicio, inscripción o entitlement. Solo puede adelantar propuestas que el motor D ya considera elegibles. Sin pistas de continuidad, conserva el orden del recomendador original.
- `lib/detroid/adaptive-learning-pipeline.ts`: extrae pistas de `started` y `needs_revision` del historial previamente obtenido por servidor, limitándolas a actividades que aún figuran en el catálogo. El historial completo sigue siendo validado por E; las pistas NO son permiso, inscripción ni calificación. Corrige el comportamiento de documentos rotos (sin arrays) para devolver errores de dominio en lugar de `TypeError`.
- `lib/detroid/learning-recommendations.ts`: antes de construir la tabla de cobertura, valida filas nulas y referencias no-array para rechazar entradas malformadas con `INVALID_COVERAGE_SNAPSHOT`.
- `tests/detroid-front3-recommendations.test.mjs`: ahora 23 casos, incluyendo continuidad posterior al top-50, permisos revocados, prerequisitos y cobertura malformada.
- `tests/detroid-front3-adaptive-pipeline.test.mjs`: ahora 11 casos, incluyendo continuidad con más de 80 actividades, historial de 120 actividades retiradas, licencia revocada, respuesta sin concesiones académicas y snapshots ausentes/malformados.

**Preservación de invariantes:** D puede considerar hasta 50 recomendaciones internas, E muestra por defecto 3 y máximo 5 pasos. `awardsCompetency=false`, `approvesReview=false`, `enrollsUser=false`; no se escribe evidencia, se abren cursos ni se emiten certificados. Un título retirado, sin licencia o bloqueado por prerequisito no se rescata con una pista de continuidad.

**QA de esta revisión:** 135 casos escritos en 7 archivos de tests (13 A–C, 23 D, 27 E, 11 D/E, 23 F, 22 G personal y 16 G agregado). **NODE NOT RUN, TYPECHECK NOT RUN, BUILD NOT RUN y QA RLS NOT RUN** porque el contenedor no tiene checkout del repositorio y no resuelve GitHub por DNS. Verificado por conector que el commit de revisión no tenía estados CI ni workflow runs de PR asociados; ausencia de CI no es señal de PASS/FAIL. Sin disparar GitHub Actions ni desplegar.

**Entregable al Frente 6:** ejecutar la suite de 135 pruebas en checkout aislado; inspeccionar los requisitos de snapshots consistentes bajo RLS; mantener desactivado el gemelo empresarial hasta garantizar protección contra diferencias de cohortes; reconciliar tipos/importaciones con las ramas vecinas, sin autoasignar cursos ni certificar competencias por decisiones simuladas.

**Detroid global:** conservar base reportada 27%, alcance ampliado N/D; sin incremento atribuido a este endurecimiento.


## Bloque I · Antibloqueo de recomendaciones por colas de revisión

**Problema confirmado por inspección estática:** cuando el catálogo contenía más de cincuenta prácticas y las primeras estaban en `submitted/under_review`, D priorizaba la cobertura académica, seleccionaba las primeras 50 y E después ocultaba esas propuestas. Una actividad publicada, elegible y todavía accionable al final del catálogo podía quedar invisible sin causa.

**Corrección implementada**
- `lib/detroid/learning-recommendations.ts` admite `deferredActivityIds` junto a `priorityActivityIds`. Hints de continuación autorizados se consideran primero; opciones accionables nuevas ocupan después las plazas; estados pendientes/revisados se reservan al final para que E los muestre como `withheldForHumanReview` cuando corresponda. Los hints NO conceden permisos ni convierten borradores en cursos iniciables.
- `lib/detroid/adaptive-learning-pipeline.ts` reconcilia por actividad la revisión más reciente de `AuthorizedAcademicHistory` **solo como prioridad**. `started` y `needs_revision+canRevise` se priorizan. `submitted`, `under_review`, `completed`, `reviewed`, `needs_revision+!canRevise` se difieren. E continúa validando revisiones duplicadas, discrepancias de versión, permisos, históricos y autorizaciones antes de emitir el plan. Cambios de estado obsoletos no se usan como hints activos.
- `lib/detroid/adaptive-academy.ts`: rechaza catálogos con `access`, `competencies` o `prerequisiteIds` malformados, y recomendaciones con título o `explanation` ausentes, con errores de dominio controlados.
- `lib/detroid/learning-recommendations.ts`: valida claves contra las 10 competencias canónicas, impide coerción numérica de IDs de catálogo y pistas, y rechaza duplicados/solapamientos de pistas diferidas/prioritarias.

**Reglas que permanecen**: 50 propuestas candidatas como máximo en la integración, 3 actividades visibles por defecto (máximo 5), sin saltos de inscripción/licencia, sin escritura académica y sin certificados. Los contadores `withheld...` se refieren a candidatos seleccionados por D, no a la totalidad del catálogo si excede 50; el integrador NO debe presentarlos como total global.

**QA propuesto en código:** nueva prueba del caso de 80 entregas en revisión con una actividad accionable posterior, verificación de la revisión más reciente, corrección denegada, permisos revocados y entradas malformadas. Inventario actual: A–C 13; D 28; E 29; D/E 14; F 23; G individual 22; G agregado 16 = **145 casos de prueba escritos** (siete archivos).

**Ejecución**: Node **NOT RUN**; TypeScript **NOT RUN**; build **NOT RUN**; permisos RLS E2E **NOT RUN** por falta de checkout completo y acceso GitHub desde el shell. No atribuir PASS de QA a inspección manual. Reconciliación GitHub/sha y aislamiento sí se verifican por conector.

**Pendiente crítico para Frente 6:** usar una lectura de servidor consistente para historial, cobertura y catálogo; probar las 145 aserciones, y revisar que la visualización diferencie "en espera de revisión" de "sin actividades". Solo después considerar UI, habilitación de funciones o despliegue. No editar PR #262, main ni producción desde esta rama.

**Avance Detroid:** 27% base previa; ampliado N/D, sin incremento certificado por esta revisión.


## Bloque J · Reconciliación semántica de evidencia revisada (corrección crítica)

**Hallazgo de revisión estática contra la fuente canónica real:** `lib/competency-matrix.ts` permite `level=1/2` con evidencias guiadas o automáticas, aun cuando existan tres casos distintos. El cálculo original de C declaraba `sufficient` a cualquier `validatedLevel!==null` con tres casos y D lo convertía en `reviewed_gap`. Esto podía presentar habilidades provisionales como si una revisión humana hubiese establecido la brecha. No modifica el motor canónico, sus niveles ni evidencias; corrige únicamente la INTERPRETACIÓN del Frente 3.

**Correcciones**
- `lib/detroid/competency-coverage.ts`: el estado `sufficient` y el indicador `belowTargetOnReviewedEvidence` exigen ahora `validatedLevel>=3` más tres casos. Los niveles 1–2 con evidencia se mantienen `incomplete`, y la brecha revisada pasa a `null`; ausencia de evidencia sigue siendo desconocimiento, no incapacidad. Valida integridad de filas canónicas y rechaza `candidateKey` duplicados, estados inválidos, referencias de competencia ajenas y simulaciones que pretendan otorgar crédito.
- `lib/detroid/learning-recommendations.ts`: revisa la coherencia del estado suficiente, casos independientes, nivel>=3 y target; comprueba aritméticamente el booleano `belowTargetOnReviewedEvidence` y exige `null` en los estados no suficientes. Ya no confía en un indicador de brecha contradictorio.
- `lib/detroid/competency-twin.ts`: un nivel 1/2 nunca alimenta `measuredGap`; los escenarios mantienen `futureValidatedLevel=null` y no pronostican competencia ni desempeño.
- Se corrigieron fixtures de D y D/E para usar nivel 3 con meta 4 cuando se prueba una brecha revisada.
- **Continuidad responsable:** el aprendizaje ya iniciado puede reanudarse aunque el objetivo de su competencia se haya cumplido por otra evidencia. D solo recupera esa propuesta desde `priorityActivityIds` tras verificar permisos, publicación, vigencia, catálogo, prerequisitos y licencia; su motivo es `goal_reinforcement`, nunca una brecha falsa.

**Regresión diseñada:** casos de tres evidencias automáticas guiadas con nivel 2, falsos objetivos, estados de revisión fabricados, duplicados de revisión, referencias corruptas y continuación de actividades ya iniciadas luego de alcanzar el objetivo.

**Límite deliberado:** nivel>=3 con tres casos es una condición conservadora para la evidencia revisada en la matriz vigente, no una afirmación de evaluación laboral, productividad o idoneidad para contratar. La reconstrucción futura de evidencias humanas más detalladas requiere decisión editorial y revisión del cálculo canónico, fuera del Frente 3. No sumar datos de Detroid a la historia académica.

**QA y entrega:** el repositorio fue inspeccionado por GitHub y los cambios se guardaron en la rama exclusiva. **Pruebas Node: NOT RUN; typecheck: NOT RUN; build: NOT RUN; sesiones RLS: NOT RUN**; ninguna cifra de pruebas escritas significa aprobación. El Frente 6 debe ejecutar la suite completa, verificar los nuevos casos contra el módulo canónico y rechazar integración pública sin pruebas de permisos. No se instaló SQL, no se tocó producción y PR #262 sigue DRAFT.

**Avance global:** el único dato base documentado sigue siendo 27%; alcance ampliado N/D sin crédito por código no certificado.


## Bloque K · Primera ejecución verificable en entorno aislado (2026-10-27)

**Resultado comprobado, distinto de pruebas solo escritas:** se reconstruyeron copias exactas (verificación SHA de blob Git) de tres módulos puros, más dos archivos de pruebas originales, mediante lectura del conector de GitHub. El shell local no tiene checkout completo ni acceso DNS a GitHub; para ejecutar se incluyó un `COMPETENCIES` estructuralmente idéntico con las 10 claves canónicas y, solo para TypeScript, declaraciones de tipos mínimas de módulos dependientes. Esto **no** sustituye el build o CI sobre el repositorio entero.

**Ejecución Node v22.16.0 con `--experimental-strip-types`: 48 PASS, 0 FAIL.**
- **23 pruebas originales** de `tests/detroid-front3-competency-twin.test.mjs` (SHA `2a8831b2a51a04e25ea1a34bcfc1bcb51bc39fdb`).
- **16 pruebas originales** de `tests/detroid-front3-competency-twin-cohort.test.mjs` (SHA `01c3ba2886b4ec0175710cdbc4c958e18640ce51`).
- **9 pruebas focalizadas adicionales locales** para `diagnoseCompetencyCoverage` (no añadidas al repositorio; se solapan en parte con la suite A–C ya existente).
- Fuente exacta C: `lib/detroid/competency-coverage.ts` SHA `5665c2595cb7bce78cc4daf58ee71fbec1ffb80f`.
- Fuente G individual corregida: SHA `35ff0106c7a0bcc5b6d9163289246ffa8350ec2a`.
- Fuente G corporativa corregida: SHA `09db8fd352c2a0fe7b41fba2070df73571d48bf6`.

**Hallazgos REALES de compilación de TypeScript (5.8.3, `strict=true`) y correcciones:**
1. `lib/detroid/competency-twin-cohort.ts`: TS2322, el campo `assignsTraining:false` se infería `boolean` en la proyección; corregido con `as const`. Tras `Array.isArray` se perdía la inferencia de `seats` y aparecían tres TS7006 (elemento y comparador). Restablecido el tipo estructurado en `authorizedSeats`. Commit `3706fca0a866d461715371fcffdc732d49e254d3`.
2. `lib/detroid/competency-twin.ts`: TS2322, los campos `false` de invariantes personales se ampliaban a `boolean`, y TS7006 en IDs por inferencia tras validar arreglos. Restablecido `typedScenarios` y `activityIds` tipados, campos literales `false as const`. Commit `73e440fabeab641f57dbabc7433e9a8e48654016`.

**Resultado de TypeScript aislado tras ambos cambios: PASS**, con `tsc --noEmit`, tipos de dominio dependientes simulados y los **tres módulos reales** mencionados arriba. Los SHA de contenido corregido registrados por el conector coinciden con los archivos que aprobaron las verificaciones locales.

**Estado que NO debe presentarse como certificado:**
- Suite completa de los 156 casos escritos en el repositorio: **NO EJECUTADA** (solo 39 originales ejecutados, más 9 focalizados locales).
- `npm run typecheck` de la aplicación: **NOT RUN**.
- Next build, pruebas e2e, autorizaciones RLS multiempresa y Android: **NOT RUN**.
- Gemelo empresarial: permanece sin API/activación hasta incorporar defensa contra consultas solapadas y revalidar sesión/roles reales en servidor.
- No se creó workflow de GitHub Actions, no hubo deployment ni merge. PR #262 sigue DRAFT.

**Handoff Frente 6:** revisar estos dos commits antes de integrar, obtener checkout completo, ejecutar `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs` y `npm run typecheck`, levantar las dependencias reales y asegurar test E2E multiempresa. La equivalencia de tipos simulados no acredita dependencias importadas no disponibles en este entorno.

**Avance de Detroid:** 27% documentado anteriormente; no recalcular por los PASS focales sin reconciliar el denominador y el resto de QA.


## Bloque L · Integridad verificable del Gemelo empresarial

**Hallazgo:** `simulateCohortLearningCapacity` calculaba agregados de cobertura suficiente basándose en `validatedLevel` e `independentCaseCount` sin reconciliar todas las referencias canónicas. Un snapshot malformado podía afirmar tres casos independientes aunque aportara cero referencias o careciera de fecha de revisión humana.

**Código corregido exclusivamente en `lib/detroid/competency-twin-cohort.ts`:**
- Cada fila canónica declara nombre idéntico al mapa `COMPETENCIES`, referencias únicas, no vacías y de tipo string.
- `evidenceCount` es un entero seguro no negativo y coincide con la longitud de `sourceRefs`; `independentCaseCount` no puede superar `evidenceCount`.
- `lastReviewedAt` es nulo o una fecha válida, nunca posterior al instante del snapshot.
- Si `validatedLevel>=3`, se exigen al menos tres casos independientes y una fecha de revisión humana presente. La función **rechaza** snapshots incoherentes: no los redondea ni convierte ausencia en fracaso.
- No cambia el cómputo de niveles original ni pretende certificar el servidor. El cliente no puede proporcionar identidades autorizadas, RLS ni el snapshot.
- Se mantiene supresión de celdas pequeñas, sin revelar personas ni niveles individuales. La mitigación ante consultas solapadas continúa bloqueando cualquier activación empresarial.

**Regresión:** se actualizó la fixture para reproducir el formato canónico real (`name`, `sourceRefs`, `lastReviewedAt`). Se añadieron cinco pruebas originales: `G-cohort-17` a `G-cohort-21`: contadores incoherentes, referencias duplicadas/vacías, fecha humana omitida o futura, nombre ajeno, nivel 3 sin casos suficientes.

**Evidencia ejecutada de este bloque:**
- Node v22.16.0: **53 PASS, 0 FAIL** en entorno local aislado, integrado por **44 pruebas originales** de ambos gemelos (`23+21`) y **9 casos focalizados locales** de cobertura.
- TypeScript 5.8.3 con `strict` y declaraciones estructurales mínimas de dependencias: **PASS**.
- SHA de blob Git del motor empresarial confirmado tanto localmente como en el conector: `d643c9736ad7b5f2e3de1cedb55dba05d114c98a`; pruebas cohortes: `651d76cfccfeb55073a4dcf304a6f59fac3fe3cb`.
- SHA de la fuente personal ejecutada: `35ff0106c7a0bcc5b6d9163289246ffa8350ec2a`; pruebas originales personales: `2a8831b2a51a04e25ea1a34bcfc1bcb51bc39fdb`; cobertura: `5665c2595cb7bce78cc4daf58ee71fbec1ffb80f`.

**Censo de código de pruebas escrito en la rama**: A–C 17; D 33; E 29; D/E 15; F 23; G personal 23; G cohortes 21; total **161 casos originales**. Originales ejecutados **44**; pendientes originales **117**; nueve focalizados externos no se suman al total de 161.

**Alcance real:** no existe checkout completo ni autenticación de base de datos en el shell: `npm run typecheck` del repositorio, Next build, E2E, RLS/tenancy y verificación anti-diferenciación de cohortes **NOT RUN**. Por tanto, la rama no está certificada para fusionarse ni activar el gemelo corporativo. El PR #262, `main` y producción se mantienen intactos. El 27% global documentado no cambia por estas pruebas aisladas.


## Bloque M · Fallo reproducido y corrección de evidencia duplicada en Gemelo individual

**Hallazgo replicado antes de modificar el código:** `simulateCompetencyDevelopment` aceptaba una proyección de Pasaporte con más casos independientes que referencias de evidencia y también aceptaba la misma `evidenceId` repetida dentro de la competencia. Se escribieron tres tests locales: dos revelaron el fallo (FAIL porque no se rechazaban datos corruptos) y uno confirmó el caso normal (PASS). La corrección se hizo primero en un sandbox y se reejecutó toda la suite local.

**Arreglo:**
- `lib/detroid/competency-twin.ts`: `independentCaseCount` no excede `canonicalEvidence.length`; cada referencia tiene un `evidenceId` de texto no vacío; las referencias por competencia son únicas. Ante corrupción lanza `INVALID_TWIN_BASELINE`, sin construir estimaciones de habilidad.
- `tests/detroid-front3-competency-twin.test.mjs`: caso normal de la fixture corregido para reflejar tres referencias canónicas reales cuando indica tres casos independientes; añadidos G24 (más casos que evidencias) y G25 (referencias duplicadas o vacías).
- Se preservan las reglas de privacidad, no escritura académica, no asignación de actividades y ningún pronóstico de desempeño.

**QA ejecutada de este bloque:** Node v22.16.0: **58 pruebas PASS, 0 FAIL** en aislamiento (25 G individual originales, 21 G corporativo originales, 9 casos locales focalizados C y 3 casos locales adicionales de integridad); TypeScript 5.8.3 estricto con tipos auxiliares: **PASS**. Los 2 nuevos casos originales del archivo G personal fueron ejecutados. Se verificaron los SHA de los archivos corregidos tanto en contenedor como en GitHub:
- motor G individual `19e092540f2b8824ec90ebe10d9fb877af2e2e7a`;
- test G individual `daed4accf05fdf23c1b628a2f7e9c02916db62ca`.
- commits `a75d7bbf67e9b6d297ec194287c4aa75c94f0ff8` y `d06c8f10da84be914d0fe8808962ee7d2054e464`.

**Conteo actualizado de casos originales en Frente 3:** A–C 17, D 33, E 29, D/E 15, F 23, G personal 25, G corporativo 21 = **163 escritos**; **46 originales ejecutados**, **117 originales pendientes**; 12 pruebas locales extra no se suman al inventario original de 163. **Typecheck completo, build, CI, RLS, E2E, QA Android: NOT RUN**. El uso de tipos estructurales auxiliares no garantiza integración real. No fusionar ni desplegar hasta pasar las puertas del Frente 6.

**Entorno y comandos:** `cd /mnt/data/detroid-front3-smoke && node --experimental-strip-types --test smoke.mjs tests/*.test.mjs`; `tsc --noEmit -p tsconfig.json`. Los logs y SHA se preservan como artefactos de conversación. Detroid permanece en 27% base documentada; alcance ampliado N/D.


## Bloque N · Diagnóstico canónico y revisiones Detroid: RED → GREEN en entorno aislado

**Revisión funcional reproducible (2026-10-27):** el contrato C permitió cinco combinaciones de evidencia canónica corrupta: conteos `evidenceCount` distintos de las referencias, casos independientes superiores a evidencia disponible, referencias duplicadas, nivel 3 sin revisión humana y nombres de habilidad fuera de `COMPETENCIES`. También aceptó cuatro enlaces Detroid falsificados: `reviewed_for_consideration` sin metadatos humanos, `pending_review` con `reviewId`, revisión posterior al snapshot y `provenance.sourceType` falso.

**Correcciones exactas de `lib/detroid/competency-coverage.ts`:**
- Validar instante de lectura, nombre canónico, unicidad y tipo de `sourceRefs`, concordancia de `evidenceCount`, cota de `independentCaseCount` y estado de revisión de nivel 3+.
- Validar `provenance.sourceType==='detroid_committed_decision'`, `sourceKey`, y separación estricta entre una propuesta pendiente y una revisión humana con ID, revisión y marca temporal anteriores o iguales a `view.readAt`.
- Errores deliberados `INVALID_CANONICAL_VIEW` y `INVALID_DETROID_COVERAGE_LINK`: sin escribir notas, evidencias, niveles ni permisos.
- Git blob de la fuente que pasó pruebas y fue registrado en GitHub: `487d06fd94a561a95fb1dc207ef3bf6bc304ab13`.

**Ejecución real de pruebas focalizadas:**
1. Estado inicial con cinco nuevas aserciones: **58 PASS / 5 FAIL**, mostrando los cinco defectos.
2. Corrigidos esos cinco, se agregaron cuatro aserciones: **63 PASS / 4 FAIL**.
3. Corregidos los cuatro problemas de revisión simulada: **67 PASS / 0 FAIL**.
4. `tsc --noEmit -p tsconfig.json` sobre tres módulos reales, con definiciones estructurales auxiliares de módulos no disponibles: **PASS**.

**Composición exacta de 67:** 25 pruebas originales del Gemelo individual, 21 originales del Gemelo corporativo y 21 aserciones focalizadas locales de C. Se añadieron nueve escenarios de regresión equivalentes a `tests/detroid-front3-competencies.test.mjs`, pero **no se ha ejecutado ese archivo original completo** ni las importaciones originales de la campaña.

**Inventario auditado en GitHub:** 172 tests definidos: A–C 26, D 33, E 29, D/E 15, F 23, G individual 25, G corporativo 21. **46 tests originales ejecutados**, **126 originales pendientes**. Las 21 focalizadas son auxiliares y no se suman a los 172.

**Evidencia del entorno**: `detroid-front3-qa-67-tests.txt`, `detroid-front3-qa-67-evidence.txt`; el registro conserva el RED → GREEN. **Sin checkout completo del repositorio:** TypeScript de toda la aplicación, `npm run build`, RLS/multiempresa, E2E/web/Android y CI siguen **NOT RUN**. El Frente 6 debe certificar estos puntos antes de activar la funcionalidad. No fusionar a PR #262 ni desplegar.

**Avance general de Detroid:** 27% previo como base no reevaluada; alcance ampliado N/D.


## Bloque O · Integridad académica transversal D–E–F, sin ejecutar CI remoto (2026-10-27)

**Regla de aislamiento:** solo la rama `feat/detroid-chat-03-competencias`; PR #262 en `detroid` DRAFT permanece intacto; sin cambios a `main`, producción, Stripe, Supabase remoto ni a archivos de otros frentes.

**Hallazgos inspeccionados y correcciones registradas:**
1. **D, matriz completa:** `recommendLearningActivities` admitía cualquier subconjunto no vacío de `coverage.competencies`. El contrato `diagnoseCompetencyCoverage` devuelve las diez competencias de `COMPETENCIES`. Ahora D exige exactamente diez claves distintas y canónicas; falla con `INVALID_COVERAGE_SNAPSHOT` si hay cobertura parcial.
2. **D, libro de evidencias:** D no comprobaba que `independentCaseCount` tuviera suficientes `sourceRefs`, ni duplicados ni estados incompatibles con ausencia de evidencias. Ahora exige referencias válidas y únicas, `independentCaseCount <= sourceRefs.length`, referencias para `incomplete` y ninguna para `no_evidence/pending_review`. Las fixtures D y D/E se alinearon a un número realista de fuentes.
3. **E, revisiones completas:** el selector comprobaba conflictos únicamente contra la revisión más reciente, por lo que una duplicación contradictoria en una revisión anterior podía quedar oculta. Ahora inspecciona todas las revisiones de cada actividad; rechaza el mismo número de revisión con contenido distinto (`CONFLICTING_ACADEMIC_REVISION`) y revisiones más nuevas con fecha anterior (`INCONSISTENT_ACADEMIC_CHRONOLOGY`). El orden de los eventos en la colección no afecta el resultado.
4. **E, explicación y fuentes:** rechaza motivos no reconocidos, motivos duplicados, referencias duplicadas/vacías, objetivos fuera de 1–4 y pretensiones de `documentedGap` cuando la evidencia no es suficiente. Nunca realiza inscripciones ni concede competencias.
5. **F, consistencia con el diagnóstico:** el Pasaporte privado no puede mostrar nivel 3+ como demostrado sin al menos tres casos independientes y `lastReviewedAt` presente. También rechaza nombres de competencia que no coincidan con `COMPETENCIES`. No modifica la matriz canónica.

**Regresión añadida en esta sesión:** 2 casos D de cobertura parcial; 3 D de soporte de evidencia; 3 E de cronología y revisiones antiguas; 3 E de explicación engañosa y referencias duplicadas; 3 F de niveles sin revisión humana, casos insuficientes o clave renombrada. **14 pruebas originales nuevas** respecto de las 172 anteriores.

**Inventario actual:** A–C 26; D 38; E 35; D/E 15; F 26; G individual 25; G corporativo 21. **Total 186 pruebas originales ESCRITAS**, no 186 aprobadas.

**QA pendiente, distinción necesaria:** hasta el bloque N había 46 pruebas originales ejecutadas en sandbox, más 21 pruebas focalizadas locales de cobertura (67 aserciones locales PASS). En el bloque O **NO se ejecutaron los 14 casos nuevos** ni las restantes pruebas D/E/F con sus dependencias originales; por lo tanto **140 de las 186 pruebas originales siguen sin ejecución registrada**. No se debe incrementar el contador de PASS ni cambiar la línea base general del 27%. El checkout completo sigue bloqueado por conectividad DNS al host GitHub desde el contenedor local; el conector API permite leer/escribir en la rama, pero no proporciona un checkout automáticamente ejecutable.

**Puerta de integración para Frente 6:**
```bash
node --experimental-strip-types --test tests/detroid-front3-*.test.mjs
npx tsc --noEmit
npm run build
```
Validar los scripts efectivos en `package.json` antes de correr el build; cubrir autorización real RLS, membresía de empresa, aislamiento y diferencia entre cohortes B2B antes de activar UI. No asumir que las pruebas A–O están en verde sin estos pasos. El gemelo corporativo sigue no habilitado públicamente.

**Últimos cambios:** `lib/detroid/learning-recommendations.ts`, `lib/detroid/adaptive-academy.ts`, `lib/detroid/passport-projection.ts`, sus respectivas pruebas D/E/F, y fixture D/E. Todos dentro del Frente 3; sin migraciones ni despliegue.


## Bloque P · Protección de invocación directa de Academia y fuentes de permisos

**Problema revisado contra código real:** el adaptador E `selectAdaptiveAcademyNext` puede ejecutarse separadamente de D. Aunque D valida el catálogo, E admitía competencias fuera de la matriz canónica cuando aparecían tanto en la propuesta como en el catálogo, y no exigía campos booleanos auténticos a `item.access`. Una propiedad como `canStart:'true'` era truthy y, si el resto de condiciones coincidía, podía entrar en el conjunto de acciones. También se aceptaban elementos completados/prerrequisitos de tipo numérico por coerción de expresiones regulares en D.

**Cambios registrados en la rama exclusiva:**
- E valida identificador, versión, fuente-tipo coherente, competencias contra `COMPETENCIES`, unicidad de competencias y prerequisitos, publicación, fecha, título y `featureEnabled` booleano en TODAS las filas recibidas.
- E exige permiso de `canView`, `canStart`, `entitlementActive` de tipo boolean, `enrollment` dentro de los valores permitidos y sujeto/organización correspondientes al lector. Valores `false` auténticos siguen teniendo comportamiento normal de no autorizar la actividad, no son interpretados como errores.
- E valida `completedItemIds` y prerequisitos como cadenas sintácticamente válidas, únicas y sin referencia a sí mismo, y rechaza recomendaciones con competencias ajenas a la matriz.
- D rechaza prerequisitos numéricos, así como `completedItemIds` numéricos o duplicados; antes la expresión `ID.test(number)` admitía el número como cadena implícita.
- Sin automatizar inscripciones, puntajes, asignaciones, certificados o lecturas sin RLS.

**Regresiones escritas:** cinco nuevas E36–E40 (competencia ficticia en catálogo o propuesta, historial de completados numérico/duplicado, prerequisitos malformados, IDs de rutas), tres E41–E43 (booleans falsificados, fuente-tipo/feature flags y cruce multiempresa) y dos D de coerción de prerequisitos y completados. **10 pruebas nuevas escritas**.

**Censo actual:** A–C 26; D 40; E 43; D/E 15; F 26; G individuo 25; G cohortes 21 = **196 pruebas originales escritas**. De sesiones previas constan **46 pruebas originales ejecutadas** y 21 focalizadas auxiliares PASS en un sandbox aislado; **150 originales no tienen ejecución registrada**. En este bloque no fue posible ejecutar los tests nuevos: el contenedor no tiene checkout Git y github.com no resuelve por DNS; las APIs del conector son accesibles para lectura/escritura pero no ejecutan Node. **No afirmar PASS de TypeScript o tests de este bloque.**

**Puerta exacta para Frente 6, contrastada con el package.json real:** `npm run typecheck`, `npm run build`, y `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs`. El build ejecuta además sus propias validaciones `prebuild`; QA RLS y aislamiento multiempresa deben ejecutarse con lectores/credenciales de ensayo autorizados, nunca desde este PR. No GitHub Actions pago ni CI remoto iniciado. Respetar PR #262 DRAFT y no fusionar/desplegar.

**Avance global:** 27% documentado; cualquier incremento requiere conciliación técnica de Frente 6 y pruebas reales.


## Bloque Q · Cobertura completa de pruebas funcionales en entornos aislados (2026-10-27)

**Evidencia nueva comprobada en esta sesión, sin CI de pago:** se recuperaron por GitHub los módulos fuente y las siete suites originales del Frente 3 y se ejecutaron **150 aserciones de los archivos originales** A–C/D/E/D–E/F mediante un evaluador JS aislado en memoria que eliminó exclusivamente las anotaciones TypeScript de copias, reprodujo dependencias reales importadas (matriz, pasaporte, motor, escenario, mapeo) y adaptó `node:test`/`node:assert` a un verificador acotado. Resultados: **A–C 26/26 PASS; D 40/40 PASS; E 43/43 PASS; D/E 15/15 PASS; F 26/26 PASS**, sin errores observados. En A–C el primer intento quedó bloqueado por alias de test `MAPPING` ausente en el adaptador; se corrigió ese alias **solo en memoria** y la ejecución completa pasó 26/26. El fallo del adaptador no se atribuye al código de la rama.

**Evidencia anterior cotejada con el HEAD actual:** G individual **25 PASS** y G corporativo **21 PASS** bajo Node 22.16 con copias exactas verificadas por SHA; los blobs de módulos y tests no han cambiado: `19e092540f2b8824ec90ebe10d9fb877af2e2e7a`, `daed4accf05fdf23c1b628a2f7e9c02916db62ca`, `d643c9736ad7b5f2e3de1cedb55dba05d114c98a`, `651d76cfccfeb55073a4dcf304a6f59fac3fe3cb`.

**Censo conciliado:** 26+40+43+15+26+25+21 = **196 pruebas originales escritas y con alguna ejecución aislada registrada**. No se generaron ni modificaron pruebas o módulos funcionales en el bloque Q: el objetivo fue convertir la deuda de verificación de 150 casos en evidencia comprobable. Las 21 pruebas auxiliares focalizadas históricas de cobertura no se suman al total de 196.

**Limitaciones obligatorias:** el evaluador aislado de las 150 no ejecutó `node:test` ni `node:assert/strict` nativos, sino un adaptador mínimo (incluye comparación profunda vía serialización JSON, distinta de `deepStrictEqual` para tipos especiales). Tampoco ejecutó el compilador TypeScript de toda la app, Next build, RLS, pruebas reales multiempresa, E2E ni Android. Los 46 casos G fueron ejecutados con Node pero en otra sesión/entorno. Por ello **NO afirmar que `npm test`, `npm run typecheck` o `npm run build` pasaron ni que la rama está certificada para fusionar o desplegar**.

**SHA de suites bajo ejecución nueva:** A–C `98b4e673edbe8d2387a0d8176be9e835316d1078`; D `698be601250bae6eaedab13fec2c395b203a1507`; E `163fac249be0c17e5bba3c55738fe225b51f5557`; D/E `e27b2e86224bb5a5162cadd0baa310b5c8a6f6c1`; F `91d9acd98a81653060e289616ddd3b3f8ad1d4e9`.

**Siguiente puerta del Frente 6:** en checkout completo realizar `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs`, `npm run typecheck`, `npm run build`, y QA de seguridad RLS y aislamiento multiempresa. Revalidar contraste de cohortes antes de habilitar públicamente. `main`, `detroid`, PR #262 DRAFT y producción continúan fuera de alcance. Avance global: **27% base documentada, sin cambio certificado**.


## Bloque R · Permisos booleanos estrictos y reconciliación funcional (2026-10-27)

**Hallazgo:** las guardas de `canRecommend`, `canReadPassport`, `canReadDetroidReviews` y `canRead` dependían de truthiness. Con un snapshot mal tipado podían pasar cadenas como `"true"` o el número `1`. El adaptador E también aceptaba un `requiresUserAction` truthy en una recomendación. No es prueba de una evasión de RLS: estos motores consumen snapshots autorizados construidos en servidor y siguen dependiendo de que el servidor valide credenciales y pertenencia real.

**Corrección implementada solamente en Frente 3:** se exige `=== true` para los permisos en `learning-recommendations.ts`, `adaptive-academy.ts`, `passport-projection.ts`, `competency-coverage.ts`, `reviewed-competency-links.ts` y `decision-signals.ts`. E exige `rec.requiresUserAction === true`. Las variantes no booleanas lanzan `FORBIDDEN` o `STALE_RECOMMENDATIONS` y no generan propuestas privadas.

**Regresión añadida:** A–C +1, D +1, E +2, F +1. Censo nuevo de tests en la rama: A–C **27**, D **41**, E **45**, D/E **15**, F **27**, G individual **25**, G cohortes **21** = **201 pruebas originales escritas**.

**Ejecución aislada repetida en este bloque:** A–C **27/27 PASS**, D **41/41 PASS**, E **45/45 PASS**, F **27/27 PASS**; **140 PASS, 0 FAIL** usando código real del conector GitHub con anotaciones TypeScript eliminadas solo en memoria y un adaptador mínimo de `node:test`/`node:assert`. No son resultados de la suite nativa de Node. Para D/E **15 PASS** y gemelos **46 PASS** se conserva evidencia de ejecuciones anteriores; no se reejecutaron esas 61 en este bloque. **201/201 con alguna ejecución aislada documentada**, no CI integrado.

**Limitaciones / bloqueo:** sin checkout completo debido a resolución DNS fallida del contenedor; no se pudo ejecutar `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs` ni `npm run typecheck` ni `npm run build`. Tampoco se verificaron RLS, autorización multiempresa o E2E reales. No hubo despliegue, merge, migración ni CI pagado. PR #262 debe seguir DRAFT e intacto. El porcentaje global Detroid se mantiene en **27% previo no recertificado**.


## Bloque S · Gemelos digitales y comprobación cruzada D/E (27/10/2026)

**Objetivo:** completar los invariantes de autorización explícita de los gemelos G individual/corporativo, comprobar la procedencia humana de niveles demostrados y repetir las pruebas de interacción D/E; **sin** modificar `detroid`, PR #262, `main`, producción, Stripe o Supabase remoto.

**Correcciones implementadas en rama exclusiva:**
- `lib/detroid/competency-twin.ts`: `viewer.canInspectOwnDevelopment` y `step.requiresUserAction` requieren valor booleano `true`; no admiten cadenas `"true"` ni `1`. La línea base rechaza `canonicalValidatedLevel >= 3` a menos que tenga al menos tres casos independientes y `lastReviewedAt` canónico válido, no posterior al instante del Pasaporte. No convierte sugerencias de formación en certificaciones.
- `lib/detroid/competency-twin-cohort.ts`: `viewer.canReadAggregateLearningCoverage === true` obligatorio. La protección existente de celdas pequeñas y resultados agregados se mantiene.
- `tests/detroid-front3-competency-twin.test.mjs`: fixture individual ahora incluye `lastReviewedAt` de diagnóstico humano, igual que el contrato real de Pasaporte. Dos pruebas nuevas G26/G27 (autorizaciones no booleanas, banderas de actividad falsificadas y nivel 3 sin revisión humana suficiente).
- `tests/detroid-front3-competency-twin-cohort.test.mjs`: prueba G-cohort-22 para negar permisos empresariales no booleanos.

**Evidencia funcional ejecutada con herramientas de evaluación JS aisladas, no Node nativo:** G individual **27/27 PASS**; G corporativo **22/22 PASS**; integración D/E **15/15 PASS** reejecutada sobre el código actual. El entorno elimina anotaciones TypeScript **en memoria**, utiliza un adaptador de `node:test` y compara objetos serializados, por lo que NO es idéntico a la suite `node --test`.

**Censo actual total de pruebas originales:** A–C 27, D 41, E 45, D/E 15, F 27, G individuo 27, G cohortes 22 = **204 pruebas originales**, cada una con alguna ejecución funcional aislada registrada entre bloques R/S. En este bloque se reejecutaron las 49 pruebas G y 15 D/E (**64 PASS**, **0 FAIL**); las 140 de A–C/D/E/F quedaron verificadas en el bloque R sobre el código correspondiente, sin nuevas modificaciones de esos módulos posteriores. **No afirmar un único `npm test` de 204 casos.**

**Limitaciones críticas:** el checkout remoto continúa bloqueado por DNS de GitHub en el contenedor, por lo que `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs`, `npm run typecheck`, `npm run build` y QA RLS multiempresa/E2E todavía **NO se han ejecutado**. El sistema de pruebas actual no hace verificación de tipos reales ni prueba de acceso efectivo a Supabase. Prohibido fusionar/desplegar con solo estas verificaciones.

**Puerta próxima del Frente 6:** obtener checkout local con las dependencias de `package.json`, ejecutar test runner nativo, TypeScript completo, Next.js build y pruebas reales RLS con cuatro usuarios QA aislados; después reconciliar con los otros cinco frentes. El avance global de Detroid se mantiene en 27% documentado sin incremento certificado.


## Bloque T · Validación canónica de estados y rangos de competencia (2026-10-27)

**Hallazgo reproducido antes del cambio:** `diagnoseCompetencyCoverage` aceptaba tres snapshots canónicos imposibles: `validatedLevel=7` (con evidencia y revisión declarada) y proyectaba `sufficient`; `requiredLevel=99`; y `coverageState='graded_and_verified'` no perteneciente al contrato. En los dos últimos supuestos seguía proyectando `no_evidence`. No deben confundirse estos bugs de validación con una concesión real de credenciales ni con una evasión probada de autorización de backend.

**Solución aplicada únicamente a la rama de Frente 3:** `lib/detroid/competency-coverage.ts` ahora valida `validatedLevel` como `null` o entero entre 1 y 4; `requiredLevel` como `null` o entero entre 0 y 4; `coverageState` únicamente como `'sufficient'`, `'insufficient'` o `'pending_review'`; y exige coherencia entre nivel presente y estado `'sufficient'`. Los registros corruptos lanzan `INVALID_CANONICAL_VIEW` sin conceder competencias, certificados o asignaciones.

**Regresiones persistidas:** tres casos nuevos en `tests/detroid-front3-competencies.test.mjs`, que incluyen niveles fraccionarios, fuera de rango y falsificados, estados no canónicos y contradicciones entre nivel y estado. La fixture positiva modela una competencia de nivel 1 con una referencia canónica para verificar continuidad legítima.

**RED → GREEN y pruebas aisladas:**
- Antes del parche: los tres snapshots corruptos fueron **aceptados** al evaluar el módulo real recuperado vía GitHub y adaptado de TypeScript a JS en memoria (RED reproducido).
- Después del parche: **9/9 comprobaciones focalizadas PASS** (incluidas tres lecturas válidas y seis negativas).
- Después de registrar las regresiones: suite original A–C completa **30/30 PASS, 0 FAIL** mediante adaptador de `node:test` en V8, a partir de archivos reales recuperados por conector GitHub; las transformaciones TS→JS se hicieron solo en memoria. Blob de `competency-coverage.ts`: `0a0096c17bd2ca3f92426b512625a2cfb967bdb4`; blob del test: `9dd1f1600c81308dfb151385699a17210ded5982`.
- Censo de pruebas originales escritas: A–C 30, D 41, E 45, D/E 15, F 27, G individuo 27, G cohortes 22 = **207**. Las 177 restantes tienen ejecución aislada anterior documentada (bloques R–S), pero no se repitieron en este bloque.

**Bloqueo de QA nativa:** El contenedor presenta Node v22.16.0 y `tsc`, pero no resuelve DNS externo hacia GitHub; no existe checkout del repositorio ni dependencias completas locales. Se inició un directorio temporal de pruebas locales, pero **NO se ejecutó** `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs`, `npm run typecheck`, `npm run build`, E2E ni RLS multiempresa. No convertir los 30 PASS aislados en certificación de integración ni en porcentaje global. No se iniciaron Github Actions ni sandboxes con costo.

**Requisitos para Frente 6:** checkout íntegro en un entorno autorizado; ejecutar las **207** suites originales mediante Node nativo, typecheck estricto y build de Next; probar permisos de usuario/empresa con RLS real y prevenir consultas repetidas de cohortes que revelen celdas suprimidas. Mantener PR #262 DRAFT; no fusionar ni desplegar. **Avance global: 27% previo documentado, no reestimado.**


## Bloque U · Integridad de TODO el historial de revisiones humanas (2026-10-27)

**Defecto real reprodu­cido (RED):** `reviewedCompetencyLinks` comparaba una revisión con `latest` (solo la revisión de mayor número). Una revisión anterior en conflicto podía ocultarse detrás de la revisión más nueva. Ejemplo: revisión 2 aceptada seguida de dos objetos contradictorios con revisión 1. También admitía una revisión 2 con `reviewedAt` anterior a la fecha de revisión 1. Ambos casos se aceptaban incorrectamente en la fuente exacta recuperada de GitHub, evaluada en memoria sin modificar ramas ajenas.

**Solución guardada solo en la rama `feat/detroid-chat-03-competencias`:** `lib/detroid/reviewed-competency-links.ts` conserva un `Map<candidateKey,Map<revision,review>>`, inspecciona todas las versiones (incluidas las superadas), rechaza contradicciones de la misma revisión con `CONFLICTING_REVIEW_REVISION`, y verifica que fechas de las revisiones no retrocedan al ordenarlas por `revision` (`INCONSISTENT_REVIEW_CHRONOLOGY`). Sigue permitiendo revisiones idénticas repetidas, orden de llegada invertido y marcas temporales iguales en versiones consecutivas. El resultado visible sigue siendo solo la última revisión autorizada, sin convertir aceptación en competencia ni certificado. SHA blob final: `f3db1286402baa19092a46603dd8d5b934070eec`.

**Regresión:** se añadieron dos `test(...)` originales permanentes en `tests/detroid-front3-competencies.test.mjs`, para conflicto oculto bajo revisión más nueva y retroceso de marca temporal, en orden directo e inverso. Blob final de la suite: `f3dcc2af211772e46dcb242c800bf682cb0e16f7`.

**Comprobación aislada:** antes del parche los dos casos de historial corrupto se aceptaban (RED); después, **5/5 casos focalizados PASS** (dos negativos y tres rutas válidas). Se reejecutó la suite completa A–C **32/32 PASS, 0 FAIL** con fuentes auténticas del repositorio, anotaciones TypeScript retiradas solo en memoria y un mini adaptador de `node:test`/`node:assert`. El resultado no certifica ejecución en Node nativo ni equivalencia integral con `assert.deepStrictEqual`.

**Censo en GitHub:** A–C 32; D 41; E 45; D/E 15; F 27; Gemelo individual 27; Gemelo cohortes 22 = **209 pruebas originales escritas**. Las 177 pruebas restantes cuentan con evidencia de ejecuciones aisladas en bloques anteriores, pero no se reejecutaron en este bloque. Las 209 **no** se ejecutaron juntas en el runner oficial.

**Puertas bloqueadas:** un checkout íntegro y dependencias reales, `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs`, `npm run typecheck`, `npm run build`, E2E, RLS multiempresa, controles antidiferencia entre cohortes. El contenedor local actual no resuelve github.com y no hay checkout completo. No se disparó GitHub Actions ni Vercel sandbox con posibles costos. **No fusionar/desplegar** hasta certificación del Frente 6. PR #262 continúa DRAFT con base `fd8be3ca651be71040e143ce688a525cc404cf45`.

**Avance Detroid:** permanece en 27% como cifra previamente documentada sin recertificación; este bloque aporta integridad y cobertura, no nuevos puntos de aceptación.


## Bloque V · Integridad de origen y primer control con Node nativo (27/10/2026)

**Defecto antes del parche:** `reviewedCompetencyLinks` aceptaba `DecisionSignal` cuyo `provenance.sourceType` no era `detroid_committed_decision`, o `provenance.simulated` era `false`, así como `candidateKey` / `independentKey` vacíos, porque solo contrastaba `sourceKey`. Se reprodujo aceptación indebida en cinco variantes antes de la corrección. Esto no demuestra una vulneración RLS del servidor, pero sí un fallo de validación del contrato privado B.

**Corrección:** se endureció `lib/detroid/reviewed-competency-links.ts`: se valida que `signals` y `reviews` sean arrays; cada señal tenga sujeto/organización autorizados, identificadores obligatorios no vacíos, `scenarioVersion` entero positivo, competencia canónica y origen `detroid_committed_decision` con `simulated===true` y `sourceKey===candidateKey`. Se mantienen las salvaguardas previas sobre revisión histórica, relojes, no otorgar crédito académico y múltiples correcciones humanas. Blob exacto: `385b05f9954afec2566cf24edfbabdbced785480`.

**Regresión GitHub:** tres casos nuevos en `tests/detroid-front3-competencies.test.mjs` (origen falsificado, identificadores/versiones inválidos y snapshots ausentes). Inventario original del Frente 3: A–C **35**, D 41, E 45, D/E 15, F 27, G individual 27, G cohortes 22: total **212 pruebas escritas**.

**Evidencia de verificación:**
- 17/17 casos focalizados PASS sobre el archivo exacto con adaptación JavaScript en memoria para rutas de validación y lectura.
- Se reconstruyó **exactamente** el archivo TypeScript de GitHub en un directorio temporal de contenedor y se verificó su identidad con `git hash-object` = `385b05f9954afec2566cf24edfbabdbced785480`.
- Se ejecutaron **9/9 casos focalizados PASS en el runner nativo de Node v22.16.0**: `node --experimental-strip-types --test tests/review-link-native.test.mjs` en `/mnt/data/detroid-front3-native`; TAP grabado en `/mnt/data/detroid-front3-native-node-tap.txt`. Incluye escenarios positivos, revisión humana, revisión duplicada, cronología invertida, origen falsificado, IDs vacíos, entradas ausentes y permiso no booleano.
- Se ejecutó **`tsc --noEmit -p tsconfig.json` PASS con TypeScript 5.8.3** sobre el archivo original recuperado con las diez claves oficiales de la matriz y tipos estructurales locales para `DecisionSignal`. Esto **NO** sustituye el typecheck de la aplicación completa.

**Limitaciones:** el contenedor no puede resolver DNS hacia github.com y no hay checkout íntegro de Garciloga. Las 9 pruebas nativas son focalizadas y NO constituyen ejecución nativa del conjunto de **212** pruebas originales. Sigue pendiente: `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs`, `npm run typecheck`, `npm run build`, RLS multiempresa, validación de cohortes, E2E, reconciliación del Frente 6. **No fusionar, desplegar ni incrementar el 27% global sin certificación.**


## Bloque W · Comparación UTC a microsegundos en todo Frente 3 (2026-10-27)

**Defecto demostrado bajo Node 22 nativo:** al comparar revisiones de un mismo candidato, `Date.parse('2026-10-26T19:00:00.123900Z') === Date.parse('2026-10-26T19:00:00.123100Z')`: JavaScript pierde los microsegundos, permitiendo una reversión de cronología (revision 2 anterior a revision 1). El sistema aceptó el historial incoherente antes de la corrección; fue probado sobre un archivo TypeScript recuperado y verificado con hash Git exacto.

**Implementación:** se añadió `lib/detroid/utc-precision.ts` con `normalizedUtcMicros`, `utcBefore` y `utcAfter`. Acepta ISO UTC con 0–6 dígitos de fracción, normaliza a 6 dígitos y ordena cadenas UTC normalizadas sin perder microsegundos. Los consumidores siguen siendo responsables de validar fechas reales, permisos, origen y frescura. Se conectó el helper en 7 contratos del Frente 3: `reviewed-competency-links.ts`, `competency-coverage.ts`, `passport-projection.ts`, `learning-recommendations.ts`, `adaptive-academy.ts`, `competency-twin.ts` y `competency-twin-cohort.ts`, incluidos límites estrictos de lectura, fechas de actividad, corrección de revisiones y ventana de 120 segundos. Ni `detroid` ni `main` se modificaron.

**QA nativa verificable:** se creó `tests/detroid-front3-utc-precision.test.mjs` con **11 casos Node nativos**. Más 11 casos focalizados del módulo original de revisiones humanas (en archivo de QA local sin commit) = **22/22 PASS** al ejecutar `node --experimental-strip-types --test` desde `/mnt/data/detroid-front3-native`. `tsc --noEmit -p tsconfig.json` dio **PASS** sobre el módulo real de revisión y el helper, con tipados estructurales de dependencias locales (no full app). TAP: `/mnt/data/detroid-front3-w-native-tests.txt`. SHA Git exactos comprobados localmente:
- helper TypeScript: `28d489452abf287c28712a6836e54cad35b27fe4`
- módulo revisiones: `420eb14b1f3869d60fda67b042ea4591e6b0855e`
- suite W nativa: `030fd1e719e1da94ca3f1f7c42b30559eba28558`.

**Pruebas originales, tras integrar regresiones temporales:** A–C **39/39 PASS**; D **43/43 PASS**; E **47/47 PASS**; D/E **15/15 PASS**; F **28/28 PASS**; Gemelo personal **28/28 PASS**; Gemelo corporativo **23/23 PASS**. Son **223/223 ejecuciones funcionales aisladas PASS**, usando el TypeScript real de cada módulo y sus tests originales recuperados por el conector GitHub, con transformación de tipos solo en memoria y una implementación mínima de `node:test`/`node:assert`. Las 11 pruebas W sí se ejecutaron con el runner Node nativo. Total autorado en GitHub **234 tests originales** (= 223 + 11). No atribuir a Node la ejecución aislada de 223 tests, ni sumar dos veces las 11 pruebas focalizadas de QA local.

**Regresiones nuevas en los módulos:** A–C +2 (barreras de lectura y revisión en microsegundos), D +2 (disponibilidad y frescura exacta), E +2 (futuro y cronología de eventos), F +1 (evidencia académica futura), G individual +1 y G corporativo +1 (revisión futura). Comportamiento: datos fechados un microsegundo después del corte de lectura se rechazan, comparaciones de actividad mantienen semántica inclusiva/exclusiva, y no se genera certificación, calificación, predicción laboral ni asignación automática por estas lecturas.

**Límites y siguiente puerta:** no hay checkout completo debido a DNS externo bloqueado en el contenedor. Permanecen **sin ejecutar** en integración: `node --experimental-strip-types --test tests/detroid-front3-*.test.mjs` contra todas las dependencias del repo, `npm run typecheck`, `npm run build`, E2E y pruebas RLS multiempresa/consultas diferenciales de cohortes. No GitHub Actions de pago, ni Vercel sandbox, despliegue, migración, mezcla de ramas o cambios en producción. PR #262 permanece DRAFT. El **27% global** continúa como cifra histórica sin nueva certificación hasta Frente 6.

## Maestro 3 · 27 oct 2026 — primera ejecución en checkout integral

**Contexto:** por primera vez se trabajó sobre un clon real de `Garciloga/codezero` (`npm ci`, Node 22.23.4), no sobre copias reconstruidas. Rama `feat/detroid-chat-03-competencias`, base `32815b0`.

**Hallazgo real (FAIL → PASS):** `npm run typecheck` fallaba con 9 errores TS7006 (parámetros `any` implícitos) en `lib/detroid/adaptive-academy.ts` (7) y `lib/detroid/learning-recommendations.ts` (2), más un TS2345 latente al tipar `coverageByKey.has`. Se anotaron los callbacks (`string`/`unknown`) sin cambiar lógica ni validaciones. `tsc --noEmit`: **0 errores**.

**Pruebas ejecutadas realmente:** `node --experimental-strip-types --test tests/*detroid*.test.mjs` → **366/366 PASS** (28 archivos). Esto convierte en ejecutadas las suites que antes figuraban como NOT RUN.

**Suite global del repo:** no termina en 280 s (timeout). Antes del corte, 3 fallas **ajenas a Detroid** e idénticas en la rama 04: isotipo de marca, menú compacto y traducciones (`all detected authored strings have three translations`). No se tocaron.

**Sin cambios funcionales** en matriz canónica, motor académico ni escenarios del maestro 1. Sin migraciones, SQL remoto, RLS, merges ni despliegues. PR #262 sigue DRAFT.

**Contrato pendiente con Frente 04:** la rama 04 no contiene `adaptive-academy`, `learning-recommendations`, `competency-coverage`, `competency-twin*`, `passport-projection`, `decision-signals` ni `reviewed-competency-links`. Las recomendaciones formativas por equipo (04) deben consumir estos módulos mediante un contrato versionado que se documente antes de conectar las ramas; no se duplicaron.

## Contrato de integración con Frente 04 — `CompetencyCatalogPort` (propuesto, no conectado)

Frente 04 publicó `detroid.enterprise.team-recommendations/v1` (commit `05b7420` en `feat/detroid-chat-04-corporativo`), que entrega `activityKey` + porcentaje k-seguro **sin competencias**. Para una v2, esta rama sería la única fuente de competencias:

- Puerto de solo lectura `CompetencyCatalogPort.resolve(activityKey) → { competencyKeys: CompetencyKey[]; matrixRevision: string } | null`, implementado aquí sobre la matriz canónica (`COMPETENCIES`) y el catálogo ya usado por `learning-recommendations` / `adaptive-academy`. Sin copia de la matriz en 04.
- 04 debe rechazar claves fuera de la matriz y revisiones de matriz distintas entre lectura y respuesta (mismo patrón `catalogRevision` que `adaptive-academy`).
- Una sugerencia de equipo **no** es evidencia: no entra en pasaporte, gemelo ni cobertura verificada. Como mucho, señal candidata (`evidence-candidates`) sujeta a revisión humana.
- Agregados de equipo nunca vuelven a perfiles individuales (evita reidentificación).

Estado: **implementado en esta rama; no conectado a 04**. Conectar requiere integrar ambas ramas en un mismo árbol y ejecutar las dos suites juntas.

### Implementación `competency-catalog-port.ts` (contrato `detroid.competencies.catalog-port/v1`)
- `MATRIX_REVISION`: huella SHA-256 (32 hex) de las claves de `COMPETENCIES` en `lib/competency-matrix.ts`; cambia si la matriz cambia. No hay copia de la matriz.
- `createCompetencyCatalogPort(catalog, organizationId, now)`: exige snapshot completo de la misma organización, revisión válida y lectura de ≤2 min (mismo criterio que `learning-recommendations`). Cualquier clave fuera de la matriz, duplicados, competencias vacías o publicación desconocida rechazan **todo** el snapshot.
- `resolve(activityKey)`: solo actividades `published` + `featureEnabled`; devuelve claves canónicas ordenadas, ambas revisiones, `kind:'formative_context'`, `isEvidence:false`. Borradores, archivadas, deshabilitadas o desconocidas → `null`.
- `assertCurrent(matrixRevision, catalogRevision)`: el consumidor lo llama antes de responder para detectar deriva entre lectura y respuesta.
- Objeto congelado y copias defensivas.
- Pruebas: `tests/detroid-competency-catalog-port.test.mjs` **7/7 PASS**; suite Detroid **373/373 PASS**; `tsc` 0 errores.
- **BLOCKED:** lector SQL/RLS del catálogo por organización. Sin migraciones remotas.

## Integración local 03 + 04 — team-recommendations v2 (27 oct 2026)

**Rama:** `local/detroid-integracion-03-04` (solo local, **no empujada**). Parte de `04` en `05b7420` y fusiona `03` en `fca5096`, sin conflictos. Ninguna de las dos ramas originales fue modificada.

**Conexión:** `lib/detroid/enterprise/team-recommendations.ts` añade `enrichTeamRecommendations` y `teamRecommendationServiceV2` (contrato `detroid.enterprise.team-recommendations/v2`). v1 queda intacta.
- v2 toma el reporte v1 ya autorizado y k-seguro y agrega `competencyKeys` resueltas por `CompetencyCatalogPort` desde la matriz canónica. No hay copia de la matriz.
- Las actividades que el catálogo de competencias ya no resuelve se descartan; nunca se inventan.
- Un puerto de otra organización o con revisiones inconsistentes se rechaza.
- `assertCurrent` detecta deriva entre lectura y respuesta. Hay una tercera revalidación del permiso `review` del equipo después de leer el puerto.
- La salida mantiene `awardsCompetency:false` y marca `provenance` (contrato, `matrixRevision`, `catalogRevision`).

**Pruebas en árbol integrado:** `tests/detroid-integration-team-recommendations-v2.test.mjs` **6/6 PASS**. Suites Detroid combinadas **644/644 PASS** (los archivos compartidos cuentan una vez). `tsc` 0 errores.

**Pendiente para fusionar de verdad:** decidir la estrategia (merge de 03 en 04, o ambas hacia una rama de integración en remoto) y correr CI. **BLOCKED:** lectores SQL/RLS de revisiones selladas y catálogo por organización, y la prueba de revocación concurrente. Sin migraciones remotas.
## Maestro 3 · 27 oct 2026 — índice de contratos para el maestro 4 (punto 10)

**Nuevo:** `lib/detroid/presentation-contracts.ts` (`COMPETENCY_PRESENTATION_CONTRACTS`), con 10 salidas: vista canónica, cobertura, pasaporte, gemelo, gemelo de cohorte, plan adaptativo, puerto de catálogo, recomendaciones, señales de decisión y vínculos revisados. Cada una con productor, tipo, versionado, audiencia, privacidad y cómo presentar estados delicados (p. ej. "nivel 0 = sin evidencia suficiente, no incapaz"; señales candidatas nunca como competencia verificada).

**Versionado:** 6 con `contractVersion` (dos con discriminador `kind`), 1 con `contract` (puerto de catálogo) y 3 sin versión marcados como hueco explícito (recomendaciones, señales, vínculos revisados). No se cambió la forma de ninguna salida.

**Pruebas:** `tests/detroid-presentation-contracts.test.mjs` **4/4**; fallan si una entrada apunta a un export inexistente, si `contractVersion` o el discriminador no aparecen en el productor, si el contrato del puerto difiere del valor real o si aparece una salida sin versión no declarada. Suite Detroid **377/377**, `tsc` 0 errores.

## Maestro 3 · 27 oct 2026 — rutas entre posiciones (punto 6 de la auditoría)

**Antes:** solo existía `career-ladder.ts` (etapas dentro de un puesto, usado en `app/role-training/career-map`) y comparaciones hipotéticas de actividades en el gemelo. No había rutas entre **posiciones**.

**Nuevo:** `lib/detroid/position-routes.ts` → `projectPositionRoutes` (`contractVersion 1`, `kind 'position_route_what_if'`). Compara el puesto actual con hasta 4 puestos publicados (`JobProfile`) sobre el perfil de la matriz canónica (`competencyProfile`), sin copiarla:
- Por competencia: nivel actual, nivel que pide el destino y el actual, y un estado honesto: `covered`, `gap_with_evidence`, `insufficient_evidence` (menos de 3 evidencias, el mismo umbral que `careerLadder`) o `no_evidence`.
- Señala lo que el puesto actual ya exige al mismo nivel (transferible).
- Etapa del destino mediante el `careerLadder` existente: hito formativo, no título.
- Oportunidades: hasta 5 actividades **publicadas** que atienden brechas abiertas, resueltas con `CompetencyCatalogPort`; borradores y retiradas nunca aparecen.
- Falla cerrada ante perfiles o resúmenes alterados, destinos duplicados o iguales al actual, y claves de candidatos inválidas; verifica que la matriz y el catálogo no cambiaron antes de responder.
- Garantías en la salida: hipotético; no clasifica personas, no predice contratación, no otorga título ni competencia.

**Pruebas:** `tests/detroid-position-routes.test.mjs` **7/7**. Añadido al índice de contratos del maestro 4. Suite Detroid **384/384**, `tsc` 0 errores.

**Pendiente:** lectura servidor de los perfiles de puesto publicados por organización (hoy se usan `DEFAULT_JOB_PROFILES` en pruebas) y exposición en una ruta.

**Corrección (mismo día):** el commit `b5296b2` se publicó con **383/384**, no 384/384 como decía la línea anterior. La prueba del índice de contratos solo reconocía `contractVersion` literal o una constante concreta, y `position-routes` usa su propia constante. Ahora la prueba resuelve el valor declarado de cualquier constante nombrada (sigue fallando si el valor difiere). Tras la corrección: **384/384**.

## Maestro 3 · 27 oct 2026 — evolución longitudinal (punto 9 de la auditoría)

**Antes:** no había ningún módulo. Existía `lib/assessment-90day-comparison.ts`, que compara **dos** momentos promediando puntajes revisados; no se duplica: aquí se trata de una serie de niveles canónicos.

**Nuevo:** `lib/detroid/competency-evolution.ts` → `competencyEvolution` (`contractVersion 1`, `kind 'competency_level_evolution'`, `visibility 'owner_private'`).
- Cortes mensuales (máx. 24); el mes en curso se corta en "ahora" y no se aceptan meses que aún no empiezan.
- Cada punto recalcula el `competencyProfile` existente con esa fecha, así que coincide exactamente con lo que el sistema habría mostrado ese día (la prueba lo verifica punto por punto). Sin segunda matriz ni puntaje nuevo.
- Cada cambio de nivel trae su dirección y las evidencias observadas en ese intervalo que lo explican; una bajada por error crítico queda trazada.
- Una persona y un contexto: evidencia de otra persona, de otro contexto o con id duplicado aborta la proyección (no se filtra).
- Garantías: descriptivo; sin pronósticos, clasificación de personas, afirmaciones causales ni inferencias laborales.

**Pruebas:** `tests/detroid-competency-evolution.test.mjs` **6/6**. Hallazgo durante el ciclo: el primer diseño recortaba meses futuros a "ahora" y repetía puntos; ahora los rechaza. Añadido al índice de contratos del maestro 4. Suite Detroid **390/390**, `tsc` 0 errores (verificado antes del commit).

**Pendiente:** lector servidor de evidencia por persona y contexto (hoy solo pruebas) y exposición en una ruta.

## Maestro 3 · 27 oct 2026 — planes de desarrollo individual (punto 7 de la auditoría)

**Antes:** la app ya tenía planes (`lib/development-plan.ts`, `app/api/development-plan`: el gerente propone, la persona acepta o comenta). Detroid solo leía las metas.

**Nuevo:** `lib/detroid/development-plan-draft.ts` → `draftDevelopmentGoals` (`contractVersion 1`, `kind 'development_plan_draft'`). Prellena hasta 3 metas para el formulario **existente**; no crea un segundo sistema de planes.
- Fuente: una ruta de `projectPositionRoutes` (puesto destino) o, sin ruta, las expectativas del puesto actual.
- Prioridad: brecha con evidencia revisada, luego evidencia insuficiente, luego sin evidencia; lo cubierto nunca aparece.
- Cada meta lleva una actividad del catálogo de formación que entrena esa competencia (si no hay, no se inventa: no hay meta).
- Rechaza una ruta cuyos niveles no coinciden con el perfil actual (ruta vieja o de otra persona).
- Garantías: no guarda nada, requiere propuesta del gerente y aceptación de la persona, no asigna actividades, no es juicio de desempeño.

**Pruebas reales contra lo que corre la API:** `tests/detroid-development-plan-draft.test.mjs` **6/6**, usando el catálogo real `TRAINING_ACTIVITIES` y verificando cada meta con `validDevelopmentGoals` y con `findTrainingActivity(...).competencies.includes(key)`, los mismos chequeos que hace `app/api/development-plan` antes de guardar. Añadido al índice de contratos del maestro 4. Suite Detroid **396/396**, `tsc` 0 errores (verificado antes del commit).

## Maestro 3 · 27 oct 2026 — lectores de servidor para rutas, evolución y planes

**Decisión:** no se crearon consultas nuevas. Ya existía `readTrainingPerson` (`lib/role-training-reader.ts`), que lee con la sesión del usuario (nunca cliente admin), repite las comprobaciones de membresía y organización activas, se apoya en la RLS `training_history_read`, lee `learning_evidence_history` (historial, no la tabla mutable `learning_evidence`) y los perfiles publicados `learning_job_profiles`, y aplica el alcance canónico `scopedCompetencyEvidence`.

**Nuevo:** `lib/detroid/competency-intelligence-reader.ts`, que envuelve ese lector:
- `readPositionRoutes`: privado del dueño. Usa la versión publicada más reciente de cada puesto (`latestJobProfiles`); falla si la persona no tiene puesto actual o si se pide un puesto inexistente.
- `readCompetencyEvolution`: privado del dueño, sobre la evidencia canónica del lector.
- `readDevelopmentPlanDraft`: la persona puede ser otro miembro (flujo del gerente); como en `app/api/development-plan`, la RLS existente decide si esta sesión puede leerla.
- Si la sesión no es la dueña en las proyecciones privadas, devuelve `null` **sin consultar nada**, indistinguible de "no encontrado".

**Pruebas:** `tests/detroid-competency-intelligence-reader.test.mjs` **6/6**, con el mismo estilo de transporte simulado que `detroid-training-reader.test.mjs` (filtros, orden, paginación y errores inyectados; no certifica Postgres/RLS). Cubre: versión más reciente del perfil, filtro de organización en la evidencia, cero consultas para terceros, evolución idéntica a la proyección pura sobre la evidencia del lector, borrador válido para la API de planes, actor no miembro → `null`, error del proveedor → `TRAINING_DATA_UNAVAILABLE`. Suite Detroid **402/402**, `tsc` 0 errores (verificado antes del commit).

**Pendiente:** handlers en `app/` que llamen a estos lectores con `roleTrainingSession()` (toca al maestro 4 junto con la UI), y que el catálogo del puerto venga de un lector servidor del catálogo publicado.

## Maestro 3 · 27 oct 2026 — lector del catálogo para `CompetencyCatalogPort`

**Fuente:** no había ningún constructor de catálogo. Se usa el **mismo conjunto** con el que la app ya valida actividades (`findTrainingActivity`): formación por rol (53), ruta profesional (400) y casos semanales ya publicados (3 de 8 al 27 oct). Antes de construirlo se verificó sobre los datos reales que no hay ids duplicados ni inválidos y que todas las competencias son canónicas.

**Nuevo:** `lib/detroid/competency-catalog-reader.ts`
- `trainingCompetencyCatalog` (puro): snapshot del catálogo; `featureEnabled` sigue el interruptor existente `roleTrainingEnabled()`; revisión determinista que cambia con la versión de contenido, los casos publicados, las competencias o el interruptor.
- `readCompetencyCatalogPort(session, organizationId)`: en una organización exige, en cada llamada y con la sesión del usuario, membresía activa y organización activa; ámbito personal con `PERSONAL_CATALOG_SCOPE` sin consultas. Errores → `CATALOG_UNAVAILABLE`.

**Pruebas:** `tests/detroid-competency-catalog-reader.test.mjs` **6/6**. La principal recorre las 456 actividades y comprueba que cada una se resuelve con exactamente las competencias que devuelve `findTrainingActivity`, así que rutas, oportunidades y borradores de plan no pueden divergir de lo que acepta la API de planes. También: casos semanales futuros no resolubles, interruptor apagado → nada resoluble, no miembro u organización inactiva → `null`, ámbito personal sin consultas, revisión determinista. Se retiró una prueba propia que solo verificaba que una función existía. Suite Detroid **408/408**, `tsc` 0 errores (verificado antes del commit).
