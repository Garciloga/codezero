# Nara Learning Engine · Integración maestra (30/10/2026)

## Alcance de este corte
Rama `feat/nara-learning-integracion-20261030`, basada en main SHA `9b3ee36b1a192ad07813a2b60899c5efc5906c9c`. Reúne los motores de los PR #355, #358, #359 y #360 en una sola propuesta de QA, conservando Nara Desarrollo Profesional y el resto de main.

- **0.2 seguridad de tickets**: transferencia explícita de un solo uso con indicador no sensible; categorías sin suposiciones; aislamiento por sesión de usuario.
- **0.3 conocimiento**: propuestas con fuente, huella SHA, filtro preventivo y revisión humana; ninguna publicación automática.
- **0.4 laboratorio**: 22 casos completamente sintéticos con resultados PASS/FAIL por área; no equivale a precisión real con clientes.
- **0.5 casos resueltos**: solo entradas previamente depuradas y autorizadas para aprender, sin conexión a tablas de tickets; decisiones humanas obligatorias.

## Pruebas y reproducibilidad
`npm run test:nara`: ejecuta los contratos y los 7 nuevos archivos de pruebas.
`npm run test:nara:learning`: ejecuta solo los 4 archivos de aprendizaje.
`npm run nara:lab`: produce un scorecard JSON del corpus sintético.
`npm run typecheck`, `npm run build`: obligatorios antes de liberar.

Los controles de GitHub Actions históricamente no alcanzan a ejecutar sus pasos por problemas de runner; nunca registrar PASS de un job sin logs y SHA coincidentes.

## Pendiente para Nara 1.0
1. Ejecutar test:nara, typecheck y build sobre la rama consolidada en un entorno válido.
2. E2E autenticado PC y Android, incluidos tickets de dos empresas con RLS real, accesibilidad y cambio de usuario.
3. QA editorial: verificar contenidos, planes y condiciones actuales; corregir FAQs públicas desactualizadas, sin permitir respuestas no verificadas.
4. Diseñar backend con permisos auditables y consentimiento/base legal antes de procesar casos reales, además de evaluación de calidad con casos depurados.
5. Definir proveedor y presupuesto de IA solo si se aprueba; usar recuperación de fuentes aprobadas, abstención, límites de coste y escalamiento.
6. Reconciliar PR #328 (antiguo) para no perder avances y archivar duplicados tras revisión.
7. Certificar el mismo SHA que se vaya a fusionar y desplegar; realizar pruebas posteriores al despliegue. No fusionar este draft sin completar los gates.

## Estimación de trabajo
Avance funcional aproximado hacia **Nara 1.0 de soporte con aprendizaje supervisado: 55%**.
Resta **45%** para seguridad/E2E/QA editorial, integración real supervisada, diseño de asistente con recuperación confiable y certificación. La cifra es un juicio de planificación, no una medición automática ni garantía del lanzamiento.

No se habilitan respuestas generativas, autoentrenamiento, acceso a tickets, migraciones ni pagos adicionales.

## Refuerzo: evaluación segura del laboratorio
Se amplió el corpus sintético a 36 escenarios: 16 rutas, 2 estados, 6 artículos, 4 bloqueos, 4 entradas válidas y 4 consultas sin guía. El gate exige cero fallos, cobertura mínima por categoría y evita muestras repetidas. `npm run nara:gate` emite un reporte `synthetic-only`: NO certifica QA autenticado, E2E, cumplimiento normativo ni producción. Las consultas sin fuentes revisadas se clasifican para revisión humana, no como solución confirmada.

## Revisión real de integridad de fuentes

`lib/nara-learning-evidence.mjs` compara SHA-1 de **Git blob** calculado sobre bytes UTF-8 de archivos locales con la huella declarada, vuelve a calcular el digest SHA-256 de la propuesta y rechaza referencias a archivos cambiados, incompletos o con revisiones de más de 30 días. Esta protección **no verifica que el contenido sea cierto**, ni demuestra identidad del revisor: requiere una revisión editorial humana autenticada en un flujo independiente. Ningún resultado habilita publicación ni acceso a tickets.

El laboratorio ahora comprueba los artículos que `getNaraConversationTurn` realmente enseña, en lugar de contar un artículo que solo aparece entre los candidatos de búsqueda. `tests/nara-learning-evidence.test.mjs` y la nueva prueba del límite de tarjetas se ejecutan en `npm run test:nara`.

**Gate pendiente:** pruebas Node reales, TypeScript, build y QA E2E autenticada en dos empresas. Sin cambios de producción ni uso de IA pagada.

