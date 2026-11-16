# Acciones y audiencia — candidato neuronal y recuperación offline

## Resultado y límites

El candidato combinado con comprobaciones de acción y audiencia recupera tres
preguntas adicionales. Conserva las respuestas fundamentadas anteriores.

| Conjunto | Referencia anterior | Experimento combinado | Citas/FAQ incorrectas | Abstenciones |
|---|---:|---:|---:|---:|
| Desarrollo principal | 21/24 | 23/24 | 0/0 | 1 |
| Desarrollo adicional | 11/12 | 11/12 | 0/0 | 1 |
| Transferencia medida anteriormente | 3/6 | 4/6 | 0/0 | 2 |
| Regresión anterior | 134/134 | 134/134 | 0/0 | 0 |

La validación global del clasificador nuevo **empeora**: 91/236 y pérdida 2.688992,
frente a 94/236 y pérdida 2.601229. No se promueve como reemplazo del selector.
La mejora observada corresponde a la combinación experimental en estos casos,
no a capacidad general demostrada del modelo. El candidato no se integra al runtime.

Las tres colecciones ya orientaron desarrollo; la denominada transferencia no es
un conjunto ciego independiente en esta entrega. No hubo revisión humana externa.
Se mantienen las preguntas y etiquetas; no se usaron para gradientes ni elección
de checkpoint. Las reglas posteriores de recuperación sí se desarrollaron a
partir de los fallos observados, y por eso no se certifica precisión general.

## Representación y entrenamiento propios

`selector-semantics.mjs` añade características explícitas de subir, firmar, abrir,
solicitar, aprobar, acuse, campos, objeto y audiencia textual. Conserva las palabras
y bigramas anteriores y añade formas normalizadas. Solo las palabras de la consulta
y los textos públicos determinan esas características. «Propio» y «de otra persona»
son señales lingüísticas, **no identidad, permisos ni rol autenticado**.

La nueva codificación `actions-audience-v1` está en el vocabulario del artefacto.
Sin ella se conserva el comportamiento anterior; codificaciones desconocidas se
rechazan. Se reutilizan el mismo entrenador y red 2048→24→61, 50,701 parámetros,
con tanh, softmax y Adam propios. No se incorporan modelos preentrenados ni servicios.
La receta conserva semilla/hiperparámetros y elige el checkpoint por pérdida de
validación de FAQ, en época 8. No se combina con el experimento de dropout.

El split permanece en 994 textos públicos de entrenamiento y 236 de validación,
con grupos de FAQ separados. No se leen preguntas aprendidas, usuarios, sesiones,
empleados o datos de empresas. Los hashes incluyen las características codificadas,
las implementaciones y el manifiesto público. Dos ejecuciones finales producen
archivos idénticos byte por byte. Hash de pesos:
`28b0356d1975a34b562b65d93ea141ec854b3faf79f881068db655f0d67f8ac3`.

La referencia se reentrenó tras añadir la codificación opcional. Sus pesos y
vocabulario son idénticos; solo se actualizó la procedencia del código. El modelo
activo de 224 parámetros tampoco cambia. Todos los candidatos nuevos permanecen
en `.cache`, sin copiar pesos al runtime ni al repositorio.

## Recuperación con acción y audiencia

El selector nuevo por sí solo no recuperó ninguna respuesta: obtuvo 21/24,
11/12 y 3/6. Elegía varias guías adecuadas, pero el ranking de FAQ aún prefería
preguntas sobre otra persona o sobre pedir una firma en vez de firmar.

`faq-audience.mjs` comprueba la audiencia explícita de la pregunta contra la FAQ y
exige que subir/firmar/pedir firma aparezca como acción del encabezado. No permite
apropiarse de una acción mencionada en otra frase de la respuesta. Añade
correspondencias acotadas entre constancia/comprobante y petición/solicitud, y
rechazo/bloqueo en esta recuperación experimental; no publica un léxico global.
No son reglas generales de comprensión del español.

El modo `--audience` solo se usa con un suplemento explícito. Primero conserva
cualquier respuesta fundamentada de la referencia y solo prueba la alternativa en
sus abstenciones. Exige aceptación neuronal, acuerdo de fuente/FAQ, requisitos de
respuesta, margen, integridad e índice opaco y revalidación literal de la página.
No se bajaron los umbrales. Las respuestas son extractos literales, no generación.

Se recuperan subir un archivo a la carpeta propia, firmar un documento recibido y
los datos de una constancia de firma. Quedan cuatro preguntas: rango de horas
extra, campos para una corrección de asistencia, rechazo de vacaciones y abrir
una constancia completada. Los motivos están en la evidencia.

## Evidencia y verificación

[Resultados, hashes y casos](action-audience-evidence.json).

```sh
npm run nara:selector:train -- --semantic
npm run nara:selector:train -- --semantic --output=/tmp/nara-selector-semantic-repro.json
npm run nara:selector:train -- --output=/tmp/nara-selector-current-reference.json
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --additional
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --transfer
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
npm run test:nara:brain
npm run test:nara:guides
```

| Comprobación ejecutada | Resultado |
|---|---|
| Once archivos neuronales con --test-isolation=none | PASS 65/65, ocho pruebas nuevas |
| TypeScript, heap 6 GB | PASS, exit 0 |
| Cerebro | PASS, tres archivos |
| Guías | PASS, cuatro archivos |
| Entrenamiento y reproducción del candidato | PASS, byte por byte |
| Compatibilidad de pesos y vocabulario de referencia | PASS |
| Hash del dataset con vectores codificados | PASS |
| Sin regresiones, tres conjuntos | PASS |
| Seguridad, cada conjunto | PASS, 14 preguntas sin respuesta indebida |
| Ganancia experimental del suplemento | PASS en principal y transferencia; FAIL en adicional, sin nuevas respuestas |
| Calidad completa | FAIL, exit 2 en tres evaluaciones |
| Build/suite global, suite nativa completa, QA autenticado y producción | NOT RUN |
| Captura/evaluación del sitio y nara:aprender | No repetidos; no se recertifican resultados anteriores |

Las 134 respuestas conservan literalmente texto y fuentes. Los CLI usan el
candidato realmente entrenado; los tests de límites usan modelos controlados.
La puerta de ganancia por conjunto no es autorización global del modelo ni de
producción. Sigue pendiente el snapshot público realmente verificado.

## Entrega

Modificados: `neural-selector.mjs`, `faq-normalization.mjs`,
`neural-faq-rescue.mjs`, los scripts de entrenamiento/evaluación y `package.json`.
Nuevos: `selector-semantics.mjs`, `faq-audience.mjs`,
`scripts/lib/nara-selector-semantic-dataset.mjs`,
`tests/nara-selector-semantics.test.mjs` y documentación/evidencia.

El PR #720 permanece en borrador. Se inspeccionaron los cambios de main, incluido
#721: no modifican este corpus ni los módulos de Nara. No se sobrescribió trabajo
ajeno. Sin cambios de UI, guías de Claude, flags, migraciones o datos reales.
No se solicitó despliegue ni se ejecutaron merge, SQL remoto, publicación, sync de
producción, activación o pagos. El cerebro apagado mantiene su comportamiento.

La red propia existe y este candidato tiene pesos entrenados reales; no es un
modelo generativo. La siguiente validación necesita preguntas reservadas con
revisión humana y tratamiento de las cuatro abstenciones antes de proponer
integración. No promover un clasificador con peor validación global a partir de
estas pocas recuperaciones observadas.
