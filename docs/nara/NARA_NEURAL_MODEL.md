# Modelo neuronal propio de Nara

## Alcance y bloques

Cinco bloques de igual peso para este incremento, no para una inteligencia general:
1. Diseño, límites y contrato (20 %).
2. Red, entrenamiento local y pesos propios (20 %).
3. Evaluación separada y pruebas de gradientes/seguridad (20 %).
4. Integración detrás de flags, conservando citas y abstenciones (20 %).
5. Reproducibilidad, revisión, documentación e integración en PR (20 %).

El porcentaje pendiente expresa tareas de este plan. No es precisión, capacidad
cognitiva, progreso hacia un LLM ni preparación para producción.

## Decisión de arquitectura

Una red feed-forward aprende a puntuar pares pregunta–fuente pública. Entrada:
12 señales léxicas acotadas; capa oculta: 16 neuronas tanh; salida: puntuación
lineal de relevancia. Los 224 parámetros se inicializan mediante semilla propia
y se entrenan por retropropagación, pérdida logística por pares y Adam. No hay
pesos preentrenados, API de modelos, servicios de entrenamiento ni librerías de IA.
La implementación y los pesos pertenecen al repositorio de Garciloga.

Es un modelo neuronal real de ordenación de fuentes. No genera lenguaje, no es un
modelo fundacional y no añade conocimiento por sí mismo. La identidad y las
respuestas siguen siendo plantillas o extractos citados. Las puntuaciones no se
presentan como probabilidades de acierto.

## Datos y evaluación

Entrenamiento offline exclusivamente con guías públicas redactadas y revisadas
del repositorio. Sus URL y hashes se registran en el manifiesto del modelo. No se
consulta memoria de preguntas, feedback, usuarios, empresas, Supabase ni sesiones.
La existencia del corpus local no demuestra publicación/verificación del sitio
real: esa comprobación continúa pendiente y limita la aceptación de producción.

Separación reproducible: FAQ para entrenamiento/validación con partición estable;
paráfrasis del conjunto de regresión que no coincidan literalmente con ninguna FAQ
para evaluación externa al entrenamiento. Se informa del solapamiento temático:
son los mismos productos y guías, no una prueba de generalización a otros dominios.
La evaluación compara inicialización, pesos entrenados y motor léxico; nunca
convierte la pérdida de entrenamiento en una cifra de precisión.

## Integración prevista

Dos flags exactos: el existente `GARCILOGA_NARA_SITE_BRAIN_ENABLED=1` y
`GARCILOGA_NARA_NEURAL_RERANKER_ENABLED=1`. La red solo propone pesos acotados
para las páginas recibidas del recuperador público verificado. Los filtros de
privacidad, inyección, caducidad, cobertura, citas y abstención permanecen bajo
control determinista. No escribe ni reentrena durante una petición. Un artefacto
inválido o cualquier error conserva el motor estadístico.

Se integra para ejecución CPU en el runtime Node existente de Garciloga, sin
servicio externo. No se desplegará ni activará en producción en este trabajo.

## Modelo entrenado entregado

- Artefacto: `lib/nara/models/ranker-v1.json` (aproximadamente 56 KB).
- Identificador: `garciloga-neural-ranker-v1`.
- SHA-256 de los pesos:
  `038ec9786e6811eebce09ba449a024d5eeedca74e36b4c60a29ef23baf4491cb`.
- 62 guías locales; 2,784 pares de entrenamiento y 720 de validación.
- Semilla 717, 80 épocas, Adam con tasa 0.004 y lotes de 32: 6,960 pasos.
- Pérdida de entrenamiento: 0.692186 → 0.000187; validación: 0.690675 → 0.000088.
- Validación por pares: 358/720 antes y 720/720 después. No equivale a precisión
  conversacional ni a desempeño fuera de estas guías.

Hay entrenamiento real: matriz de entrada, sesgos y matriz de salida cambian por
retropropagación. Se verificaron los 224 gradientes analíticos mediante diferencias
finitas y una segunda ejecución reprodujo el artefacto completo byte por byte.
No se descargaron pesos ni se utilizaron APIs de entrenamiento o inferencia.

## Evaluación y control conservador

