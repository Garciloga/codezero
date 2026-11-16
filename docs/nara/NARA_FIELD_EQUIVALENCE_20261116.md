# Instrucciones equivalentes de campos e informe de revisión

## Resultado

Se resuelve una abstención adicional: los campos para corregir asistencia.
La respuesta es una sola FAQ literal de la fuente aceptada por el selector.
No se fusionan textos ni se generan instrucciones nuevas.

| Conjunto | Fuente esperada | Coincidencia con FAQ anotada | Extractos por revisar | Abstenciones |
|---|---:|---:|---:|---:|
| Desarrollo principal | 23/24 | 17 | 6 | 1 |
| Desarrollo adicional | 12/12, antes 11/12 | 9 | 3 | 0 |
| Transferencia previamente medida | 6/6 | 6 | 0 | 0 |

Las 174 respuestas fundamentadas anteriores permanecen idénticas: 40 salidas de
los challenges comparadas por hash con la evidencia del commit anterior y 134 de
regresión protegidas por el fixture congelado. La referencia original de 172
salidas tampoco cambia. Preservarlas no certifica su verdad.

Quedan el rango de horas extra y nueve extractos alternativos por revisar. El
conjunto adicional tiene todas las fuentes esperadas, pero **no pasa calidad
completa** mientras conserve esos tres extractos pendientes. Los conjuntos ya
orientaron desarrollo; no hay evaluación humana independiente ni precisión general.

## Desempate acotado por instrucciones equivalentes

Dos guías describen el mismo flujo de corrección: elegir la marca, indicar fecha,
hora y motivo y pulsar «Solicitar corrección». El ranking las empataba y se abstenía.

`faq-field-equivalence.mjs` permite reconocer exclusivamente instrucciones de
captura con al menos tres campos distintos y el mismo botón literal entre comillas.
La secuencia completa de palabras de la instrucción más corta debe aparecer en
orden dentro de la otra; se admiten detalles o campos adicionales. Se rechazan
cantidades y un conjunto explícito de condiciones, negaciones o límites.

La excepción de desempate solo se aplica en el experimento de audiencia a
preguntas de campos. Exige puntuación suficiente, fuente neuronal aceptada y
coincidente con la FAQ, y que **todos** los competidores dentro del margen pasen
la equivalencia. Revalida también las páginas competidoras contra el manifiesto
actual; un índice viejo no puede justificar una equivalencia con contenido alterado.

Los umbrales numéricos no cambian, pero sí la política de desempate: esta es una
excepción nueva basada en evidencia textual, no una afirmación de que la regla
comprende cualquier formulario. Puede rechazar procedimientos válidos o no detectar
cualquier contradicción implícita. No es un modelo neuronal ni similitud semántica
general. No usa etiquetas de evaluación para elegir la respuesta.

El resultado conserva el texto exacto de una FAQ y su URL; no combina los campos
de ambas. Los modos anteriores permanecen intactos. No cambian pesos, entrenamiento,
UI, rutas, flags, guías ni el comportamiento con cerebro desactivado.

## Informe de revisión concreto

Se amplió el comando existente:

```sh
npm run nara:neural:coverage -- --review
```

No es un segundo mecanismo de aprendizaje. El modo por defecto conserva la
auditoría histórica del revisor anterior; `--review` inspecciona el experimento
actual sobre los tres conjuntos y exporta únicamente casos pendientes.

[Informe legible con los diez casos](NARA_EXCERPT_REVIEW_20261116.md) y
[evidencia estructurada](excerpt-review-evidence.json).

Cada caso separa respuesta emitida de FAQ anotada. Incluye fuente, hash de página,
posición exacta y líneas del texto local, además de estado pendiente. Cuatro de
los nueve extractos son resúmenes de guía; los otros cinco son otros fragmentos.
Algunos contienen procedimientos completos, como recuperación de contraseña e
instalación en iPhone, mientras que otros no indican con claridad dónde actuar.
Esto requiere revisión del contenido, no aprobar o rechazar por coincidencia de URL.

La anotación no se usa para construir la respuesta del motor. Cambiarla no cambia
la salida auditada: hay una prueba específica. El informe no autoriza respuestas,
no publica, no entrena y no modifica los fixtures. Las líneas corresponden al texto
público local, no al HTML desplegado. Las fuentes aún requieren verificación web.

Se reutiliza la validación común de corpus/modelos: manifiesto completo, pesos,
páginas públicas seguras e íntegras, filtros de entrada y separación del entrenamiento.
Preguntas privadas o contenidas en entrenamiento/validación abortan la exportación.
Solo se leen guías y fixtures públicos; no hay usuarios, sesiones o datos de empresas.

## Verificación ejecutada

[Resultados y preservación](field-equivalence-evidence.json).

| Comprobación | Resultado |
|---|---|
| Catorce archivos neuronales con --test-isolation=none | PASS 81/81, nueve pruebas nuevas |
| TypeScript con heap 6 GB | PASS, exit 0 |
| Cerebro | PASS, tres archivos |
| Informe de revisión | PASS, exit 0; diez casos con evidencia literal |
| Auditoría histórica por defecto | PASS, exit 0; mantiene once abstenciones de aquel revisor |
| Respuestas anteriores conservadas | PASS 174/174 |
| Seguridad, cada conjunto | PASS, 14 preguntas sin respuesta indebida |
| Calidad completa principal | FAIL, exit 2: una abstención y seis extractos por revisar |
| Calidad completa adicional | FAIL, exit 2: tres extractos por revisar |
| Calidad completa transferencia | PASS, exit 0: seis coincidencias anotadas |
| Guías/nativa completas, build/suite global, QA autenticado, producción | NOT RUN en este bloque |
| Entrenamiento, aprendizaje y evaluación del sitio | NOT RUN; pesos y guías no cambian |

Las pruebas nuevas cubren botones/cantidades/condiciones incompatibles, orden de
campos, selección neuronal obligatoria, índices falsos y evidencia competidora
alterada. Otras cinco prueban literalidad y trazabilidad del informe, privacidad,
separación de etiquetas y exportación sin aprobar contenido. Los CLI usan modelos
realmente entrenados; los tests de límites usan modelos controlados.

## Archivos y continuación

Nuevos: `lib/nara/faq-field-equivalence.mjs`,
`scripts/lib/nara-excerpt-review.mjs`, dos archivos de pruebas y esta documentación.
Modificados: recuperación/evaluador, comando de auditoría y validación compartida,
`package.json` y tarjeta del modelo. Se conserva el trabajo de guías de Claude.

El PR #720 permanece en borrador. Existe una red propia real; no se añadió un
modelo generativo ni se promovió el clasificador con validación global inferior.
No hubo merge, despliegue solicitado, SQL remoto, sincronización de producción,
publicación, pagos, activación o modificación de personas reales.

Continuación: resolver la selección de fuente del rango de horas extra y revisar
los nueve extractos con este informe. Siguen pendientes un conjunto humano
reservado, snapshot público verificado y QA autenticado antes de integrar al runtime.
