# V47 — selección conservadora de fuentes

Fusión de rangos de los dos buscadores V43/V46, restringida a las sugerencias léxicas con FAQ presente en el índice histórico. Compara rangos, distingue desacuerdo entre buscadores de contradicción semántica (no demostrada) y rechaza fuentes o metadatos manipulados. No genera respuestas ni autoriza acciones. No hay integración productiva.

Conjunto nuevo congelado antes de puntuar: 24 preguntas y 12 negativos redactados por el asistente; cero coincidencias normalizadas con banco, FAQ, V44 y V46. No demuestra aislamiento semántico ni etiquetado independiente.

Resultados: top 1 original 21/24, top 3 22/24; V46 top 1 15/24, top 3 16/24; V47 top 1 15/24, top 3 16/24. Dos desacuerdos en primera posición entre buscadores. Cero sugerencias V47 en 12 negativos y cero respuestas. La fusión pierde seis aciertos top 3 netos respecto al original; no se promueve. Una coincidencia de guías no prueba corrección factual, y rankingDivergence no significa contradicción del contenido. Mantener original y utilizar V47 solo para diagnóstico offline. No cambia la cobertura de respuestas V43 (102/1000 candidatas no certificadas).

13/13 comprobaciones estructurales ejecutadas en aislado JavaScript con ESM transformado y módulos reales del repositorio. Estas no significan que la recuperación alcance su objetivo de calidad; la comparación falla el criterio de no regresión. Suite Node de reproducción preparada, no ejecutada. Acumulado histórico 670 comprobaciones. Sin cambios de producción, entrenamiento ni conciencia demostrada.

Reproducir: `node --test tests/nara-source-selection-v47.test.mjs`. V48: investigar selección alternativa que conserve recuperación original, mida abstención y revise errores con casos nuevos, sin ajustar V47 sobre el conjunto congelado y volver a llamarlo evaluación independiente.
