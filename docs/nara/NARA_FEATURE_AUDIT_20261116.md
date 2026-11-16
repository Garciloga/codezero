# Auditoría exacta de características — 16 de noviembre de 2026

Se añadió `npm run nara:neural:faq:audit`. Reconstruye el dataset público actual y agrupa entradas por igualdad exacta de las 12 características que recibe el modelo de relevancia. No ejecuta ni entrena el modelo, no cambia etiquetas, no usa memoria privada y no aplica propuestas.

| Partición | Pares etiquetados | Vectores distintos | Vectores con etiquetas opuestas | Errores mínimos por representación |
|---|---:|---:|---:|---:|
| Entrenamiento | 5,232 | 2,497 | 3 | 7 |
| Validación | 1,416 | 782 | 1 | 2 |

Un clasificador determinista que recibe exactamente la misma entrada no puede emitir simultáneamente ambas etiquetas. La suma de las frecuencias minoritarias da este límite, contando los pares repetidos con su frecuencia actual. No demuestra que una etiqueta esté mal, ni identifica por sí sola una característica que resuelva el conflicto. Aumentar únicamente las neuronas no elimina estas colisiones.

Las particiones comparten 153 vectores distintos: 340 pares de validación tienen una representación presente en entrenamiento. Un vector compartido presenta mayorías de etiqueta distintas entre particiones. Se confirmó que no hay hashes de consulta ni grupos FAQ compartidos. La igualdad de características **no prueba preguntas duplicadas ni fuga de entrenamiento**; limita la interpretación de la validación como prueba de entradas nunca observadas por el modelo.

Los valores `exactInputAccuracyCeiling` del JSON son techos matemáticos sobre estos pares etiquetados, no resultados de inferencia, precisión de respuestas ni certificación de Nara. No se modifica el resultado de validación anterior de 1,395/1,416 pares. Los pocos conflictos exactos tampoco explican por sí solos los nueve extractos pendientes.

El comando guarda `.cache/nara-neural/faq-feature-audit.json`. La evidencia versionada está en `faq-feature-audit-evidence.json`, con hashes de corpus, dataset, implementación y grupos de colisión. El hash de dataset coincide con el del candidato FAQ v2 existente: se auditó su representación actual, sin regenerar sus pesos. No necesita credenciales, red, snapshot del sitio o un modelo descargado.

La comparación canoniza vectores dispersos: ordena índices y omite ceros explícitos, sin redondear valores distintos. Rechaza índices duplicados/fuera de rango, valores no finitos o fuera de [0,1] y etiquetas diferentes de 0/1. No copia campos arbitrarios de los registros en el reporte.

Pruebas ejecutadas:

- PASS: 23 pruebas con `--test-isolation=none`, que cubren auditoría, ranker FAQ, variante en la misma fuente y corpus neuronal. Incluyen las cinco pruebas nuevas de colisiones, límites, igualdad canónica, particiones, entrada inválida y salida sin campos adicionales.
- PASS: `npm run nara:neural:faq:audit`, exit 0.
- PASS: TypeScript con heap 6144 MB, exit 0.
- PASS: comparación del hash de dataset y corpus con el artefacto FAQ v2; `git diff --check`.
- NOT RUN en este bloque: suite neuronal completa, evaluación de calidad completa, cerebro, aprendizaje, sitio, QA autenticado, build completo y producción. No se cambia el resultado anterior: variante en la misma fuente rechazada y nueve revisiones independientes pendientes.

No hay cambios en recuperadores, encoder, pesos, guías, anotaciones, flags, migraciones ni runtime. No se modifica el trabajo de Claude ni se ejecuta SQL remoto, merge, despliegue, publicación o modificación de datos reales.

Siguiente paso: estudiar una representación que preserve distinciones relevantes, contrastando sus conflictos y generalización con esta referencia antes de reentrenar. La auditoría no elimina conflictos mediante cambios de etiquetas ni incorpora respuestas de prueba al entrenamiento. Las redes propias siguen siendo de clasificación/relevancia; no existe un modelo generativo propio implementado.

Estimación orientativa del alcance original: 65% completado, 35% restante (±15 puntos). Esta herramienta mejora el diagnóstico; no se cuenta como aumento de capacidad de respuesta.
