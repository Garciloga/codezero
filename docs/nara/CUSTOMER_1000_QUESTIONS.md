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


## Bloque de calidad 2: mejor clasificación y verificación de evidencia

**Comparación local sobre el mismo conjunto reservado (4 preguntas por cada
una de 50 categorías, 200 en total):**

| Candidato experimental | Temas correctos | Temas incorrectos | Tasa top-1 |
|---|---:|---:|---:|
| v1 unigramas/bigramas | 57 | 143 | 28.5 % |
| v2 n-gramas de caracteres + TF-IDF + Naive Bayes | **83** | 117 | **41.5 %** |

La mejora es de **26 preguntas (+13 puntos porcentuales)**, **solo** en
clasificación de temas. El mismo conjunto reservado se usó para explorar la
alternativa: no es una evaluación ciega independiente ni prueba de generalización.
Se reentrena el candidato final sobre las 1,000 preguntas en modo offline. La
clasificación sigue insuficiente para habilitarse como router de conversaciones
reales. No está conectada al cerebro de Nara ni al selector neuronal.

Archivos adicionales:

- \`scripts/lib/nara-customer-intents-v2.mjs\`: entrenamiento y evaluación
  deterministas sin librerías externas.
- \`scripts/nara-customer-intents-v2-train.mjs\`: genera únicamente
  \`.cache/nara-customer-intents-character-v2.json\` (no comiteado).
- \`scripts/lib/nara-customer-evidence.mjs\`: audita si los extractos candidatos
  son **literales y pertenecen a una fuente citada**; eso **no** demuestra
  relevancia semántica ni corrección.
- \`scripts/nara-customer-question-coverage.mjs\`: ahora genera informe JSON
  y cola de revisión \`.cache/nara-customer-question-review.csv\`. Toda fila
  comienza con \`reviewed:false\` y etiqueta humana nula. Da prioridad a
  citas sospechosas, seguridad, privacidad, facturación y legislación laboral.
- \`tests/nara-customer-quality-v2.test.mjs\`: pruebas de entrenamiento,
  citas, abstenciones y prohibición de autoaprobar respuestas.

\`\`\`sh
node --test tests/nara-customer-question-bank.test.mjs \
  tests/nara-customer-intents-training.test.mjs \
  tests/nara-customer-quality-v2.test.mjs
node scripts/nara-customer-intents-v2-train.mjs
node scripts/nara-customer-question-coverage.mjs
\`\`\`

La cola de revisión permite etiquetar cada respuesta con:
\`correct_with_public_evidence\`, \`incorrect_or_misleading\`,
\`wrong_source\`, \`unanswered_with_available_evidence\`,
\`unsupported_feature\` o \`needs_follow_up\`.

**Política de promoción:** ninguna métrica de clasificación sustituye la
evaluación de respuesta/fuente correcta. Antes de promover algo a runtime,
hacer revisión independiente de casos reales, ampliar las guías desde pantallas
verificadas, ejecutar regresiones existentes y un nuevo conjunto ciego de
preguntas, y comprobar las URLs públicas y sus fechas. Una respuesta incorrecta
o una cita errónea no se transforma en respuesta válida por aparecer en una FAQ.

**Estado de esta contribución:** revisión humana de las 1,000 respuestas
pendiente; comprobación del sitio en vivo y tests del repositorio completo
NO EJECUTADOS. No se hizo merge, despliegue, SQL remoto ni flags de producción.
