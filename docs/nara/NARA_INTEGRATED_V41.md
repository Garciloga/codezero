# Nara V41 — validación integrada de la arquitectura

La inicialización real de V24 se conecta a V39 mediante la ruta de preguntas existente. El cargador V41 fija los once blobs del motor editorial y falla si cambian; la suite nativa reproduce el flujo y conserva el límite de producción. No sustituye guardas ni utiliza modelos externos.

Se ejecutaron conjuntamente 39 módulos reales y 16 artefactos históricos en un aislado JS con adaptación ESM y de lectura/URL/hash (se usaron SHA devueltos por el conector, no un cálculo independiente de hash). Primera ejecución conjunta con la ruta editorial real, no fixtures. Un error inicial del adaptador de URL se corrigió antes de repetir. Resultado final: 16/16 comprobaciones, 1000 preguntas, 69 candidatas, 931 abstenciones, cero candidatos rechazados por metacognición, cuatro negativos adicionales abstuvieron. No se evaluó de forma independiente la corrección semántica de las 69 respuestas. Los 589 diagnósticos acumulados son recuentos históricos y no una tasa de exactitud.

Los archivos auxiliares de transferencia se crearon en una rama separada de validación, sin modificar main. La suite nativa y su cargador con SHA calculado quedaron preparados; no se ejecutaron en Node nativo por falta de checkout autenticado local. No se realizaron consultas actuales del sitio, entrenamiento, persistencia autenticada, certificación ni despliegue. No demuestra conciencia subjetiva.

Reproducir en checkout autenticado del repositorio:
- `node --test tests/nara-unified-v41.test.mjs`
- `node scripts/nara-unified-v41-run.mjs`

V42: verificar actualidad de guías y discrepancias, ejecutar la evaluación nativa del banco y medir regresiones. V43: ampliar cobertura y revisar candidatos.
