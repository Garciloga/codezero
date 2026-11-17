# Variantes públicas de cortesía: candidata separada, sin promoción

Se añadió la receta determinista `public-faq-courtesy-v1`: «Hola, [pregunta]», «Necesito ayuda: [pregunta]», «Por favor, [pregunta]» y «[pregunta] Gracias.». Conserva íntegros sujetos, negaciones, cantidades, condiciones y orden de la pregunta pública. No genera sinónimos ni certifica equivalencias semánticas nuevas. No consulta anotaciones, feedback privado o servicios externos.

El constructor compartido admite un callback opcional de variantes, acotado a ocho textos de hasta 800 caracteres. La receta real filtra entradas privadas, instrucciones y preguntas inválidas antes de crear variantes. Cada variante hereda el grupo de su FAQ. Entrenamiento y validación conservan grupos disjuntos; se comprueba que ninguna de las 42 preguntas conocidas entre en entrenamiento ni validación y que no se añadan preguntas de la regresión. Algunas consultas canónicas de regresión ya estaban en el dataset original: no se presentan como evaluación ciega.

## Resultados

La candidata de 18→16→2 mantiene 338 parámetros, encoder y umbrales. Usa 10,680 pares de entrenamiento y 2,856 de validación, frente a 5,232 y 1,416 antes. El checkpoint seleccionado en época 64 clasifica 10,646/10,680 pares de entrenamiento y 2,848/2,856 de validación. Los tamaños y formulaciones cambiaron; estos recuentos no son precisión de respuestas ni una comparación directa de generalización.

En inferencia aislada con los mismos controles:

| Conjunto conocido | Fuente/FAQ esperada antes | Con variantes | Abstenciones actuales |
|---|---:|---:|---:|
| Principal | 1/24 | 2/24 | 22 |
| Adicional | 0/12 | 1/12 | 11 |
| Transferencia ya observada | 0/6 | 0/6 | 6 |

Las tres respuestas corresponden al rango de horas extra, botón para guardar nombre y avisos pendientes como leídos. Todas coinciden con extractos FAQ anotados y fuente verificable local. No se certifica el sitio desplegado. En regresión selecciona 87/134 fuentes esperadas y se abstiene en 47, frente a 78 y 56 antes; esos extractos no tienen validación semántica independiente.

**No promover.** El modo aislado sigue modificando las 134 salidas protegidas de regresión. La ampliación introduce seis vectores contradictorios de entrenamiento (mínimo 13 errores), frente a cero en el dataset estructural anterior; en validación no hay contradicciones exactas. Ahora 290 pares de validación comparten representación con entrenamiento. Los recuentos se refieren a un dataset mayor y no prueban fuga de preguntas. La mejora de una a tres respuestas entre 42 es limitada y ocurre en conjuntos ya usados para desarrollo.

En modo suplemento, la candidata solo emite la respuesta de rango de horas extra: los pasos previos ya resuelven las demás. Se conservan los hashes de las 42 respuestas de desarrollo y las 134 de regresión. Los nueve extractos alternativos continúan pendientes; no se aplican propuestas de revisión.

## Reproducción y compatibilidad

```sh
npm run nara:neural:faq:candidate:train -- --question-variants
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --structure-ranker=.cache/nara-neural/faq-structure-variants-candidate.json --structure-only
# Repetir con --additional y --transfer. Omitir --structure-only para modo suplemento.
```

Artefacto nuevo separado: `.cache/nara-neural/faq-structure-variants-candidate.json`; hash de pesos `16aa709018a46d73f9e68fc89a1bebfb1d292e510c6ebacad7102dff2e41bb20`. Reportes de evaluación de la receta en `faq-variants-*-evaluation.json` y `faq-variants-only-*-evaluation.json`, separados de la candidata sin variantes y de v2.

Cambiar el constructor invalida manifiestos de código anteriores. Se respaldaron ambos candidatos previos como `*-before-variants.json` y se reprodujeron con los comandos originales:

```sh
npm run nara:neural:faq:candidate:train
npm run nara:neural:faq:train -- --output=.cache/nara-neural/faq-pair-v2-candidate.json
```

Se verificó igualdad exacta de pesos, métricas y dataset de ambos modelos anteriores; solo cambia su procedencia local. No se eluden verificaciones ni se actualizan referencias congeladas. La ejecución sin la opción conserva la receta de datos original. No hay flags, migraciones o dependencias nuevas ni cambios en runtime, guías o publicaciones.

## Verificación

- PASS: 136 pruebas de software, incluyendo cinco nuevas de conservación de condiciones, privacidad, particiones, exclusión de preguntas conocidas y reproducción del dataset original.
- PASS: TypeScript, exit 0; tres pruebas del cerebro; entrenamiento y reproducción de modelos previos, exit 0.
- PASS: conservación de 176 salidas del suplemento; 14 preguntas de seguridad por conjunto en ambos modos.
- FAIL, exit 2: calidad completa aislada en los tres conjuntos y suplemento principal/adicional. PASS, exit 0: suplemento transferencia. La ejecución principal v2 conserva referencias y sigue en FAIL por seis extractos pendientes.
- NOT RUN: sitio, aprendizaje estadístico desde memoria/feedback, build completo, QA autenticado, revisión independiente y producción en este bloque.

Evidencia: `query-variants-evidence.json`. No se publican variantes como guías ni se usan datos reales, SQL remoto, merge, despliegue o activación. Se conserva el trabajo de Claude. Siguiente paso: estudiar los conflictos introducidos y ampliar la diversidad lingüística con evidencia pública y una evaluación reservada, conservando los controles actuales.

Hay entrenamiento e inferencia neuronales propios para clasificación/relevancia. El modelo generativo propio sigue sin implementar. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos); los tres aciertos de desarrollo no representan el porcentaje del proyecto.