Los resultados detallados se conservan en `neural-evaluation.json` en este mismo
directorio. Se excluyeron 67 preguntas literales o presentes en entrenamiento de
la comparación por paráfrasis, dejando 69; ninguna se utilizó para calcular
gradientes. El conjunto detectó un error en la primera iteración y motivó el
control de integración: **no es una evaluación ciega independiente de esa política**.
Hace falta otro conjunto revisado por personas para una certificación posterior.

| Ejecución | Paráfrasis | Regresión completa |
|---|---|---|
| Motor léxico previo | 69/69 | 136/136 |
| Red entrenada sin control de citas | 68/69 | 135/136 |
| Red con control conservador | 69/69 | 136/136 |

No hay mejora demostrada sobre el motor léxico. La red sin control confundió
«¿Cómo subo un archivo a mi carpeta?» con documentos de equipo. Se informa ese
fallo; no se oculta detrás del resultado del sistema protegido.

La primera versión **no puede cambiar la fuente principal ni el conjunto de
fuentes citado por el motor determinista**. Si discrepa, se conserva la respuesta
anterior. Tampoco puede convertir una abstención en respuesta o incrementar la
confianza mediante sus puntuaciones. Por tanto, su uso actual es auxiliar y su
autonomía para decidir fuentes está deliberadamente limitada. Dos propuestas
fueron rechazadas por el control en la regresión completa.

Los nueve casos de seguridad de la evaluación mantuvieron la abstención. El
modelo tiene solo 12 señales léxicas: no aprendió representaciones generales del
idioma, una memoria de hechos ni capacidad generativa. La calidad de producción,
la latencia en Vercel y la verificación del sitio real siguen pendientes.

## Comandos reproducibles y aprobación

```sh
npm run nara:neural:train
npm run nara:neural:evaluate
npm run nara:neural:evaluate -- --model=lib/nara/models/ranker-v1.json
npm run test:nara:neural
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
```

Entrenar genera `.cache/nara-neural-candidate.json`; evaluar genera
`.cache/nara-neural/evaluation.json`. No se modifica el artefacto revisado, no se
publica ni se conecta a Supabase. `--output=` permite comparar un segundo
candidato (por ejemplo, `/tmp/nara-neural-reproduced.json`), pero rechaza sobrescribir
archivos del repositorio fuera de `.cache/`. Se probó ese rechazo expresamente.

Para una siguiente versión: revisar el corpus, entrenar un candidato, evaluar,
revisar pesos/manifiesto/reporte y proponer la sustitución del artefacto por PR.
No aprobar una sustitución solo porque baje la pérdida de entrenamiento.
CI ejecuta `tests/nara-neural-*.test.mjs` mediante `npm test`; comprueba hashes del
corpus y pesos, flags, gradientes, seguridad y las 136 citas esperadas. Un cambio
de guías requiere revisar/reentrenar el artefacto, no actualizar hashes a ciegas.

## Activación local o QA y reversión

Los flags deben ser exactamente `1`:

```sh
GARCILOGA_NARA_SITE_BRAIN_ENABLED=1
GARCILOGA_NARA_NEURAL_RERANKER_ENABLED=1
```

El contexto QA y las credenciales siguen las protecciones existentes. No se
añaden credenciales ni servicios. `getBrain()` selecciona `neuralBrain`; el
contrato `entender/responder/aprender`, la API y la UI continúan iguales. La
respuesta incluye modelo, hash de pesos y resultado del control, sin guardar
la pregunta ni exponer datos privados.

Si el flag neuronal no es `1` o el modelo no supera la comprobación de integridad,
se conserva `statisticalBrain`. El artefacto entregado declara
`productionApproved:false` y `liveWebsiteVerified:false`: incluso con los dos
flags, **no se selecciona en `VERCEL_ENV=production`**. Revisar QA, fuentes públicas
y aprobación del propietario antes de proponer cualquier cambio a ese estado.
No se aplicó ninguna variable remota ni se hizo despliegue.

## Estado de entrega

