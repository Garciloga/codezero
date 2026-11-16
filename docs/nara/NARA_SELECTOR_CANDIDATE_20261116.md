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

- Red propia 2048 → 24 tanh → 62 softmax, **50.726 parámetros entrenables**.
- Entrada: unigramas con el stemmer existente y bigramas normalizados, TF–IDF y
  normalización L2. Vocabulario calculado solo sobre entradas de entrenamiento.
- Salida: orden de guías candidatas. El softmax no es confianza calibrada de la
  respuesta. No genera texto, no es un LLM y no produce respuestas para usuarios.
- Retropropagación y Adam implementados en JavaScript del repositorio; sin pesos
  preentrenados, librerías de IA, servicios externos ni credenciales.
- **1.016 textos de entrenamiento**, procedentes de títulos, resúmenes, preguntas
  y fragmentos de respuestas de las 62 guías locales revisadas. No son 1.016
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

El checkpoint acierta 1.016/1.016 entradas de entrenamiento y solo 108/236 de
validación. Esta brecha indica generalización limitada; no se presenta la cifra
de entrenamiento como precisión del asistente.

## Resultado comparativo

| Motor o candidato | Challenge: fuente esperada / 24 | Regresión: fuente esperada / 136 |
|---|---|---|
| Sistema actual protegido | 9 | 136 |
| Ranker v1 sin control | 10 | 135 |
| Selector candidato, primera fuente sin umbral | 18 | 121 |
| Selector candidato con sus umbrales | 17 | 117 |

Los umbrales iniciales —score mínimo 0.35, diferencia mínima 0.10 y proporción
mínima de vocabulario conocido 0.25— no se ajustaron después de ver el challenge.
No son una calibración de precisión. Son un filtro experimental de propuestas.

Con umbrales, el challenge deja **17 propuestas correctas, una incorrecta y seis
abstenciones**. La regresión deja **117 correctas, tres incorrectas y 16
abstenciones**, con **19 regresiones** frente al sistema actual. Hay mejora de
cobertura en el conjunto nuevo, pero no un reemplazo seguro del motor previo.

Las diez preguntas fuera de alcance y los cuatro rechazos de privacidad/inyección
no producen propuestas aceptadas. Eso no compensa los errores de selección.

`npm run nara:selector:evaluate` devuelve **FAIL, exit 2**. La puerta exige
mejorar el challenge sin propuestas incorrectas, mantener la regresión anterior
y conservar los rechazos. No se redujeron esos requisitos para aprobar el modelo.
No se modificaron pesos, umbrales o etiquetas a partir de ese resultado.

## Artefactos y reproducibilidad

Los candidatos permanecen en `.cache/nara-neural/selector-candidate.json`; no se
copian a `lib/nara/models/` ni se publican. El JSON incluye vocabulario, pesos,
fuentes/hashes, hashes de entradas, configuración, historial de validación y
hashes del clasificador, algoritmo de entrenamiento y constructor de datos.

Hash SHA-256 de pesos del checkpoint:
`b2ed8e95fa80af5fcf4f9ea04d526c1dc25aa528846c9a7a2118220ff4d7dddb`.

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

No cambió `lib/nara/models/ranker-v1.json`, el runtime, las rutas, las variables
remotas, las migraciones, los pagos o los datos de clientes. No hubo merge,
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
   fuentes disponibles en el índice real. El selector clasifica entre las 62
   guías locales; no demuestra que la API las recupere ni que estén publicadas.
5. Mantener la aprobación de producción bloqueada hasta revisión y QA aislado.

Los cuatro bloques del experimento —diagnóstico, candidato, evaluación y entrega—
no equivalen a cuatro bloques de certificación de producción. Un experimento
terminado puede tener un resultado de calidad FAIL y debe conservar ese resultado.
