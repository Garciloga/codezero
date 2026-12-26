# Selector neuronal candidato — experimento local

Este incremento aborda la selección de fuentes sin sustituir el modelo del
runtime. El modelo actual solo ajusta pesos del recuperador; su guard impide
cambiar la fuente principal y, por diseño, conserva errores anteriores. Se
construyó y entrenó un clasificador neuronal de fuentes para comparar una
arquitectura que no depende exclusivamente de esas doce señales agregadas.

**Decisión: no promover el candidato.** Mejora selección en preguntas nuevas,
pero pierde respuestas de la regresión anterior. No se integró a `brain.ts`, a
la API ni a la UI; no hay nuevo flag ni cambio de comportamiento para usuarios.

## Arquitectura, datos y entrenamiento

- Red propia 2048 → 24 tanh → 61 softmax, **50.701 parámetros entrenables**.
- Entrada: unigramas con el stemmer existente y bigramas normalizados, TF–IDF y
  normalización L2. Vocabulario calculado solo sobre entradas de entrenamiento.
- Salida: orden de guías candidatas. El softmax no es confianza calibrada de la
  respuesta. No genera texto, no es un LLM y no produce respuestas para usuarios.
- Retropropagación y Adam implementados en JavaScript del repositorio; sin pesos
  preentrenados, librerías de IA, servicios externos ni credenciales.
- **994 textos de entrenamiento**, procedentes de títulos, resúmenes, preguntas
  y fragmentos de respuestas de las 61 guías locales revisadas. No son 994
  preguntas de usuarios independientes. No se lee memoria, votos ni Supabase.
- **236 textos de validación**, separados por grupo de FAQ. No se mezcla una
  pregunta de validación con su respuesta en entrenamiento. Se eliminan además
  duplicados normalizados entre ambas particiones; hay pruebas para comprobarlo.
- Los 24 casos del challenge anterior no entraron al entrenamiento. Su hash y
  las fuentes esperadas permanecieron intactos. Son preguntas conocidas durante
  el diseño, por lo que esto no es una evaluación ciega independiente.

Configuración fijada antes de evaluar el challenge: semilla 717, 64 épocas de
búsqueda, Adam 0.006, lote 32, regularización L2 0.00005. Cada cuatro épocas se
mide pérdida de validación y se conserva el mejor checkpoint. Fue la **época 12**;
los 2.048 pasos reportados corresponden a la búsqueda completa, no al checkpoint
exportado (384 pasos). No se seleccionó época por resultados del challenge.

El checkpoint acierta 994/994 entradas de entrenamiento y solo 97/236 de
validación. Esta brecha indica generalización limitada; no se presenta la cifra
de entrenamiento como precisión del asistente.

## Resultado comparativo

| Motor o candidato | Challenge: fuente esperada / 24 | Regresión: fuente esperada / 134 |
|---|---|---|
| Sistema actual protegido | 9 | 134 |
| Ranker v1 sin control | 10 | 133 |
| Selector candidato, primera fuente sin umbral | 19 | 118 |
| Selector candidato con sus umbrales | 17 | 104 |

Los umbrales iniciales —score mínimo 0.35, diferencia mínima 0.10 y proporción
mínima de vocabulario conocido 0.25— no se ajustaron después de ver el challenge.
No son una calibración de precisión. Son un filtro experimental de propuestas.
Después del cambio de corpus, dos preguntas de cocina superaron esos filtros. Se
añadió un control conservador: dos términos de contenido conocidos y al menos
la mitad del contenido reconocido. Los bigramas genéricos no cuentan como tema.
Es una corrección motivada por pruebas observadas, no una evaluación ciega; no
se alteraron los gradientes ni las etiquetas y las dos preguntas se rechazan ahora.

Con umbrales, el challenge deja **17 propuestas correctas, una incorrecta y seis
abstenciones**. La regresión deja **104 correctas, cuatro incorrectas y 26
abstenciones**, con **30 regresiones** frente al sistema actual. Hay mejora de
cobertura en el conjunto nuevo, pero no un reemplazo seguro del motor previo.

Las diez preguntas fuera de alcance y los cuatro rechazos de privacidad/inyección
no producen propuestas aceptadas. Eso no compensa los errores de selección.

`npm run nara:selector:evaluate` devuelve **FAIL, exit 2**. La puerta exige
mejorar el challenge sin propuestas incorrectas, mantener la regresión anterior
y conservar los rechazos. No se redujeron esos requisitos para aprobar el modelo.
No se modificaron pesos ni etiquetas para aprobar el challenge. La corrección de
rechazo temático se declara arriba; la puerta de calidad sigue en FAIL.

## Artefactos y reproducibilidad