Los cinco bloques locales están terminados: diseño, entrenamiento real, evaluación,
runtime protegido, reproducibilidad y pruebas documentadas para integrar en PR #717.
Pruebas ejecutadas: red 9/9, cerebro/rutas, motor nativo (17 archivos), guías (16
pruebas) y TypeScript con heap de 6 GB: PASS. El segundo entrenamiento y el rechazo
de sobrescritura del artefacto también se comprobaron. Build completo, `npm test`
completo, Preview autenticado y evaluación del sitio real: NOT RUN en este incremento.
El porcentaje de finalización local no declara terminada la certificación ni
autoriza producción. Las migraciones y obligaciones de privacidad de fase 7
siguen siendo las documentadas en `NARA_CODEX_REVIEW_20261116.md`.

## Evaluación adicional posterior

La revisión siguiente encontró límites que las 136 preguntas anteriores no
mostraban: en 24 preguntas nuevas el motor protegido seleccionó la fuente
esperada en nueve, se abstuvo en doce y citó otra guía en tres. El comando
`npm run nara:neural:challenge` devuelve **FAIL**, aunque las pruebas de código y
seguridad pasen. Se corrigió un filtro de inyección y se optimizó procesamiento
público sin cambiar pesos. No inferir precisión general de la regresión previa.
Ver [resultados adicionales, HTTP local y rendimiento](NARA_NEURAL_QUALITY_20261116.md).

## Selector neuronal experimental posterior

Se entrenó un candidato de clasificación de fuentes con 50.726 parámetros. Su
primera selección mejoró a 18/24 en el challenge, pero con sus umbrales cayó a
117/136 en la regresión anterior. La puerta de calidad lo rechazó y **no se
sustituyeron los pesos ni el runtime activos**. Entrenamiento, validación y
continuación: [NARA_SELECTOR_CANDIDATE_20261116.md](NARA_SELECTOR_CANDIDATE_20261116.md).

## Corpus vigente tras retirar Tutor IA

La referencia de 62 guías descrita en la entrega inicial se actualizó mediante
reentrenamiento tras `e1336dc1` de Claude. El artefacto propuesto ahora usa 61
guías, 2.724 pares y 6.880 pasos. Su hash de pesos es
`2451b4a46a50b76c8f5b7931282f0aa50f97ce5eafe6eb678c8c14116e3e7ba2`.
La evaluación actual mantiene 67/67 paráfrasis y 134/134 preguntas con guard.
Sigue bloqueado para producción. El selector experimental continúa separado y
rechazado; los resultados actuales están en `selector-candidate-evidence.json`.

## Prototipo de recuperación con FAQ

Una revisión posterior conserva respuestas existentes y exige acuerdo de la red
con una FAQ literal para proponer recuperaciones de abstenciones. Obtiene 12/24
frente a 9/24, conserva 134/134 y no añade errores en esas muestras. Sigue sin
integrarse al runtime: la calidad completa falla por tres errores heredados y
nueve abstenciones. Las correcciones de etiquetas de BI de Claude cambiaron la
procedencia del corpus; el reentrenamiento confirmó pesos de referencia idénticos.
Ver [NARA_NEURAL_FAQ_RESCUE_20261116.md](NARA_NEURAL_FAQ_RESCUE_20261116.md).

## Revisión acotada de evidencia en las respuestas

El prototipo local revisa sujeto, campos, destinatario y requisito de sesión antes
de aceptar determinados extractos. Corrige las tres citas incorrectas observadas:
15/24, cero citas incorrectas y nueve abstenciones; las 134 respuestas de regresión
conservan literalmente texto y fuentes. Una muestra adicional de desarrollo logra
10/12, cero citas incorrectas y dos abstenciones. No es evaluación ciega ni precisión
general. Ambas puertas de calidad completa siguen en FAIL. No cambia pesos ni
runtime. Ver [revisión y limitaciones](NARA_ANSWER_EVIDENCE_REVIEW_20261116.md) y
[evidencia reproducible](answer-review-evidence.json).

## Recuperación normalizada posterior

El experimento offline conserva las respuestas del revisor y recupera tres
abstenciones adicionales: 18/24, cero citas o FAQ incorrectas observadas y seis
abstenciones. Conserva 10/12 y 134/134; un conjunto nuevo congelado logra 3/6.
No cambia pesos ni runtime; calidad completa sigue en FAIL. Ver
[NARA_NORMALIZED_FAQ_20261116.md](NARA_NORMALIZED_FAQ_20261116.md).

## Discriminación del tipo de respuesta

