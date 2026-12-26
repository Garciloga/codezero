# V46 — recuperación documental de preguntas nuevas

Se incorpora un buscador léxico experimental con sinónimos, ponderación por frecuencia documental y coincidencia de preguntas y títulos. Solo emite sugerencias internas (hasta tres guías, con referencia a FAQ), nunca respuestas. Respeta las abstenciones y las rutas protegidas del motor editorial V43. El índice V42 es histórico; no demuestra actualidad HTTP ni exactitud semántica. No se habilitan pesos neuronales.

Se congelaron 24 preguntas positivas y 12 negativas antes de puntuar. Cero coincidencias normalizadas frente al banco de 1000, casos V44 y preguntas FAQ. No se prueba separación semántica ni frente a todos los conjuntos históricos; etiquetas redactadas por el asistente, no independientes. El método fue fijado antes de puntuar, pero se diseñó con conocimiento de las guías.

Resultados: buscador anterior top 3: 22/24; nuevo top 3: 21/24, top 1: 20/24; unión de los dos conjuntos de hasta tres sugerencias cada uno: 23/24 (no equivale a top 3 combinado). El nuevo método no generó sugerencias en 12/12 negativos; el anterior sí tuvo sugerencias internas en cuatro negativos, sin emitir respuestas. Ninguno produjo respuestas en los negativos. No se sustituye el buscador existente ni se incorporan las sugerencias al flujo de respuestas. No cambia la cobertura de respuestas candidatas conocida (102/1000), sin certificación independiente.

9/9 comprobaciones ejecutadas con módulos reales V43 y V46 en aislado JavaScript con transformación ESM. Suite nativa preparada, no ejecutada aquí. Recuento histórico acumulado 657. No entrenamiento, despliegue ni conciencia demostrada. El siguiente paso V47 será mejorar la selección conjunta de fuentes con una evaluación congelada diferente y revisión de errores, preservando las abstenciones.

Reproducir: `node --test tests/nara-retrieval-v46.test.mjs`. El nombre de métrica combinedTop3 en el JSON histórico representa la unión de hasta seis resultados, no tres.
