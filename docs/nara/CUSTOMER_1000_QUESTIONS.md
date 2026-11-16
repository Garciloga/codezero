# 1,000 preguntas de clientes: integración segura con Nara

**Estado (16 noviembre 2026):** 1,000 preguntas exactas en 50 categorías,
incorporadas a GitHub como datos de evaluación y entrenamiento de *temas*,
no como afirmaciones sobre el producto ni respuestas publicables.

## Archivos

- `docs/nara/customer-questions-1000.json`: banco íntegro, IDs 1–1000;
  metadatos de categoría y audiencia. Sin respuestas inventadas.
- `tests/nara-customer-question-bank.test.mjs`: comprueba estructura,
  unicidad y que no contiene etiquetas de respuesta sin verificar.
- `scripts/nara-customer-question-coverage.mjs`: prueba **local** de
  recuperación contra las guías de uso actualmente versionadas. Produce
  `.cache/nara-customer-question-coverage.json`; **encontrar un extracto no
  demuestra que conteste correctamente** la pregunta.
- `scripts/nara-customer-intents-train.mjs`: clasificador
  multinomial Naive Bayes para 50 categorías (unigramas/bigramas).
  Genera `.cache/nara-customer-intents-candidate.json`, sin conexiones.
- `docs/nara/experiments/customer-intents-candidate-v1.json`:
  artefacto experimental entrenado a partir de las 1,000 preguntas,
  NO cargado por el runtime.
- `tests/nara-customer-intents-training.test.mjs`: prueba de reproducibilidad
  de la estadística base, división y restricciones.

## Resultado observado de entrenamiento de temas

Split estratificado y determinista: 800 preguntas de entrenamiento
(16 por categoría), 200 de validación (4 por categoría).
**57/200 = 28.5 %** de acierto en clasificación de 50 temas.
Después se entrenó el candidato final con las **1,000 preguntas**.
No se afirma que esas 1,000 preguntas estén respondidas, ni precisión de
conocimiento, ni disponibilidad en producción. El clasificador todavía no
alcanza calidad suficiente para enrutar preguntas reales y no está habilitado.

## Cómo medir el progreso real

```sh
node --test tests/nara-customer-question-bank.test.mjs tests/nara-customer-intents-training.test.mjs
node scripts/nara-customer-intents-train.mjs
node scripts/nara-customer-question-coverage.mjs
```

La evaluación debe realizarse sobre una versión fijada del conjunto público
y luego contrastarse con el sitio realmente publicado. Para cada pregunta,
marcar manualmente si la respuesta es correcta y si la fuente pública
vigente realmente respalda cada paso. Etiquetar `guide` solo cuando se haya
verificado la ruta real. Convertir preguntas verificadas (no solo recuperadas)
a `docs/nara/usage-guide-questions.json` y completar las guías
`lib/usage-guides/*` a partir del código de pantallas, cumpliendo `AGENTS.md`.

**No hacer:** introducir las preguntas como párrafos de páginas públicas,
aprender como respuesta que una función existe por estar preguntada,
entrenar el ranker con pares pregunta–respuesta ficticios, usar datos
de clientes/tenants, promocionar pesos al runtime sin evaluación,
publicar en producción o cambiar flags/SQL sin autorización.
