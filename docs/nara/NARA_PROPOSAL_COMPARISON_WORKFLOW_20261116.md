# Comparación de propuestas — 16 de noviembre de 2026

El comando de auditoría puede comparar cinco reemplazos literales propuestos por el autor con los extractos emitidos actualmente. No aplica cambios: conserva respuestas, modelos, guías, anotaciones y referencia congelada. Las nueve evaluaciones del autor siguen pendientes de revisión independiente y del propietario.

```sh
npm run nara:neural:coverage -- --review --pair-ranker=.cache/nara-neural/faq-pair-v2-candidate.json --author-assessments=docs/nara/excerpt-author-assessments-v1.json --compare-proposals
```

Requiere los candidatos locales descritos en NARA_NEURAL_MODEL.md. Escribe únicamente reportes en `.cache/nara-neural/proposal-comparison.{json,md}`. El modo existente sin esta opción permanece disponible. No hay migración, variable ni activación nueva.

La comparación vuelve a verificar las evaluaciones del autor, hashes de código, corpus y fuentes públicas, y ubicación literal de las propuestas. Rechaza propuestas solapadas con las preguntas de regresión y preguntas privadas. Ese contraste por identificadores no constituye una ejecución del motor.

Resultado: cinco textos cambiarían, cinco respuestas protegidas se alterarían y ninguna fuente principal cambiaría. Sus cinco coincidencias con FAQ son consecuencia de tomar las propuestas de esas anotaciones; no son una mejora medida del modelo ni evaluación independiente. No se actualiza la referencia para ocultar estos cambios.

Por separado se ejecutó el motor actual sobre los tres conjuntos completos y la regresión: los hashes de las 42 respuestas de desarrollo coinciden con la evidencia anterior y las 134 respuestas de regresión conservan la referencia. Principal: 24 fuentes esperadas, 18 coincidencias anotadas, seis alternativas pendientes. Adicional: 12, nueve y tres. Transferencia: seis coincidencias. Los conjuntos ya orientaron desarrollo; no son evaluación ciega.

| Comprobación | Resultado |
|---|---|
| Pruebas de software, incluyendo cinco nuevas de comparación | PASS, 105/105 |
| TypeScript | PASS, exit 0 |
| Cerebro | PASS, tres pruebas |
| Generación del reporte | PASS |
| Conservación de salidas actuales | PASS, 42 de desarrollo y 134 de regresión |
| Calidad completa principal/adicional | FAIL, seis y tres extractos pendientes |
| Calidad completa transferencia | PASS |
| Sitio, aprendizaje global, build completo y QA autenticado | NOT RUN en este bloque |
| Revisión independiente y producción | NOT RUN |

La comprobación web anterior sigue bloqueada por conexión rechazada desde el entorno y ausencia de snapshot; no se certifica actualidad del sitio. No se ejecuta SQL remoto, publicación, merge, despliegue, entrenamiento ni modificación de datos reales.

Archivos: `scripts/lib/nara-proposal-comparison.mjs`, integración opcional en `scripts/nara-coverage-audit.mjs`, `tests/nara-proposal-comparison.test.mjs`, inclusión en el comando de pruebas, este documento y los reportes `NARA_PROPOSAL_COMPARISON_20261116.md`, `proposal-comparison-evidence.json` y `proposal-comparison-checks.json`.

Siguiente paso: revisión independiente de los nueve casos, seguida de correcciones generalizables del recuperador evaluadas con preguntas reservadas. Aprobar una propuesta literal no demuestra que el modelo pueda producirla. Las redes propias existentes son pequeñas redes de clasificación y relevancia; no existe un modelo generativo propio implementado.

Estimación orientativa del alcance original: 65% completado, 35% restante, incertidumbre de ±15 puntos. No mide precisión ni avance hacia un LLM generativo.
