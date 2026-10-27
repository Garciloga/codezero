# Frente 1 · motor y simulaciones Detroid

Último bloque: **27 octubre 2026 · paquete candidato de revisión editorial**, detallado al final. Los cortes anteriores conservan su evidencia; la estimación propia se mantiene en **45%** porque preparar materiales no equivale a realizar la calibración profesional. No se modifica el avance global del PR.

Corte inicial: 26 octubre 2026. Repositorio: Garciloga/codezero. PR de referencia: [#262](https://github.com/Garciloga/codezero/pull/262), OPEN/DRAFT al iniciar. HEAD inspeccionado mediante GitHub y `git fetch origin pull/262/head`: `fd8be3ca651be71040e143ce688a525cc404cf45`, igual al corte solicitado. Rama exclusiva creada desde ese HEAD: `work/detroid-262-engine`. El 27 de octubre `git ls-remote` volvió a confirmar ese mismo HEAD remoto de detroid y `fa68d7e7378ee688a58cc0b1f813828888665de4` como corte F1 previo. No se incorporó main ni se modificó la rama detroid.

Este documento describe código puro candidato y resultados locales del F1. No acredita publicación editorial, disponibilidad en producto ni integración de los contratos nuevos en el servicio.

## Inventario previo y reutilización

Se leyeron README, PROGRESS, INTEGRATION-ROADMAP-20261026, VALIDATION-20261026 y COMPARISON-CANDIDATE-20261026 de `docs/detroid/`, además de AGENTS.md y los módulos/pruebas relevantes.

| Fuente existente | Funciones/contratos encontrados | Decisión del F1 |
| --- | --- | --- |
| `engine.ts` | Scenario, Scene, Choice, Effect, Command, Event, State; validateScenario, replay, decide, learnerView, companyName | Reutilizar transiciones, efectos, métricas y claves idempotentes. Ampliar validación/límites, sin cambiar firmas. |
| `campaign.ts` | DETROID_STAGES: ocho etapas con tres títulos cada una; FIRST_CHAPTER account-in-risk v1: seis nodos, cinco decisiones posibles y un cierre | Conservar v1 sin cambios. Los 23 títulos restantes no son contenido ejecutable. |
| `progress.ts` | completion, competencySignals, campaignProgress; denominadores separados y diversidad por caseId | Conservar; no crear un porcentaje paralelo de competencia. |
| `retrospective.ts` | journey, debrief, explore; ruta recorrida, efectos observados con causa y ramas temporales posteriores | Reutilizar debrief y el motor. No crear otro simulador de consecuencias. |
| `practice-actions.ts`, `practice-action-contract.ts` | Hasta tres propuestas de práctica, localización y validación del contrato; solo mapeo v1 | Conservar. La reflexión de v2/v3 va en su paquete editorial, sin atribuirle tarjetas v1. |
| `saved-comparison.ts` | Comparación candidata por nodo, secuencias propias, justificación, confianza y ayuda; sin ganador | Ejecutar primero sus ocho pruebas originales y completar dimensiones explícitas. |
| `evidence-candidates.ts`, `evidence-mapping.ts` | EvidenceMapping, validateEvidenceMapping y procedencia por familia/rúbrica; candidata pendiente de revisión | Leer/reutilizar sin editar. Ofrecer correspondencias válidas para v2/v3 con la misma familia de v1. |
| `competency-matrix.ts`, `career-role-workflows.ts` | Diez competencias canónicas y claves reales de puestos | Importar tipos/catálogos; no editarlos ni conceder niveles. |
| Pruebas focales | engine, progress, retrospective, practice-actions y saved-comparison | Mantener y ampliar solo las de propiedad F1. |

## Clasificación de requisitos

IMPLEMENTADO significa comportamiento puro probado. PARCIAL conserva trabajo pendiente de contenido, calibración o integración; no significa disponible en producto.

| Requisito | Al iniciar | En esta entrega |
| --- | --- | --- |
| Replay determinista, transición legal e idempotencia | IMPLEMENTADO | IMPLEMENTADO; consultas y revisiones también tienen claves idempotentes. |
| Límites de complejidad y entradas inválidas | PARCIAL | IMPLEMENTADO con límites explícitos y DFS iterativo. |
| Descubrimiento activo y trazado de información usada | PENDIENTE | IMPLEMENTADO puro: consultas, costes, conocimiento y requisitos de opción. |
| Actores con intereses distintos y recursos consumibles | PARCIAL | IMPLEMENTADO puro: cuatro actores y presupuestos acotados. |
| Alternativas profesionales defendibles | PARCIAL | PARCIAL: negociación y forecast con criterios explícitos; calibración profesional pendiente. |
| Consecuencias inmediatas, acumuladas y diferidas | IMPLEMENTADO | IMPLEMENTADO reutilizando el motor y el enlace causal del debrief. |
| Evaluar justificaciones mediante criterios versionados | PENDIENTE | PARCIAL: justificación estructurada y juicios humanos por criterio/corrección validados; falta pilotaje de consistencia entre revisores. |
| Confianza separada de competencia y ayuda | IMPLEMENTADO | IMPLEMENTADO; ninguna dimensión produce niveles. |
| Detección de errores, recuperación y aprendizaje | PARCIAL | PARCIAL: observación original, recuperación y comprobación separadas; detección sustentada por revisión humana, sin diagnóstico automático. |
| Comparación de intentos terminados | PARCIAL, candidato NOT RUN | IMPLEMENTADO puro y probado; integración autorizada del servicio pendiente. |
| Dificultad y comparabilidad | PENDIENTE | IMPLEMENTADO para igualdad exacta de escenario, versión, rúbrica y dificultad. Equivalencia entre versiones: PENDIENTE de validación. |
| Persistencia lógica sin repositorio | IMPLEMENTADO para Command | IMPLEMENTADO para F1Action: reconstruye decisiones, consultas, recursos y conocimiento. Persistencia durable: BLOQUEADO en este frente por propiedad del Frente 2. |
| Ocho etapas / 24 capítulos extensos | PARCIAL | PARCIAL: inventario completo; una referencia extendida candidata. Los otros 23 capítulos: PENDIENTE. |
| Empresa simulada configurable | PARCIAL | IMPLEMENTADO puro por nombre con companyName existente. Sector/objetivos configurables: PENDIENTE. |
| Extensión por familias profesionales | PARCIAL | PARCIAL: reglas genéricas y validación de claves reales; pilotos adicionales PENDIENTES de escenarios y criterios validados. |
| No revelar futuro, rúbricas o soluciones durante ejecución | IMPLEMENTADO en v1 | IMPLEMENTADO en viewF1 mediante proyección explícita; servicio debe retener definiciones y paquetes de revisión. |

## Código entregado

### Bloque 1: integridad y comparación

- `lib/detroid/engine.ts`: conserva API y semántica de v1. Rechaza historiales no array, comandos nulos, datos editoriales inválidos y complejidad excesiva. DFS iterativo admite una cadena legal de 5.000 nodos sin depender de la pila de JavaScript.
- Límites: 5.000 nodos; 64 métricas; 32 opciones/nodo; 32 efectos/opción; 100.000 opciones más efectos; título de hasta 16.000 caracteres y etiqueta de hasta 4.000. Se conservan límites de razón, confianza, identificadores e historial. Los escenarios existentes inspeccionados están dentro de ellos.
- `lib/detroid/saved-comparison.ts`: añade `decisionOrder` por lado, `reasonChanged` y `confidenceDifference` (derecha menos izquierda). Una decisión ausente en un lado mantiene null. Se conserva el tipo base DecisionComparison; las dimensiones se ofrecen mediante el subtipo aditivo DecisionComparisonDimensions. La firma de compareSavedAttempts sigue igual.
- Referencias malformadas e historiales no array se rechazan con INVALID_COMPARISON. Revisiones son referencias aportadas por el servicio, no autorización ni prueba de cronología.
- Las ocho pruebas candidatas originales pasaron antes de desarrollar. El comparador sigue sin elegir ganador, atribuir causalidad o aumentar diversidad por repetir.

### Bloque 2: simulación profesional y referencia

`lib/detroid/f1-professional-simulation.ts` añade un adaptador puro, sin reemplazar el motor:

- F1Case define actores, intereses, recursos, fuentes consultables por nodo, costes, reglas, objetivos, rúbrica y entregable.
- F1Action distingue consultar y decidir. F1Reasoning registra fuentes usadas, supuestos, alternativa descartada, coste de oportunidad, resultado esperado y comprobación. Las fuentes usadas deben haberse consultado; la alternativa debe pertenecer a la decisión actual.
- replayF1 reconstruye todo desde acciones. Las consultas no avanzan la escena, consumen recursos del actor y pueden habilitar opciones. Los reintentos semánticamente idénticos no consumen dos veces; alterar motivo, confianza, ayuda o justificación con la misma clave produce conflicto.
- Los recursos de atención de actores son independientes de las métricas empresariales simuladas de engine.ts. Cada acción conserva antes/después y cada decisión una fotografía del conocimiento disponible. Las consecuencias narrativas se calculan exclusivamente por el motor existente.
- viewF1 permite solo contexto, actores, hechos consultados, fuentes consultables actuales, métricas observadas y etiquetas de opciones habilitadas. No incluye reglas, requisitos, rúbrica, nodos futuros ni efectos pendientes.
- debriefF1 exige finalización y prepara observaciones para revisión, criterios por decisión, reflexión, recuperación, criterio de revisión y efectos observados con causa. No evalúa texto por palabras clave ni considera la confianza una competencia.
- reviewF1 valida juicios humanos por decisión/criterio: supported, needs_revision o insufficient_evidence. Correcciones apuntan al juicio vigente mediante supersedes; se preservan historia e idempotencia. No sustituye ni escribe el historial académico.
- compareF1 reutiliza compareSavedAttempts y añade consultas, conocimiento al decidir, justificación estructurada y recursos de ambos recorridos. Rechaza metadatos incompatibles y mantiene grantsIndependentEvidence=false.
- Límites adicionales: 100 nodos por caso F1, 64 fuentes, 16 actores, 32 recursos, 256 acciones incluyendo reintentos y 1.024 juicios incluyendo correcciones. La validación es mecánica; no establece publicación ni validez psicométrica.

`lib/detroid/f1-reference-case.ts` ofrece `referenceCase`, `referenceEvidenceMapping` y `f1CampaignInventory`:

- `account-in-risk` v2: dificultad standard; v3: constrained, con menos atención disponible del cliente. Rúbrica candidata `cs-am-editorial-2`. v1 y su registro actual permanecen intactos.
- Nueve escenas, ocho puntos de decisión y un cierre; negociación económica con tres alternativas, forecast con dos y verificación con dos. Conserva las ramas iniciales y la promesa con consecuencias diferidas de v1.
- Objetivos y contexto B2B ficticio, adopción baja, renovación, petición de descuento y expansión. Actores: cliente, Finanzas, Soporte y Dirección. Siete fuentes consultables; una concesión requiere consultar autoridad y términos.
- Criterios específicos para alcance, valor, stakeholders, momento comercial, recuperación, propuesta, forecast y aprendizaje. Cada decisión tiene reflexión, recuperación y criterio de revisión. La elección de mantener el plan no se etiqueta automáticamente como error.
- Roles reales: customer_success y account_manager. Competencias procedentes de CompetencyKey. referenceEvidenceMapping usa y valida el contrato EvidenceMapping existente.
- La familia `cs-am-renewal-adoption` se conserva entre v1/v2/v3: cambiar dificultad o repetir NO crea evidencia independiente.
- La fábrica entrega copias independientes; su definición es candidata, no un registro publicado mutable. Frente 2 debe fijar versiones confiables e inmutables por intento. No actualizar una definición bajo una versión ya utilizada.
- Inventario: ocho etapas, 24 capítulos; 23 editorial_only y una referencia candidata con sus versiones. Ninguno se anuncia disponible por existir en este archivo. El caso no acredita duración profesional observada ni cubre una etapa de tres capítulos.

## Contratos ofrecidos al Frente 2

| Contrato/exportación | Uso permitido tras autorización del servicio |
| --- | --- |
| F1Case, validateF1Case | Registro editorial confiable en servidor; nunca definición enviada por el cliente. |
| F1Envelope | Identidad/versión de escenario, rúbrica, dificultad, empresa y log de F1Action. Es contrato de dominio, no DTO HTTP autorizado. |
| F1Action, F1Reasoning | Consultas y decisiones anexables con requestId estable. La confianza permanece en Command, separada de la ayuda y el razonamiento. |
| F1Replay, replayF1 | Estado interno regenerable; no serializar directamente: incluye estado privado del motor. |
| F1View, viewF1 | Proyección de ejecución; incorporar al adaptador existente solo después de autorización y localización. |
| F1Debrief, debriefF1 | Paquete posterior a finalización y política de revisión; contiene criterios editoriales, no apto para ejecución activa. |
| F1Review, F1ReviewProjection, reviewF1 | Validar juicios y correcciones del revisor autorizado; reconciliar con el historial académico existente. |
| F1Comparison, compareF1 | Comparar dos intentos autorizados, distintos y terminados con metadatos exactos. |
| referenceEvidenceMapping | Correspondencia B1 existente, sin puntajes ni niveles; no escribir automáticamente sus candidatos en Academia. |
| DecisionComparisonDimensions, decisionOrder | Extensión aditiva de la comparación guardada v1; preserve secuencias propias, sin suponer fechas. |

Necesidades concretas de integración, sin cambios del F1 en archivos ajenos:

1. Elegir definición/rúbrica/dificultad desde registro confiable, fijarlas al crear el intento y conservar las anteriores. No registrar v2/v3 como publicadas antes del pilotaje y revisión editorial.
2. Resolver actor/contexto desde sesión y reautorizar cada lectura/escritura; no aceptar usuario, política, consecuencias, métricas ni definición desde JSON cliente.
3. Conservar el log F1Action completo con append/CAS transaccional y readback. El antiguo Command[] no representa consultas: no descartarlas ni convertirlas en decisiones ficticias. Una vez acordado el adaptador, extender el contrato de almacenamiento de forma versionada; no reinterpretar intentos v1.
4. Comprobar acceso personal a ambos intentos, revisiones esperadas y política de comparación antes de compareSavedAttempts/compareF1. No ampliar a empresa/líder por analogía. Igualdad de rúbrica/dificultad no prueba equivalencia entre casos diferentes.
5. Guardar procedencia del revisor, fecha y revisión en la infraestructura académica existente; reviewF1 solo valida la proyección pura. Las correcciones deben conservar el registro original y recalcular consumidores mediante los contratos canónicos del otro frente.
6. Localizar proyecciones ES/EN/PT/FR sin enviar definiciones editoriales al bundle. Este contenido candidato está redactado en español; el registro de presentación actual solo cubre v1.
7. Mapear errores de dominio de consulta, recursos, versiones y revisión a respuestas del servicio. Mantener private/no-store, retirada al perder acceso y límites UTF-8/transporte del sistema existente.

No se modificaron attempt-service.ts, API, SQL, autenticación, Supabase, client.ts, React, competencias corporativas, next.config.ts ni documentación central. No hay solicitudes de edición ajena ocultas en el código; los siete puntos anteriores constituyen el handoff pendiente.

## QA real · bloques 1–2, 26 octubre

Entorno: dependencias del lockfile instaladas con `npm ci --ignore-scripts --cache /tmp/detroid-f1-npm-cache`. El primer intento sin caché escribible falló por ENOENT en la caché del usuario; se resolvió sin cambiar paquetes ni lockfile.

| Comando | Resultado |
| --- | --- |
| Suite inicial focal con comparador original | Comparador 8/8 PASS; ejecución conjunta 28 PASS y 1 FAIL por TypeScript ausente en la prueba de prácticas. Dependencia instalada después. |
| `node --test --test-isolation=none tests/detroid-engine.test.mjs tests/detroid-engine-f1.test.mjs tests/detroid-progress.test.mjs tests/detroid-retrospective.test.mjs tests/detroid-practice-actions.test.mjs tests/detroid-saved-comparison.test.mjs` | 48/48 PASS en la ejecución final focal. |
| `node --test --test-isolation=none tests/detroid-*.test.mjs tests/competency-matrix.test.mjs tests/training-plans.test.mjs tests/enfoque-experience.test.mjs tests/f6-mobile-shell.test.mjs` | 171/171 PASS. |
| `npm run typecheck` | PASS. |
| `npm run build` | PASS: prebuild, compilación, TypeScript y 225/225 páginas estáticas. |
| `git diff --check` | PASS. |
| `npm test` global | NOT RUN; no se declara aprobación global. |
| Pilotaje profesional, consistencia entre revisores y duración observada | NOT RUN. |
| Navegador, Auth/JWT/RLS remotos, concurrencia real, integración F1Action en servicio | NOT RUN para las capacidades nuevas; fuera del cambio puro. |

Las pruebas nuevas son 15: doce del adaptador/referencia, dos de límites/invalidez del motor y una de dimensiones del comparador. El conteo 171 incluye pruebas existentes y el comparador candidato ahora ejecutado; no se atribuyen los 148/148 históricos al F1.

La referencia recorre 960 rutas completas: 576 con consulta de toda información disponible y 384 sin investigación, sumando ambas dificultades. Cada una termina, reproduce estado y dispone de rúbrica para sus decisiones. También se prueban consultas tempranas/ilegales, opciones condicionadas, fuentes no consultadas, recursos agotados, límites de métricas/acciones, discrepancias de versiones, reintentos, correcciones de revisión y aislamiento de entradas/salidas. El comparador original conserva su cobertura de todos los pares de rutas v1 y de desbordamiento numérico. Validación de cadena de 5.000 nodos y rechazo de ciclo incluidos.

Durante el desarrollo una prueba nueva falló en su fixture al intentar construir un historial null antes de llamar al comparador. Se corrigió la fixture y se volvió a ejecutar la suite; no se presenta esa ejecución como PASS. Las regresiones PostgreSQL incluidas usan PGlite e identidades simuladas, como antes; no certifican Supabase remoto.

## Archivos y cierre de bloques 1–2

- Modificados: `lib/detroid/engine.ts`, `lib/detroid/saved-comparison.ts`, `tests/detroid-engine.test.mjs`, `tests/detroid-saved-comparison.test.mjs`.
- Nuevos: `lib/detroid/f1-professional-simulation.ts`, `lib/detroid/f1-reference-case.ts`, `tests/detroid-engine-f1.test.mjs` y este documento.
- Conservados sin cambios: campaign, progress, retrospective, practice-actions, practice-action-contract y todos los archivos de otros frentes.

Bloque 1 entrega comparación e integridad. Bloque 2 entrega descubrimiento, recursos, referencia extensa, criterios y revisión pura. Ambos ofrecen los contratos anteriores y pasan QA focal; el build/regresión ampliada se registran arriba.

Estimación orientativa del alcance propio F1: **35%**. Refleja motor/comparador reutilizados y ampliados más una referencia técnica; no porcentaje de pruebas ni avance global del PR. El peso editorial de ocho etapas/24 capítulos, calibración, transferencia a casos diferentes y efectos entre capítulos sigue pendiente. Una referencia no completa una etapa ni la campaña.

Bloqueador real para declarar la referencia lista y multiplicarla: pilotaje profesional y calibración de criterios; para usarla en producto: adaptador versionado de acciones, autorización y presentación del Frente 2. No existe un fallo técnico local pendiente que justifique reconstruir otro motor.

Siguiente tarea no duplicada: revisión editorial de v2/v3 con desacuerdos documentados, duración observada y ejemplos de varias justificaciones defendibles. Tras ese gate, completar el segundo capítulo de Comprender, su rúbrica y efectos entre capítulos conservando causa y versión. No se crean pilotos de otros puestos sin escenarios/criterios validados. Sin merge ni despliegue.

## Bloque 3 · continuidad y auditoría, 27 octubre 2026

Se continuó sobre los commits publicados `a8aaa38e` y `fa68d7e7`, en la misma rama exclusiva y sin duplicar servicios. La autorización de continuar permite completar infraestructura pura; no sustituye el pilotaje profesional ni publica nuevos capítulos.

### Funcionalidad y archivos

- Nuevo `lib/detroid/f1-campaign-replay.ts`: F1CampaignDefinition fija orden, etapas y casos versionados; las listas carryMetrics/carryResources declaran qué estado sobrevive. Lo no listado toma los valores iniciales del caso destino. La información consultada siempre es local al caso.
- replayF1Campaign deriva cada entrada desde el cierre anterior y ejecuta decisiones/consultas con replayF1. El log solo admite acciones de capítulo, continuación y renombrado. No admite métricas calculadas por el cliente. Exige completar el capítulo actual y continuar al siguiente exacto, sin saltos, regresiones o bucles.
- Efectos entre capítulos: condición por capítulo/nodo/opción, destino estrictamente posterior y deltas sobre métricas existentes. Se programan desde decisiones realmente tomadas y se aplican una sola vez al abrir el destino. Cada observación conserva capítulo causal, secuencia original, antes/después y delta. Un efecto puede saltar capítulos sin revelarse durante la espera.
- El conjunto de efectos de entrada es una transición atómica: aritmética finita por efecto y límites editoriales comprobados al terminar la entrada. No se alteran el escenario registrado ni los eventos originales.
- Renombrado validado con companyName, idempotente, con nombres de apertura y cierre por capítulo. Renombrar después del cierre no cambia su snapshot histórico, las métricas ni el progreso. El historial puro no representa una escritura en una organización real.
- viewF1Campaign proyecta únicamente capítulos abiertos, progreso aplicable, estado actual y efectos ya observados. No revela capítulos futuros, rúbricas, definiciones, pendientes o requestId. debriefF1Campaign requiere campaña terminada y mantiene revisión humana/no concesión de evidencia.
- Límites: 24 capítulos, hasta tres por cada una de las ocho etapas reales en orden; 256 reglas de efectos, 8.192 entradas de log y 64 renombrados. Se conservan los límites individuales de replayF1. Campañas parciales de menos capítulos son contratos técnicamente válidos, no campañas completas de contenido.
- Nuevo `lib/detroid/f1-scenario-audit.ts`: auditF1Scenario explora consultas asequibles y decisiones expuestas, con equivalencia de estado para alcanzabilidad futura. Conserva métricas, recursos, conocimiento y efectos pendientes en la clave de deduplicación. Esa equivalencia nunca se usa para contar evidencias o comparar personas.
- La auditoría sintetiza comandos internos sin valor profesional y detecta estados sin salida, decisiones expuestas que no pueden ejecutarse y ausencia de alternativa defendible en el contrato de razonamiento. Devuelve complete, incomplete o invalid; límite predeterminado 500, rango admitido 1–2.000 estados y hasta 100 diagnósticos. complete acredita únicamente exploración mecánica dentro del contrato, no calibración editorial ni autorización para publicar.
- Modificado `lib/detroid/f1-professional-simulation.ts`: f1ActionIdentity reutiliza la misma identidad semántica en el log de campaña, sin copiar lógica de idempotencia. La vista de actores usa campos explícitos y excluye anotaciones editoriales adicionales.
- Nuevo `tests/detroid-engine-campaign.test.mjs`: fixtures internos de tres y 24 capítulos; no se añaden capítulos al catálogo ni escenarios productivos. Trece pruebas cubren continuidad, auditoría y protección de proyecciones.
- Actualizado únicamente este documento dentro de docs. Los archivos de otros frentes siguen intactos.

### Contratos nuevos para el Frente 2

| Exportación | Responsabilidad de integración |
| --- | --- |
| F1CampaignDefinition, F1CampaignChapter, F1CampaignEffect, validateF1Campaign | Registro confiable y versionado de casos, traspasos y reglas de efectos. No aceptar la definición del navegador. |
| F1CampaignEnvelope, F1CampaignAction | Persistir el log completo mediante append/CAS atómico; todas las clases de acción comparten el espacio de requestId de la campaña. Un reintento histórico exacto sigue siendo idempotente tras cambiar de capítulo. |
| F1CampaignReplay, replayF1Campaign | Estado privado regenerable con definiciones derivadas y efectos pendientes; no serializar directamente ni guardar la definición derivada como una versión publicada nueva. |
| F1CampaignView, viewF1Campaign | Proyección de ejecución tras autorización viva, apta para adaptar en el otro frente; no agrega nivel de competencia. |
| F1CampaignDebrief, debriefF1Campaign | Revisión posterior de toda la campaña y sus estados iniciales reales; autorización y política siguen en servidor. |
| F1CampaignObservedEffect | Vínculo causal entre capítulos, exclusivamente después de observar el efecto. |
| f1ActionIdentity | Identidad semántica compartida con el replay del caso. No autentica ni reemplaza CAS. |
| F1ScenarioAudit, auditF1Scenario | Herramienta editorial interna acotada; nunca endpoint de ejecución del participante ni fuente de evidencia académica. |

**Comparabilidad:** un capítulo con estado heredado no debe enviarse a compareF1/compareSavedAttempts como si fuera un intento aislado con los valores iniciales por defecto. Se debe conservar la campaña/versionado y su procedencia completa. La comparación de dos campañas con contexto heredado aún no está implementada; no se inventa una regla de equivalencia. Los comparadores existentes siguen siendo para sus contratos de intento aislado.

**Contenido:** la narrativa del destino y sus fuentes deben ser coherentes con los estados que admita heredar. El validador numérico no acredita esa coherencia semántica. No hay campaña publicada que conecte automáticamente la referencia v2/v3 con capítulos nuevos.

### QA real del bloque 3

Se conservan los logs locales `/tmp/detroid-f1-campaign-*.log` durante esta sesión. Resultados ejecutados sobre el código del bloque:

| Comando | Resultado |
| --- | --- |
| `node --test --test-isolation=none tests/detroid-engine-campaign.test.mjs` | **13/13 PASS** nuevas. |
| `node --test --test-isolation=none tests/detroid-engine.test.mjs tests/detroid-engine-f1.test.mjs tests/detroid-engine-campaign.test.mjs tests/detroid-progress.test.mjs tests/detroid-retrospective.test.mjs tests/detroid-practice-actions.test.mjs tests/detroid-saved-comparison.test.mjs` | **61/61 PASS** focales. |
| `node --test --test-isolation=none tests/detroid-*.test.mjs tests/competency-matrix.test.mjs tests/training-plans.test.mjs tests/enfoque-experience.test.mjs tests/f6-mobile-shell.test.mjs` | **184/184 PASS** regresión ampliada. |
| `npm run typecheck` | **PASS**. |
| `npm run build` | **PASS**, prebuild, compilación, TypeScript y 225/225 páginas estáticas. |
| `git diff --check` | **PASS**. |

Los 61 están incluidos en la regresión ampliada; no se suman como pruebas independientes. Los resultados 48/171 del bloque anterior y los 148 históricos conservan su corte. Las ejecuciones intermedias anteriores a añadir las dos pruebas de auditoría pasaron 59/182; los valores finales del bloque son los de esta tabla.

La batería nueva prueba las ocho rutas completas de la fixture de tres capítulos y todos sus prefijos, además de una fixture de 24 capítulos/8 etapas. Cubre causalidad diferida, replay, reintentos históricos de consultas/decisiones/transiciones, conflictos entre clases de acción, entrada fuera de orden, conocimiento no transferido, snapshots de nombres, efectos ilegales, límites heredados, overflow, aislamiento y anotaciones editoriales excluidas.

Se ejecutó además la auditoría sobre cada dificultad de la referencia con límite 2.000: ambas devuelven **incomplete**, 2.000 estados visitados, 835 procesados y ningún diagnóstico en la porción explorada. La expansión en anchura alcanza el límite antes de procesar un cierre. Esto NO valida todas las combinaciones de consultas; las 960 rutas completas del bloque anterior cubren los extremos con y sin investigación y conservan ese alcance. No se presenta el límite como una aprobación ni como un fallo demostrado del caso.

Pilotaje profesional, coherencia entre revisores, tiempos observados, API/persistencia de campañas, navegación del producto y Auth remoto: **NOT RUN**. No se repite ni se declara aprobación de npm test global.

### Clasificación y siguiente trabajo

Continuidad lógica, traspasos explícitos, consecuencias entre capítulos, snapshots de nombres y auditoría acotada: **IMPLEMENTADO puro**. Campaña extensa: **PARCIAL**; los 23 capítulos de contenido siguen **PENDIENTES**. Validación exhaustiva de todas las combinaciones de descubrimiento de la referencia: **PENDIENTE**; el límite de auditoría se informa explícitamente. Persistencia/autorización/presentación: **BLOQUEADO para este frente** por la propiedad del Frente 2.

Estimación orientativa propia actual: **40%**, frente al 35% del corte anterior. El incremento corresponde a continuidad causal y validación editorial técnica, no a más capítulos publicados o competencias otorgadas. No modifica el porcentaje global del PR.

Bloqueador real: calibración profesional de la referencia y contenido coherente con los estados heredados; para producto, adaptación del log versionado en Frente 2. Siguiente tarea no duplicada: ampliar la validación de descubrimiento mediante particiones de estados/recursos y preparar la revisión editorial de la referencia antes del segundo capítulo. Sin merge ni despliegue.

## Bloque 4 · auditoría por particiones, 27 octubre 2026

Base de este bloque: `6de0e3cce05849a9d6511e3bab4f4b0cf5df78f2`, rama exclusiva `work/detroid-262-engine`. GitHub volvió a confirmar #262 OPEN/DRAFT y HEAD `fd8be3ca651be71040e143ce688a525cc404cf45`. La comparación remota de la rama F1 con su base devolvió identical antes de publicar este bloque.

### Funcionalidad y contratos

- `lib/detroid/f1-scenario-audit.ts`: conserva auditF1Scenario y su límite síncrono de 1–2.000 estados, reutilizando la misma exploración que el nuevo auditF1ScenarioPartitions. No hay un segundo motor de simulación ni una segunda política de transición.
- auditF1ScenarioPartitions devuelve un iterador determinista de informes. Cada lote termina de expandir el estado actual antes de ceder control y conserva la frontera pendiente. El siguiente next continúa sin volver al inicio ni perder sucesores.
- Presupuestos separados: partitionSize de 1–2.000 estados procesados por lote, 250 por defecto; maxStates de 1–100.000 estados visitados en total, 20.000 por defecto. La ejecución completa de esta referencia usa explícitamente partitionSize=500 y maxStates=100000. El presupuesto predeterminado no garantiza completar cualquier caso.
- La frontera guarda trazas compactas de consultas/decisiones; las reconstruye con replayF1. Se liberan las trazas procesadas y se conservan las claves exactas de deduplicación, incluyendo conocimiento, recursos y efectos pendientes en su orden. No se fusionan estados solo porque coinciden sus métricas actuales.
- La definición queda aislada con structuredClone al crear el iterador, antes del primer next. Cambiar el objeto original o mutar un informe no altera la ejecución pendiente. Las claves de equivalencia son únicamente para alcanzabilidad del simulador, nunca para independencia de evidencias.
- Nuevo contrato aditivo F1AuditOptions y tipo F1ScenarioAuditPartition. Los informes añaden partition, frontierStates y exhausted. Mientras queda frontera, status nunca es complete. Alcanzar el tope total devuelve incomplete/limitReached=true; no amplía automáticamente el presupuesto. Si hay diagnósticos, status es invalid aunque se haya agotado la frontera.
- El iterador es continuación **en memoria**: no es checkpoint durable, sincronización entre dispositivos ni repositorio. No recibe un checkpoint manipulable desde el cliente. Debe permanecer en herramientas editoriales internas, separado de la ejecución del participante.
- Los informes son snapshots sin trazas, razones sintéticas, rúbricas ni soluciones. requiresProfessionalReview=true y grantsIndependentEvidence=false se mantienen incluso cuando la exploración mecánica termina.

### Resultado real sobre la referencia

| Variante | Estados visitados/procesados | Estados terminales | Particiones de hasta 500 | Resultado |
| --- | --- | --- | --- | --- |
| account-in-risk v2 · standard | 47.504 / 47.504 | 27.648 | 96 | complete; frontera 0; limitReached=false; diagnósticos 0 |
| account-in-risk v3 · constrained | 47.504 / 47.504 | 27.648 | 96 | complete; frontera 0; limitReached=false; diagnósticos 0 |

El límite máximo fue 100.000, no se alcanzó. Los estados se deduplican por equivalencia futura del modelo: estos contadores NO son personas, intentos profesionales, rutas independientes o puntuaciones. La expansión cubre las consultas asequibles y decisiones expuestas del caso actual, con las validaciones de recursos, información, límites y efectos del replay.

La auditoría utiliza justificación/confianza/ayuda sintéticas válidas porque no cambian las transiciones de este modelo. No evalúa todas las formulaciones de razonamiento ni el juicio humano sobre ellas. El resultado completa la alcanzabilidad mecánica que quedó inconclusa con 2.000 estados en el bloque 3; no acredita validez profesional, dificultad calibrada, duración o coherencia editorial.

Las dos variantes difieren en recursos iniciales, pero estos contadores coinciden. Por sí solo ese dato no demuestra una diferencia de desafío o dificultad. Esa diferenciación permanece pendiente de calibración; no se modifica silenciosamente v2/v3 para fabricar un resultado distinto.

### Archivos y QA real

- Modificado `lib/detroid/f1-scenario-audit.ts`.
- Modificado `tests/detroid-engine-campaign.test.mjs`: seis pruebas adicionales para continuidad entre lotes, límite total, igualdad con la auditoría síncrona, inmutabilidad, errores tardíos, efectos pendientes y presupuestos independientes.
- Nuevo `tests/detroid-engine-audit-reference.test.mjs`: dos regresiones de la referencia real. Recorren ambas fronteras hasta el cierre y comprueban que ningún informe intermedio se declare completo. Las pruebas no fijan artificialmente un número exacto de estados: exigen agotar la frontera antes del límite y sin diagnósticos.
- Actualizado únicamente este documento en docs. Ningún cambio en API, servicios, almacenamiento, UI, catálogo corporativo, configuración o avance central.

| Comando | Resultado real |
| --- | --- |
| `node --test --test-isolation=none tests/detroid-engine-campaign.test.mjs` | **19/19 PASS**, 13 anteriores y seis nuevas. |
| `node --test --test-isolation=none tests/detroid-engine.test.mjs tests/detroid-engine-f1.test.mjs tests/detroid-engine-campaign.test.mjs tests/detroid-engine-audit-reference.test.mjs tests/detroid-progress.test.mjs tests/detroid-retrospective.test.mjs tests/detroid-practice-actions.test.mjs tests/detroid-saved-comparison.test.mjs` | **69/69 PASS**, incluyendo ambas exploraciones completas. |
| `node --test --test-isolation=none tests/detroid-*.test.mjs tests/competency-matrix.test.mjs tests/training-plans.test.mjs tests/enfoque-experience.test.mjs tests/f6-mobile-shell.test.mjs` | **192/192 PASS** regresión ampliada. |
| `npm run typecheck` | **PASS**. |
| `npm run build` | **PASS**, prebuild, compilación, TypeScript y 225/225 páginas estáticas. |
| `git diff --check` | **PASS**. |

Los 69 están incluidos en los 192. Los resultados 61/184 y los anteriores conservan su corte. Logs locales de esta sesión: `/tmp/detroid-f1-partitions-*.log`; resultado de la ejecución exploratoria en `/tmp/detroid-f1-partition-results.json`. La prueba de referencia nueva permite reproducirlo desde el repositorio sin depender de esos temporales.

Pilotaje profesional, calibración de dificultad, acuerdo entre revisores, navegador, Auth/RLS remoto, integración de campañas y npm test global: **NOT RUN**; no se declara aprobación de esos gates.

### Estado del bloque y siguiente tarea

Auditoría por particiones y alcanzabilidad de consultas/decisiones de la referencia: **IMPLEMENTADO y probado**, dentro del contrato mecánico indicado. Calibración profesional y diferenciación de dificultad: **PENDIENTES**. Campaña extensa sigue **PARCIAL**: no se añadieron ni anunciaron capítulos jugables.

Estimación orientativa propia: **45%** frente al 40% anterior. El incremento corresponde a cerrar la exploración mecánica de la referencia con un mecanismo acotado y reproducible, no a contenido publicado o niveles concedidos. No cambia la estimación global del PR.

Bloqueador real para validar profesionalmente y ampliar contenido: pilotaje editorial y calibración de criterios/dificultad. Frente 2 conserva la responsabilidad de persistencia, autorización y presentación. Siguiente tarea no duplicada: preparar un paquete de revisión editorial con alternativas defendibles y discrepancias registrables, antes de publicar variantes o completar el segundo capítulo.

## Bloque 5 · paquete de revisión editorial, 27 octubre 2026

Base: `f90b9e942be9c4a3daf73eeab4fb532f20f53011`, misma rama exclusiva. Se volvió a comprobar #262 OPEN/DRAFT, HEAD `fd8be3ca651be71040e143ce688a525cc404cf45` y rama F1 idéntica a esa base de trabajo. No se mezclaron cambios de otros frentes.

### Entrega y material preparado

Se preparan materiales sintéticos para que profesionales puedan revisar la referencia. No hay juicios reales registrados, revisión humana efectuada, árbitro automático ni declaración de calibración.

- Nuevo `lib/detroid/f1-reference-editorial.ts`: referenceEditorialPacket genera un paquete versionado para cada variante ya existente. Cada paquete contiene 20 muestras sintéticas y cinco preguntas de revisión. Son dos representaciones de la misma familia de caso, no 40 casos independientes ni capítulos adicionales.
- Las muestras recorren intentos terminados por replayF1, conservan las consultas y designan una única decisión/criterio objetivo. El contexto de otras decisiones es sintético y no se evalúa como trabajo profesional.
- Cobertura: ocho criterios de la rúbrica candidata. Tres propuestas económicas potencialmente defendibles (precio condicionado a valor, menor alcance y concesión sujeta a autorización); dos formas de presentar forecast (categorías y rango condicionado).
- Hay contrastes de la misma opción con justificaciones distintas en propuesta y forecast. Así se puede discutir si la rúbrica evalúa hechos, inferencias, incertidumbre y comprobación, en lugar de premiar el identificador de la opción elegida.
- La muestra de recuperación sigue una promesa previa real dentro de su replay y su impacto observado; no fabrica éxito por elegir recuperar. La de mantener el plan utiliza la ruta investigada y exige explicar el umbral de cambio. No se comparan como si tuvieran idénticas premisas.
- Cada muestra incluye una posición editorial candidata y una nota para desafiarla. No son respuestas correctas, criterios humanos ya aprobados o juicios que el comparador deba reproducir. No se asignan puntajes ni niveles.

| Criterio | Contrastes preparados |
| --- | --- |
| scope | Investigar, escalar con propósito y prometer sin respaldo como contraste crítico. |
| value | Entrevista refutable y sesión acotada como prueba diagnóstica. |
| stakeholders | Acordar alcance o solicitar revisión de una concesión sin confundirla con autorización. |
| commercial-timing | Compromiso condicionado frente a expansión aún sin valor/presupuesto demostrados. |
| recovery | Corregir una promesa original frente a mantener provisionalmente un plan investigado. |
| proposal | Tres alternativas económicas y un contraste de la misma opción con inferencia de autoridad no sustentada. |
| forecast-evidence | Categorías o rango condicionado; contraste que confunde confianza con compra confirmada. |
| learning | Comprobar valor pendiente o reducir compromiso con un nuevo checkpoint, sin declarar verificación ya realizada. |

### Validación y comparación de juicios

Nuevo `lib/detroid/f1-editorial-validation.ts`:

- validateF1EditorialPacket comprueba identidad/versionado, límites, intentos terminados y correspondencia real entre muestra, secuencia objetivo y criterio. Permite un paquete parcial, pero su cobertura muestra los criterios ausentes; no lo convierte en paquete completo por validarlo.
- blindF1EditorialSample presenta contexto, información consultada, fuentes consultables, opciones disponibles, métricas/recursos anteriores y decisiones ya observadas antes del objetivo. La historia previa permite revisar una recuperación sin mostrar resultados posteriores a ella.
- Esta proyección excluye la posición candidata, notas editoriales de la muestra, resultados futuros, confianza declarada numérica, ayuda y requestId. Conserva íntegro el razonamiento escrito, incluso si el propio texto menciona confianza: no se reescribe para inducir otro juicio. Es una vista para revisión editorial, no la interfaz del participante.
- compareF1EditorialJudgments utiliza reviewF1 para validar juicios y cadenas de correcciones de cada par muestra/revisor. No implementa otro registro académico. El mismo requestId se puede reintentar; cambiarlo exige una corrección explícita que apunte al juicio vigente del mismo revisor.
- Los juicios llevan packetId y packetVersion. Se rechazan mezclas de paquetes/versiones, muestras inexistentes y correcciones que intentan sustituir el juicio de otra persona.
- La comparación distingue awaiting_reviews, agreement y disagreement. agreementBasis=outcome_label_only: coincidir en una etiqueta no demuestra coincidir en el razonamiento, acertar o validar la rúbrica. Se conservan comentarios e historia para revisar esas diferencias.
- Los recuentos muestran muestras con al menos dos identidades de revisor, coincidencias, discrepancias, pendientes y denominador total. No se calcula un ganador, un nivel de competencia, una probabilidad de aptitud ni una exactitud contra las notas candidatas.
- Incluso con unanimidad completa, publicationReady=false, calibrationStatus=pending_professional_validation, grantsValidatedCompetency=false y grantsIndependentEvidence=false. La unanimidad de fixtures de prueba no acredita una revisión profesional real.
- Límites: 48 muestras por paquete, 20 preguntas, 16 identidades de revisor y 1.024 entradas de juicio/corrección; textos de hasta 4.000 caracteres. No hay IO, timestamps inventados, endpoints o escritura de evidencias.

### Contratos para el Frente 2 y protocolo propuesto

| Contrato | Uso previsto |
| --- | --- |
| F1EditorialPacket, F1EditorialSample, referenceEditorialPacket | Registro editorial interno e inmutable por packetVersion, ligado a escenario/rúbrica/dificultad. Nunca presentarlo como intento de un participante o contenido jugable adicional. |
| F1BlindEditorialSample, blindF1EditorialSample | Lectura por revisor autorizado antes de consultar propuestas de autores o resultados futuros. No enviar el paquete completo junto con la muestra ciega. |
| F1EditorialJudgment | Juicio por muestra e identidad estable del revisor, con versión del paquete y corrección explícita. La identidad debe derivarse del servicio; recibir dos IDs no prueba por sí solo independencia entre personas. |
| F1EditorialComparison, compareF1EditorialJudgments | Mostrar cobertura, recuentos con denominador, discrepancias e historia. Reconciliar con la infraestructura editorial/académica existente antes de persistir; no crear un segundo expediente de calificaciones. |

Protocolo propuesto, todavía no ejecutado:

1. Profesionales autorizados revisan las muestras por criterio usando la proyección ciega y registran su razonamiento sin ver la posición editorial candidata.
2. Se contrastan juicios y comentarios, distinguiendo insuficiencia de evidencia de un problema de criterio. Se revisan los casos de igual etiqueta con explicaciones contradictorias, no solo las discrepancias de etiquetas.
3. Se documentan ambigüedades de rúbrica, información o alternativas y la evidencia necesaria para resolverlas. Las correcciones conservan los juicios originales y su procedencia.
4. Si cambia el material de evaluación, se publica una nueva versión editorial por el flujo autorizado; no se modifica retroactivamente el significado de intentos o revisiones anteriores.
5. El pilotaje observa comprensión, duración y efecto real de las restricciones. La diferencia de recursos entre v2/v3 sigue sin ser una dificultad profesional calibrada por el hecho de tener otro nombre o conteo técnico.

Este bloque no contacta revisores, envía mensajes, publica paquetes aprobados en producto, crea tablas ni cambia permisos. La autorización, política editorial, procedencia real del revisor, fechas, persistencia y presentación permanecen en el Frente 2. Las muestras candidatas no sustituyen el pilotaje del primer caso antes de ampliar capítulos.

### Archivos, QA y alcance

Archivos nuevos: `lib/detroid/f1-editorial-validation.ts`, `lib/detroid/f1-reference-editorial.ts` y `tests/detroid-retrospective-editorial.test.mjs`. Se actualiza exclusivamente este documento en docs; se conservan sin cambios los escenarios v1/v2/v3 y los módulos/firmas compartidos anteriores.

Las diez pruebas nuevas cubren las dos variantes, cobertura de criterios, opciones defendibles candidatas, contraste de razonamiento para la misma opción, aislamiento temporal de la muestra ciega, recuperación con causa, acuerdo/discrepancia, reintentos/correcciones, mezcla de versiones, límites y ausencia de certificación incluso con unanimidad sintética.

| Comando | Resultado real |
| --- | --- |
| `node --test --test-isolation=none tests/detroid-retrospective-editorial.test.mjs` | **10/10 PASS** durante el desarrollo; las diez también se ejecutan en las suites finales. |
| `node --test --test-isolation=none tests/detroid-engine.test.mjs tests/detroid-engine-f1.test.mjs tests/detroid-engine-campaign.test.mjs tests/detroid-engine-audit-reference.test.mjs tests/detroid-progress.test.mjs tests/detroid-retrospective.test.mjs tests/detroid-retrospective-editorial.test.mjs tests/detroid-practice-actions.test.mjs tests/detroid-saved-comparison.test.mjs` | **79/79 PASS** focales. |
| `node --test --test-isolation=none tests/detroid-*.test.mjs tests/competency-matrix.test.mjs tests/training-plans.test.mjs tests/enfoque-experience.test.mjs tests/f6-mobile-shell.test.mjs` | **202/202 PASS** regresión ampliada. |
| `npm run typecheck` | **PASS**. |
| `npm run build` | **PASS**, prebuild, compilación, TypeScript y 225/225 páginas estáticas. |
| `git diff --check` | **PASS**. |

Los 79 están incluidos en los 202. Los resultados de los bloques anteriores conservan su corte. Logs locales: `/tmp/detroid-f1-editorial-*.log`. Las pruebas con juicios sintéticos validan el transporte y la lógica pura; no cuentan como revisores profesionales ni resultados de calibración. No se ejecutó npm test global ni QA nueva de navegador/Auth/RLS remoto.

Material de revisión y validadores puros: **IMPLEMENTADO**. Calibración profesional, diferenciación de dificultad y pilotaje: **PENDIENTES / NOT RUN**. No hay un revisor humano nuevo ni una revisión real por haber ejecutado pruebas.

Estimación orientativa propia: se conserva **45%**. El paquete elimina preparación técnica pendiente, pero no se añade avance por una calibración aún no realizada ni por contenido no publicado. Los 23 capítulos restantes siguen pendientes.

Bloqueador real para avanzar en validación profesional: revisión y pilotaje con profesionales; para producto, integración autorizada del Frente 2. Siguiente tarea no duplicada: obtener esa revisión y convertir sus observaciones en una revisión editorial versionada, sin declarar de antemano el resultado ni multiplicar capítulos todavía.
