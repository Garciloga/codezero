# Representación estructural y candidato neuronal propio

Se entrenó una red de relevancia candidata de Garciloga, 18→16→2, con 338 parámetros, retropropagación y Adam propios. Es clasificación de pares pregunta/FAQ, no generación de texto. No usa pesos, entrenamiento o servicios de terceros.

El encoder experimental conserva las 12 características v2 y agrega precisión léxica de encabezado/respuesta/título, cobertura de bigramas en encabezado/respuesta y relación de longitud entre consulta y encabezado. Los bigramas conservan orden de términos tras el tokenizador existente; no representan comprensión semántica completa. No se codifican URL, índice FAQ, identidad ni campos privados.

El constructor compartido del dataset acepta un encoder opcional. Los negativos se siguen seleccionando con la representación v2 original para no cambiar la dificultad de la comparación. Se verificó igualdad de etiquetas, grupos, consultas y las primeras 12 características para cada par. No se modifican guías, anotaciones, preguntas de desarrollo ni reglas de partición.

| Comprobación sobre los mismos pares | V2 | Candidata |
|---|---:|---:|
| Vectores contradictorios en entrenamiento | 3 | 0 |
| Vectores contradictorios en validación | 1 | 0 |
| Errores inevitables por igualdad de entradas, entrenamiento/validación | 7 / 2 | 0 / 0 |
| Pares de validación con vector presente en entrenamiento | 340 | 87 |
| Pares de validación correctamente clasificados por la red seleccionada | 1,395/1,416 | 1,416/1,416 |

El checkpoint candidato se seleccionó en época 56 por pérdida de validación (0.003213235458068341), usando el procedimiento existente. Clasifica 5,229/5,232 pares de entrenamiento correctamente. Son resultados de pares etiquetados, con positivos repetidos por el balanceo existente; **no son precisión conversacional ni certificación independiente**. El encoder se desarrolló después de observar auditorías y resultados previos; esta validación es de desarrollo. Ausencia de colisiones exactas tampoco demuestra ausencia de ambigüedad semántica.

Hash de pesos candidato: `317ebdd6bd2da26206eb460523465f9f26e9151cfe21d38b37a6d023e001de55`. Artefacto local: `.cache/nara-neural/faq-structure-candidate.json`. Esquema exclusivo `faq-pair-structure-candidate-v1`; el ranker actual lo rechaza. No hay adaptador de inferencia integrado, activación, promoción o cambios en respuestas. Los nueve extractos pendientes siguen pendientes.

## Reproducción y compatibilidad

```sh
npm run nara:neural:faq:candidate:train
npm run nara:neural:faq:audit
npm run nara:neural:faq:train -- --output=.cache/nara-neural/faq-pair-v2-reproduced.json
```

El cambio del constructor invalida la procedencia de código de artefactos v2 antiguos, aunque sus entradas por defecto no cambien. Se reprodujo el candidato v2 con el comando anterior y se comprobó igualdad exacta de pesos, métricas, dataset y hashes de consultas. Después se actualizó únicamente su manifiesto local en `.cache/nara-neural/faq-pair-v2-candidate.json`, conservando respaldo en `faq-pair-v2-before-encoder-hook.json`. Los pesos siguen en `166d04d486247b59d7b6bedd80467b4320cf8d821ccc8586e57391104b861379`. No se eluden verificaciones de procedencia ni se actualizan referencias congeladas.

En otro checkout, regenerar v2 usando `--output=.cache/nara-neural/faq-pair-v2-candidate.json` antes de los comandos históricos que validan su procedencia. El candidato estructural utiliza un nombre fijo separado; no sobrescribe el v2 ni los selectores de fuentes. Los artefactos locales no se publican ni se cargan en producción.

## Verificación ejecutada

- PASS: 121 pruebas de software con `--test-isolation=none`, incluidas cinco nuevas de encoder, orden, precisión, conservación del dataset y rechazo de esquema por el ranker actual.
- PASS: entrenamiento candidato y reproducción v2, exit 0; auditoría, exit 0; TypeScript, exit 0; tres pruebas del cerebro.
- PASS: ejecución real de los tres conjuntos con v2 reproducido: 42 respuestas de desarrollo conservan hashes de texto/fuentes y 134 respuestas de regresión conservan referencia; 14 casos de seguridad por conjunto sin fallos.
- FAIL: calidad completa actual principal y adicional, exit 2, por seis y tres extractos pendientes. PASS: transferencia actual, exit 0. No son evaluaciones de respuestas del candidato nuevo.
- NOT RUN: calidad de respuestas del candidato estructural, revisión independiente, aprendizaje estadístico, sitio, QA autenticado, build completo y producción en este bloque.

La evidencia está en `faq-structure-candidate-evidence.json`. No hay UI, flag, dependencia o migración nueva, ni SQL remoto, merge, despliegue, publicación o modificación de datos reales. Se conserva el trabajo de Claude.

Siguiente paso: adaptador offline de inferencia para este esquema y evaluación de respuestas completas, fuentes y privacidad contra referencias intactas. Un mejor clasificador de pares no autoriza por sí solo reemplazar el motor actual.

El cerebro determinista y las redes de clasificación/relevancia son propios; la interfaz futura no equivale a un modelo generativo. El modelo generativo propio sigue sin implementar. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos); estos resultados no justifican un incremento preciso del porcentaje global.