Los candidatos permanecen en `.cache/nara-neural/selector-candidate.json`; no se
copian a `lib/nara/models/` ni se publican. El JSON incluye vocabulario, pesos,
fuentes/hashes, hashes de entradas, configuración, historial de validación y
hashes del clasificador, algoritmo de entrenamiento y constructor de datos.

Hash SHA-256 de pesos del checkpoint:
`6a9f9be7e76979bb532fe2b1f7251fd80f28869e389b9a7d4d64f45cf1052d37`.

Se entrenó dos veces con la misma configuración y los artefactos completos fueron
idénticos byte por byte. El evaluador rechaza cambios del corpus, pesos o de la
implementación declarada. Se probó que el entrenador rechaza sobrescribir archivos
revisados del repositorio fuera de `.cache/`.

```sh
npm run nara:selector:train
npm run nara:selector:evaluate
npm run nara:selector:train -- --output=/tmp/nara-selector-reproduced.json
cmp .cache/nara-neural/selector-candidate.json /tmp/nara-selector-reproduced.json
npm run test:nara:neural
```

Estos comandos son un experimento de clasificación distinto del ranker v1,
no otro mecanismo de publicación. `nara:aprender` sigue generando propuestas de
conocimiento y `nara:site:learn` sigue capturando fuentes. Ninguno se ejecuta como
parte de las peticiones ni promueve automáticamente el selector.

## Verificación y alcance

Las pruebas del selector verifican gradientes en una red pequeña por diferencias
finitas, acumulación de minibatches, entrenamiento determinista, elección del
checkpoint, separación de datos, rechazo de tensores inválidos y límites de
privacidad/fuentes. No afirman que la calidad del candidato haya pasado.

Se ejecutaron también las pruebas neuronales previas, cerebro, recuperación nativa
y TypeScript con heap de 6 GB. Resultados y excepciones: `selector-candidate-evidence.json`.
No se ejecutaron build completo, suite global, navegador autenticado ni evaluación
del sitio real en este incremento.

El selector no se integró al runtime ni a las rutas. Se actualizó el artefacto de
referencia v1 por la retirada concurrente de una guía, según la sección siguiente.
No cambiaron variables remotas, migraciones, pagos o datos de clientes. No hubo merge,
despliegue, SQL remoto, publicación ni envío de datos a modelos externos.

## Continuación necesaria

1. Revisar ejemplos de lenguaje y desambiguación entre acciones de empleados y
   líderes; ampliar datos públicos revisados para entrenamiento, sin incorporar
   datos privados ni presentar los conjuntos ya observados como pruebas ciegas.
2. Reservar otro conjunto evaluado por el propietario. Si el challenge actual
   pasa a ser material de desarrollo, declararlo explícitamente.
3. Evaluar calibración de propuestas y recuperación de FAQ concretas, no solo
   la guía correcta. Este experimento no demuestra que el extracto responda todo.
4. Antes de sustituir un motor, preservar la regresión existente y comprobar
   fuentes disponibles en el índice real. El selector clasifica entre las 61
   guías locales; no demuestra que la API las recupere ni que estén publicadas.
5. Mantener la aprobación de producción bloqueada hasta revisión y QA aislado.

Los cuatro bloques del experimento —diagnóstico, candidato, evaluación y entrega—
no equivalen a cuatro bloques de certificación de producción. Un experimento
terminado puede tener un resultado de calidad FAIL y debe conservar ese resultado.

## Actualización concurrente del corpus y referencia

Claude retiró la guía del Tutor IA en `e1336dc1` porque la función no estaba
disponible según su auditoría. Se conservó esa retirada al integrar `fa35124d`: el
árbol vigente tiene 61 guías y 134 preguntas. Las cifras de la primera ejecución
con 62 guías, conservadas en el historial, no se presentan como prueba del árbol
actual. El challenge congelado permaneció intacto.

La comprobación del corpus impedía certificar el artefacto de referencia entrenado
con 62 guías. Se reentrenó y evaluó antes de proponer su actualización en el PR;
no se debilitó la comprobación de hashes. Mantiene arquitectura 12→16→1,
producción bloqueada y flags apagados por defecto. Esto no es la promoción del
selector experimental de 50.701 parámetros.

Referencia actual: hash de pesos
`2451b4a46a50b76c8f5b7931282f0aa50f97ce5eafe6eb678c8c14116e3e7ba2`.
Entrenamiento 2.724 pares, validación 720, 6.880 pasos; segunda ejecución idéntica.
Con su guard mantiene 67/67 paráfrasis y 134/134 preguntas, sin regresiones.
La prueba de pasos ahora comprueba la relación entre pares, lote y épocas,
en lugar del número fijo que correspondía al corpus anterior.
