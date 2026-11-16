# Regularización del selector propio — candidato no promovido

## Decisión

Se entrenó un candidato neuronal propio nuevo, pero **no mejoró ninguna respuesta**
en los tres conjuntos medidos. No se sustituyó la referencia ni se integró el
candidato al runtime. Sus pesos quedan únicamente en `.cache`, no en el repositorio.

| Medición | Referencia | Candidato con variaciones |
|---|---:|---:|
| Aciertos de validación de FAQ | 94/236 | 99/236 |
| Pérdida de validación, menor es mejor | 2.601229 | 2.613506 |
| Respuestas correctas, desarrollo principal | 21/24 | 21/24 |
| Respuestas correctas, adicional | 11/12 | 11/12 |
| Transferencia previamente medida | 3/6 | 3/6 |
| Regresión | 134/134 | 134/134 |

Los aciertos y pérdidas de validación se recalcularon con los pesos reales de
ambos artefactos. Cinco aciertos más no compensan automáticamente una pérdida
peor ni constituyen mejora conversacional. El checkpoint del candidato se eligió
por la pérdida de validación en época 4, no por las preguntas de desarrollo.
No se buscaron nuevas recetas con las etiquetas del challenge.

La puerta sin regresiones pasa en los tres conjuntos observados. La nueva puerta
de promoción del suplemento exige además recuperar respuestas nuevas y **falla
en los tres**. La calidad completa sigue en **FAIL, exit 2**, por abstenciones.
Esta distinción evita llamar mejora a un candidato que solo conserva lo anterior.

## Entrenamiento propio y reproducibilidad

Se reutiliza `npm run nara:selector:train -- --regularized`: mismo entrenador y red
2048→24→61, 50,701 parámetros, tanh y softmax con Adam propio, sin pesos externos.
La receta predefinida crea dos variaciones por vector público de entrenamiento:
elimina características al azar con tasa 0.35, semilla 717 y renormaliza el vector.
No crea hechos ni textos nuevos. Conserva al menos dos características cuando
existen y mantiene separado el grupo de cada FAQ.

Las 994 filas de entrenamiento producen 2,982 vectores. Las 236 filas de validación
no se aumentan ni se usan para gradientes. No se leen memoria, sesiones, empresas,
empleados, fixtures de evaluación ni modelos externos durante el entrenamiento.
Las preguntas de evaluación permanecen fuera de entrenamiento y validación.

Dos ejecuciones finales del candidato produjeron archivos idénticos byte por byte.
El entrenador por defecto también reprodujo byte por byte el candidato anterior:
la opción experimental no cambia su comportamiento sin `--regularized`.

Hash de pesos experimental:
`37afa4abf3afc02203847c6aa41c0809dc8ca7ff455da5bac7437f7711eec96d`.
Proveniencia, configuración, hashes de implementación y resultados completos:
[selector-regularization-evidence.json](selector-regularization-evidence.json).
No es evaluación humana independiente ni porcentaje de precisión general.

## Comparación segura sin reemplazar respuestas

`proposeSupplementalFaqAnswer` conserva literalmente cualquier propuesta
fundamentada del sistema de referencia. Solo evalúa al segundo candidato si el
primero se abstuvo. Comprueba integridad de pesos y que ambos manifiestos públicos
sean iguales; reutiliza selección aceptada, controles de privacidad, índices
opacos, comprobación de FAQ y revalidación de la página antes de devolver la cita.

Esta interfaz es experimental y offline. No selecciona modelos en rutas, no
aprende de usuarios y no activa el candidato. La comparación de los tres CLI
usó el modelo entrenado real; las pruebas de límites usan modelos controlados.

## Comandos ejecutados

```sh
npm run nara:selector:train -- --regularized
npm run nara:selector:train -- --regularized --output=/tmp/nara-selector-regularized-final-repro.json
npm run nara:selector:train -- --output=/tmp/nara-selector-reference-repro.json
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-regularized.json
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-regularized.json --additional
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-regularized.json --transfer
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
npm run test:nara:brain
```

El test nuevo está integrado en `npm run test:nara:neural`. En este bloque se
corrieron explícitamente los mismos diez archivos con `--test-isolation=none`:
**PASS 57/57**, incluidos seis casos nuevos de variaciones reproducibles, grupos
reservados, vectores inválidos, preservación de respuestas, integridad, privacidad
y rechazo de sobrescritura. Cerebro: **PASS**, tres archivos. TypeScript: **PASS**,
exit 0. Entrenamientos y reproducción: **PASS**. `git diff --check`: **PASS**.

NOT RUN en este bloque: suite nativa y guías completas (no se cambiaron),
`nara:aprender`, captura/evaluación del sitio, build global, QA autenticado y
producción. Sus resultados previos no se recertifican. La falta de snapshot
verificado sigue pendiente; no se fabricó uno para aprobar.

## Archivos y siguiente paso

Modificados: `scripts/nara-selector-train.mjs`,
`scripts/nara-faq-rescue-evaluate.mjs`, `lib/nara/neural-faq-rescue.mjs`,
`package.json` y la tarjeta del modelo. Nuevos:
`scripts/lib/nara-selector-augmentation.mjs`,
`tests/nara-selector-regularization.test.mjs` y esta documentación/evidencia.
No se duplicó el entrenador ni se añadieron comandos de publicación.

Este experimento no resuelve las siete preguntas pendientes ni la generalización
limitada. El próximo trabajo debe estudiar representación de acciones y audiencia
(persona frente a líder), con validación reservada, en lugar de promover más pesos
solo por aumentar aciertos de entrenamiento. Hace falta además revisión humana
independiente y verificación del sitio real antes de integrar al runtime.

El PR #720 sigue en borrador. No hay merge, despliegue solicitado, SQL remoto,
publicación, sincronización de producción, activación, pagos o cambios a datos
reales. No hay migración ni variable nueva. Las guías de Claude permanecen intactas.
Existe una red auxiliar propia; este candidato no es un modelo generativo y su
entrenamiento no equivale a preparación para producción.