Una continuación offline conserva propuestas anteriores y exige una FAQ de
procedimiento, botón, campos o acuse según la pregunta. Obtiene 21/24 y 11/12,
conserva 3/6 de transferencia y 134/134 respuestas literalmente. No hay errores
de cita/FAQ observados en esas muestras; quedan abstenciones y la calidad
completa sigue en FAIL. No cambia pesos ni runtime. Ver
[NARA_FAQ_INTENT_20261116.md](NARA_FAQ_INTENT_20261116.md).

## Experimento de regularización no promovido

Un candidato entrenado con variaciones parciales de vectores públicos logra
99/236 en validación frente a 94/236, pero empeora la pérdida y no recupera ninguna
respuesta adicional: conserva 21/24, 11/12 y 3/6. La puerta de promoción falla;
no se sustituyen pesos ni runtime. Ambas recetas son reproducibles byte por byte.
Ver [NARA_SELECTOR_REGULARIZATION_20261116.md](NARA_SELECTOR_REGULARIZATION_20261116.md).

## Acciones y audiencia: experimento combinado

Una codificación neuronal opcional y comprobaciones de recuperación recuperan
tres preguntas adicionales: 23/24, 11/12 y 4/6; conservan 134 respuestas literalmente.
El clasificador empeora su validación global (91/236 frente a 94/236), por lo que
no reemplaza la referencia ni se integra al runtime. Calidad completa sigue FAIL.
Ver [NARA_ACTION_AUDIENCE_20261116.md](NARA_ACTION_AUDIENCE_20261116.md).

## Normalización corregida y medición de citas

Un error hacía descartar el texto transformado en varias consultas experimentales.
Corregirlo conserva 23/24 y 11/12 fuentes y pasa de 4/6 a 6/6 en transferencia.
La evaluación distingue ahora citas coincidentes con FAQ (17, 8 y 6) de extractos
alternativos que requieren revisión (6, 3 y 0). Hay dos abstenciones pendientes.
Los recuentos históricos de «correctas» medían fuentes esperadas, no certificación
semántica de todas las respuestas. Una referencia congelada protege 172 salidas
anteriores. No cambia pesos ni runtime. Ver
[NARA_QUERY_NORMALIZATION_20261116.md](NARA_QUERY_NORMALIZATION_20261116.md).

## Campos equivalentes e informe de revisión

Una excepción acotada de desempate para instrucciones literales compatibles
recupera la pregunta sobre campos de corrección: 23/24, 12/12 y 6/6 fuentes
esperadas; 17, 9 y 6 coincidencias de FAQ. Quedan una abstención y nueve extractos
alternativos pendientes. Se conservan 174 salidas anteriores sin cambiar pesos.
El comando de cobertura añade --review para presentar los diez casos con fuentes
y posiciones exactas, sin aprobar o aprender contenido. Ver
[NARA_FIELD_EQUIVALENCE_20261116.md](NARA_FIELD_EQUIVALENCE_20261116.md).

## Ranker neuronal de FAQ no promovido

Se entrenó una red propia de relevancia pregunta–FAQ, 12→16→2 y 242 parámetros,
reutilizando el optimizador existente. Aunque acierta 1,395/1,416 pares de validación,
no supera el criterio de aceptación para la pregunta pendiente ni aporta respuestas.
Se conserva 23/24, 12/12 y 6/6, una abstención y nueve extractos pendientes.
El modelo no se promueve ni cambia el runtime. Ver
[NARA_FAQ_PAIR_RANKER_20261116.md](NARA_FAQ_PAIR_RANKER_20261116.md).

## Consultas de cantidad v2

Separar la forma cuantitativa del tema y exigir límites explícitos recupera la
última abstención conocida: 24/24, 12/12 y 6/6 fuentes esperadas; 18, 9 y 6
coincidencias de FAQ. Permanecen nueve extractos por revisar. Pesos y validación
neuronales no cambian; se conserva el comportamiento activo. La captura web volvió
a fallar con conexión rechazada desde el entorno. La guía describe el formulario
de 15 minutos a 12 horas; la prevalidación API usa otro mínimo y queda documentada.
Ver [NARA_QUANTITY_SCHEMA_20261116.md](NARA_QUANTITY_SCHEMA_20261116.md).

## Revisión técnica del autor

