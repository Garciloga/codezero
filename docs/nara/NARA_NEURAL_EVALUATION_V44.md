# Nara V44 — evaluación congelada de clasificación neuronal

Se fijó antes de puntuar un conjunto diagnóstico nuevo de 50 preguntas con una etiqueta por categoría y 15 negativos (fuera de dominio, ambiguos, mixtos, privados y acciones no autorizadas). Se contrastaron cadenas normalizadas y canónicas contra los dos soportes y los conjuntos conocidos V5/V6/V7/V10 y el banco de 1000: 3490 filas inspeccionadas, con duplicaciones entre fuentes; cero coincidencias exactas/canónicas de los 65 casos. Las etiquetas las redactó el asistente; no es una evaluación humana independiente ni prueba de aislamiento semántico. No usar para entrenamiento ni para elegir umbrales.

Se ejecutaron los internos reales V7 con los pesos congelados V7 y V10, mezclas 0 y 1, y sus respectivos soportes. Umbral exploratorio fijado previamente t=0.4, margen=0.15; mínimo 10 aceptados, precisión 90% y cero negativos aceptados. No se activó ese umbral en el predictor. Los scores no son probabilidades calibradas de exactitud factual.

| Modo | Top 1 | Top 3 | Aceptaría positivos | Correctos aceptados | Aceptaría negativos |
| --- | --- | --- | --- | --- | --- |
| V7 base | 39/50 | 48/50 | 18 | 18 | 0/15 |
| V7 neuronal | 38/50 | 47/50 | 31 | 29 | 5/15 |
| V10 base | 38/50 | 48/50 | 19 | 19 | 0/15 |
| V10 neuronal | 37/50 | 48/50 | 34 | 31 | 3/15 |

Los dos modos neuronales incumplen el criterio de negativos y no mejoran top 1. Los modos base pasan el criterio exploratorio solo en este diagnóstico pequeño; eso no autoriza activación. La puerta real V7 es nula y se comprobó abstención 65/65; la puerta V10 también permanece nula. No se infiere comportamiento de toda la ruta editorial de esos resultados. Decisión: mantener puerta neuronal desactivada. No se reentrenó, no se modificaron pesos ni producción. La cobertura editorial V43 de 102/1000 candidatas no se modifica ni se certifica con esta prueba.

14/14 comprobaciones ejecutadas en aislado JS sobre los módulos y artefactos reales. Se prepararon 15 pruebas Node, incluyendo una adicional de reproducción de los números registrados; la suite nativa no se ejecutó aquí. Recuento histórico acumulado: 626/626 comprobaciones reportadas, no una tasa de acierto general.

Reproducir: `node --test tests/nara-neural-evaluation-v44.test.mjs` y `node scripts/nara-neural-evaluation-v44-run.mjs`. V45 debe preparar persistencia segura y criterios de lanzamiento sin activar automáticamente la red neuronal. No se ha demostrado conciencia subjetiva.