## Reducción de coincidencias genéricas
La búsqueda de Nara ahora descarta como única evidencia palabras demasiado generales: `ticket`, `soporte`, `consulta` y `caso`. Un tema extraño con esas palabras no debe mostrar una guía irrelevante; los términos específicos como `abrir`, `responder` y `corregir` mantienen el acceso a las respuestas aprobadas. Esta mejora no constituye comprensión semántica y no sustituye evaluación humana.

## Evidencia de permisos QA/PROD · 30/10/2026
Auditoría de solo lectura: 5/5 comprobaciones PASS en cada entorno para políticas RLS y permisos de las tablas de soporte y RPC backend. El entorno QA tiene **0 tickets y 0 mensajes**, por lo que NO es una prueba end-to-end de dos clientes. Ver `docs/nara-support-qa-rls-audit-20261030.md` y el SQL reutilizable bajo `supabase/qa/tests/`. Se amplió el test PGlite para comprobar lectura cruzada por ID y bloquear escrituras directas.

## Corrección: traspaso único del borrador Nara
Se protegió `NaraTicketFields` contra la doble ejecución del efecto React (StrictMode o re-render por cambio en la lista de módulos). El primer montaje consume y borra el borrador de `sessionStorage`; las ejecuciones posteriores **no** vuelven a consultar un borrador ya consumido ni muestran simultáneamente mensajes contradictorios. La página ya remonta el componente mediante `key={user.id}` en caso de cambio de cuenta.

Se añadió comprobación de regresión al conjunto de pruebas `test:nara`. La ejecución real React/Next.js en navegador permanece pendiente.

## QA futura de navegador con credenciales sintéticas
Se añadió `tests/e2e/nara-handoff.spec.mjs` a las configuraciones Playwright de release y review. En PC, Android y emulación iPhone las pruebas deberán iniciar sesión únicamente contra `release-fixture-server.mjs`, recorrer Nara → formulario de tickets, verificar que no se cree un ticket automáticamente, que el borrador se use una sola vez y que otro usuario no lo recupere.

`npm run test:nara:e2e` ejecuta la suite cuando exista un navegador disponible; las comprobaciones de integración se registran en `tests/nara-e2e-registered.test.mjs`. **No se marca PASS de navegador todavía:** este entorno carece del checkout local y la rama no tiene preview de Vercel; GitHub Actions sigue fallando sin ejecutar sus pasos.

## QA UI negativa y móvil
Las pruebas browser con identidades sintéticas ahora también cubren rechazo de secretos antes de crear una conversación, usuario anónimo sin autorización de traspaso y dimensiones táctiles de la interfaz a 360 px. Son casos versionados, **sin ejecutar todavía** por ausencia de runner disponible. No se leen ni almacenan contraseñas reales ni se crean tickets de clientes.

## Validación reforzada antes de una decisión editorial
`createNaraCaseLessonReview` ahora **recalcula** el SHA-256 desde la categoría, el módulo, el síntoma, los pasos y la resolución canonizados. Rechaza cambios de texto, datos sensibles, procedencia falsa o intentos de habilitar respuestas automáticas. El resumen agregado tampoco cuenta como válidos los candidatos manipulados. No se introducen permisos de publicación: la firma digest es solo integridad, no identidad del revisor ni verificación de procedencia.

## Métricas honestas del aprendizaje supervisado
El resumen de candidatos ya no considera una copia idéntica del mismo digest como un aprendizaje adicional. Reporta `pending` (lecciones únicas), `duplicates` (copias íntegras) e `invalid` (candidatos manipulados o malformados). La vista agregada conserva conteos por módulo sin textos ni identificadores; ninguna lección se publica ni se entrena automáticamente.

## Refuerzo de autorización editorial de conocimiento
\`recordNaraEditorialDecision\` ahora reconstruye las propuestas y recalcula el checksum SHA-256 desde su contenido y referencia de fuente antes de aceptar cualquier registro de revisión. Rechaza texto, categorías, keywords, evidencia o digest modificados, además de campos no evaluados como IDs de usuario o tickets. La cola \`naraKnowledgeQueueStats\` también descarta candidatos alterados y cuenta duplicados por separado sin exponer datos. Esta es una **validación local de integridad**, no una verificación de identidad del editor ni una autorización para publicar o consultar tickets; la fuente Git aún requiere la comprobación por bytes que realiza \`auditNaraKnowledgeSource\`.

## Consentimiento de detalles y clasificación del ticket
Si el cliente desmarca mensajes, \`createNaraSharedSummary\` recalcula la clasificación **solo con la consulta inicial y los detalles que se compartirán**. El mensaje excluido deja de influir en módulo, categoría, preparación y vista previa. Si no hay señales, los campos de clasificación quedan sin sugerencias y la persona deberá elegirlos. Las comprobaciones de regresión quedaron versionadas; falta ejecutar la suite completa de Node y los navegadores.