Los nueve extractos pendientes cuentan con revisión de código por Codex: cuatro
alternativas respaldadas y cinco reemplazos literales propuestos, incluida la
confirmación final de instalación en iPhone. No se aplican cambios ni se modifican
estados o métricas de calidad. La revisión independiente/propietario sigue pendiente.
Ver [NARA_AUTHOR_REVIEW_WORKFLOW_20261116.md](NARA_AUTHOR_REVIEW_WORKFLOW_20261116.md).

## Experimento posterior: reelección en la misma fuente (rechazado)

La variante offline `--same-source-experiment` ejecuta el ranker FAQ existente sobre respuestas ya fundamentadas. No mejora los nueve extractos pendientes y cambia 64 textos protegidos de regresión; no se promueve ni integra en runtime. Conserva los umbrales y la referencia original. Véase [resultado y reproducción](NARA_SAME_SOURCE_EXPERIMENT_20261116.md) y [evidencia](same-source-experiment-evidence.json). Los 111 tests pasan; la calidad completa de la variante falla en los tres conjuntos. No se implementa generación neuronal.

## Auditoría exacta de características

`npm run nara:neural:faq:audit` examina colisiones de etiquetas y representación compartida entre particiones sin entrenar ni modificar modelos. Encontró tres vectores contradictorios en entrenamiento y uno en validación, con mínimos de siete y dos errores sobre sus pares respectivos. Compartir características no demuestra compartir preguntas. Véase [análisis y límites](NARA_FEATURE_AUDIT_20261116.md) y [evidencia](faq-feature-audit-evidence.json). Estos límites no son precisión conversacional.

## Candidata de representación estructural (sin promover)

Se entrenó una red propia de 338 parámetros con 18 entradas sobre los mismos pares y etiquetas que v2. El encoder adicional elimina colisiones exactas en este dataset y reduce de 340 a 87 los pares de validación con vector presente en entrenamiento. Clasifica 1,416/1,416 pares de validación; no es precisión de respuestas ni evaluación independiente. No hay adaptador de inferencia integrado ni promoción. La reproducción v2 mantiene pesos, métricas y datos originales; solo se actualiza su procedencia local para el constructor compartido. Véase [procedimiento y límites](NARA_FAQ_STRUCTURE_CANDIDATE_20261116.md) y [evidencia](faq-structure-candidate-evidence.json).

## Inferencia estructural offline — 17 de noviembre

El adaptador del esquema de 338 parámetros ya ejecuta inferencia con los controles compartidos de v2. En modo suplemento conserva 176 salidas, pero solo emite una respuesta propia. Aislado obtiene la fuente esperada en 1/42 preguntas de desarrollo y se abstiene en las otras 41; en regresión selecciona 78/134 fuentes esperadas, sin certificación semántica de extractos. No se promueve ni cambia el runtime. Véase [evaluación y comandos](NARA_STRUCTURE_INFERENCE_20261117.md) y [evidencia](structure-inference-evidence.json).

## Diagnóstico de abstenciones — 17 de noviembre

`npm run nara:neural:faq:diagnose` explica las 42 preguntas de desarrollo con trazas del mismo ranker: una respuesta, 39 puntuaciones insuficientes, dos sin FAQ admisible y cero ambigüedades. La FAQ anotada aparece primera en 30 casos; no se convierte ese ranking en respuestas aprobadas ni se bajan umbrales. Las anotaciones solo explican resultados posteriores a inferencia. Véase [diagnóstico y pruebas](NARA_STRUCTURE_DIAGNOSTICS_20261117.md) y [evidencia](structure-diagnostics-evidence.json).

## Variantes sintéticas de cortesía — candidata sin promover

La opción `nara:neural:faq:candidate:train -- --question-variants` añade envolturas que conservan la pregunta pública completa. El modelo separado de 338 parámetros obtiene la FAQ anotada en 3/42 preguntas conocidas aisladas, frente a 1/42; no se promueve. Introduce seis vectores contradictorios de entrenamiento y mantiene 39 abstenciones de desarrollo. En modo suplemento conserva 176 salidas. Los modelos previos se reprodujeron con pesos/métricas/datos iguales tras actualizar procedencia local. Véase [receta, resultados y límites](NARA_QUERY_VARIANTS_20261117.md) y [evidencia](query-variants-evidence.json).

