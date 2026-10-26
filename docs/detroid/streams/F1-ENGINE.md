# Frente 1 · motor y simulaciones Detroid

Fecha: 26 octubre 2026. Repositorio: Garciloga/codezero. PR de referencia: [#262](https://github.com/Garciloga/codezero/pull/262), OPEN/DRAFT al iniciar. HEAD inspeccionado mediante GitHub y `git fetch origin pull/262/head`: `fd8be3ca651be71040e143ce688a525cc404cf45`, igual al corte solicitado. Rama exclusiva creada desde ese HEAD: `work/detroid-262-engine`. No se incorporó main ni se modificó la rama detroid.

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

## QA real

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

## Archivos y cierre de bloques

- Modificados: `lib/detroid/engine.ts`, `lib/detroid/saved-comparison.ts`, `tests/detroid-engine.test.mjs`, `tests/detroid-saved-comparison.test.mjs`.
- Nuevos: `lib/detroid/f1-professional-simulation.ts`, `lib/detroid/f1-reference-case.ts`, `tests/detroid-engine-f1.test.mjs` y este documento.
- Conservados sin cambios: campaign, progress, retrospective, practice-actions, practice-action-contract y todos los archivos de otros frentes.

Bloque 1 entrega comparación e integridad. Bloque 2 entrega descubrimiento, recursos, referencia extensa, criterios y revisión pura. Ambos ofrecen los contratos anteriores y pasan QA focal; el build/regresión ampliada se registran arriba.

Estimación orientativa del alcance propio F1: **35%**. Refleja motor/comparador reutilizados y ampliados más una referencia técnica; no porcentaje de pruebas ni avance global del PR. El peso editorial de ocho etapas/24 capítulos, calibración, transferencia a casos diferentes y efectos entre capítulos sigue pendiente. Una referencia no completa una etapa ni la campaña.

Bloqueador real para declarar la referencia lista y multiplicarla: pilotaje profesional y calibración de criterios; para usarla en producto: adaptador versionado de acciones, autorización y presentación del Frente 2. No existe un fallo técnico local pendiente que justifique reconstruir otro motor.

Siguiente tarea no duplicada: revisión editorial de v2/v3 con desacuerdos documentados, duración observada y ejemplos de varias justificaciones defendibles. Tras ese gate, completar el segundo capítulo de Comprender, su rúbrica y efectos entre capítulos conservando causa y versión. No se crean pilotos de otros puestos sin escenarios/criterios validados. Sin merge ni despliegue.
