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

## Corpus con la guía del simulador Prisma v2 (2026-11-16)

La guía pública `simulador-prisma` cambió el corpus. Se reentrenó el candidato
(`npm run nara:neural:train`) y se evaluó (`npm run nara:neural:evaluate`) antes de
reemplazar `ranker-v1.json`: 70/70 preguntas no vistas y 137/137 de regresión, 0
regresiones y 0 fallas de seguridad. Pesos: `39f2c0dffee06dc03bcf235726b793240e143a6f97ec0f0e749c922ad77d4a72`.
`productionApproved`, `autoPublish` y `privateData` siguen en `false`.

## Situaciones de industria en el simulador (2026-11-17)

La guía `simulador-prisma` sumó una pregunta sobre situaciones de industria. Candidato
reentrenado y evaluado antes de reemplazar `ranker-v1.json`: 71/71 no vistas, 142/142
de regresión, 0 regresiones y 0 fallas de seguridad. Pesos: `86389f0638668ed46a0577a845812ffef86bdce1110421b94fb28b4aebc24586`.
`productionApproved`, `autoPublish` y `privateData` siguen en `false`.

## Simulaciones compartidas con el equipo (2026-11-17)

Nueva guía `simulaciones-compartidas-prisma` (líderes) y compartir en `simulador-prisma`.
Candidato reentrenado y evaluado antes de reemplazar `ranker-v1.json`: 73/73 no vistas,
145/145 de regresión, 0 regresiones y 0 fallas de seguridad. Pesos: `fa257cd7ddcd6a294659178539d2140c4da11730ad47519d17253049250a2ca1`.
`productionApproved`, `autoPublish` y `privateData` siguen en `false`.

## Corpus de guías al 24 de diciembre de 2026

Las guías cambiaron desde el último artefacto. Candidato reentrenado y evaluado antes de
reemplazar `ranker-v1.json`: 122/122 no vistas, 333/333 de regresión, 0 regresiones y
0 fallas de seguridad en 9 casos. Pesos: `115a42e999871e269da387856a88ff72523321a2382f21a8b277e3c9bdf67f70`.
`productionApproved`, `autoPublish` y `privateData` siguen en `false`: no se activa en producción.

## Corpus de guías al 26 de diciembre de 2026

Se agregaron las guías `business-operations`, `business-intelligence` y `nara-y-knowledge`, y se precisó
`preguntarle-a-nara`. Candidato reentrenado y evaluado antes de reemplazar `ranker-v1.json`: 127/127 no vistas,
338/338 de regresión, 0 regresiones y 0 fallas de seguridad en 9 casos. Pesos:
`fcd026f677b8b2904f1444b30219a4ad81650de9e2eb1222af64e78880c89961`.
`productionApproved`, `autoPublish` y `privateData` siguen en `false`: no se activa en producción.

## Corpus de guías con cursos, kudos, gastos y viajes

Se agregaron o precisaron las guías de rechazo de firma, inscripción a cursos, kudos, gastos y viajes. Candidato
reentrenado y evaluado antes de reemplazar `ranker-v1.json`: 128/128 no vistas, 352/352 de regresión,
0 regresiones y 0 fallas de seguridad en 9 casos. Pesos:
`acc0376bca6ebadcecf6fcad43f34e814b5c7bf309f8d4df63cb7da46807ea6e`.
`productionApproved`, `autoPublish` y `privateData` siguen en `false`: no se activa en producción.

## Corpus de guías con Background Screening

El propietario confirmó el 26 de diciembre de 2026 que Screening sigue encendido en producción. Se agregaron
tres guías: equipo que verifica, persona candidata y empresa cliente. Candidato reentrenado y evaluado antes de
reemplazar `ranker-v1.json`: 135/135 no vistas, 359/359 de regresión, 0 regresiones y 0 fallas de seguridad en
9 casos. Pesos: `fdd5506167eedf401897926939874a321944f1a26c64959f7f51b14d2f02bb12`.
`productionApproved`, `autoPublish` y `privateData` siguen en `false`: no se activa en producción.
