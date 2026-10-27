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
Pruebas de catálogo no autorizado e inscripciones corresponden a D/E; no se marca como cubierto lo no implementado.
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

**Siguiente al recibir CONTINÚA:** D · recomendador determinista y explicable que cierre por defecto ante catálogo inaccesible o permiso revocado.
Corte verificable de código/pruebas antes de actualizar este informe: e67cb1447f978c870edf584569bad1018619d969. No hay nueva puntuación de avance atribuible a pruebas no ejecutadas.