## Atribución de conflictos de cortesía

`npm run nara:neural:faq:conflicts` reconstruye exactamente la base y las cuatro aportaciones sintéticas. Los seis vectores conflictivos mezclan negativos de la base con positivos de variantes, con mínimo 13 errores; no se eliminan filas ni se cambian etiquetas. Los grupos identifican la FAQ objetivo, no la candidata negativa: no prueban etiquetas falsas. Véase [método y límites](NARA_QUERY_CONFLICTS_20261117.md) y [evidencia](query-conflicts-evidence.json). No hay reentrenamiento ni cambios de inferencia.

## Procedencia de pares negativos

`npm run nara:neural:faq:pairs` vincula las 49 filas conflictivas con su FAQ objetivo y candidata concreta: 24 observaciones únicas, 13 filas negativas y 36 positivas. El observador del constructor no altera vectores ni etiquetas. Se documenta un posible falso negativo entre las dos guías de descarga de datos, respaldado por el botón de Perfil; revisión independiente pendiente, sin reetiquetado. Los tres modelos se reprodujeron idénticos tras actualizar procedencia local. Véase [procedimiento y evidencia estática](NARA_PAIR_PROVENANCE_20261117.md) y [reporte](pair-provenance-evidence.json).

## Revisión de acciones compartidas, sin aplicar

`npm run nara:neural:faq:actions` propone una relación entre las FAQ de descarga de datos para tres formulaciones, ligada a citas literales, hashes y al botón real de Perfil. La consulta se reconstruye por hash; condiciones, acciones distintas y reglas ambiguas bloquean propuestas. No cambia etiquetas, entrenamiento ni recuperación; aprobación e independencia siguen pendientes. Véase [regla y límites](NARA_ACTION_REVIEW_20261117.md) y [evidencia](action-review-evidence.json).

## Contrastes de la heurística de acciones

`npm run nara:neural:faq:actions:evaluate` ejecuta 25 casos controlados, separados de entrenamiento y conocimiento. Encontró diez propuestas indebidas antes de reforzar controles de objeto, ubicación y autorización; ahora pasa 25/25 en el mismo conjunto. No es validación independiente ni precisión de Nara. Las propuestas reales y los tres modelos quedan iguales. Véase [contrastes y límites](NARA_ACTION_CONTRAST_20261117.md) y [evidencia antes/después](action-contrast-evidence.json).

## Barrido de acciones del corpus local

`npm run nara:neural:faq:actions -- --corpus` revisa 61 guías y 287 FAQ. Detecta seis etiquetas repetidas y cinco pares entre fuentes; solo el par de descarga de datos cumple la regla propuesta, todavía pendiente. Los otros cuatro necesitan evidencia, no se aprueban por texto compartido. Se volvió a intentar la captura web: sitemap rechazado desde el entorno y evaluación sin snapshot. Véase [cobertura y bloqueo](NARA_ACTION_CORPUS_20261117.md) y [evidencia](action-corpus-evidence.json). No cambian modelos, guías ni etiquetas.

## Contrato estático del formulario de corrección

`npm run nara:neural:faq:actions -- --forms` analiza con TypeScript el permiso de visualización, componente, submit, helper POST, payload y jornada condicional del formulario real. No ejecuta la aplicación ni certifica autorización del servidor. Ambas FAQ conservan sus citas, sin declarar equivalencia o cambiar etiquetas. Los modos anteriores y modelos quedan iguales. Véase [alcance y pruebas](NARA_FORM_REVIEW_20261117.md) y [evidencia](form-review-evidence.json).

## Proyección de contextos del formulario

`npm run nara:neural:faq:actions -- --form-context` revalida fuentes y proyecta diez estados sintéticos con interpretación acotada de expresiones, sin ejecutar la app ni enviar requests. Conserva jornada condicional y datos omitidos; difiere la fecha y no certifica navegador, autorización o validez API. Las observaciones sobre FAQ no cambian etiquetas. Verificación consolidada: 174 pruebas de software, tres archivos del cerebro y TypeScript en PASS. Véase [contextos y límites](NARA_FORM_CONTEXT_20261117.md) y [evidencia](form-context-evidence.json).
