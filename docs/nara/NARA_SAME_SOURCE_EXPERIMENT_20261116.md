# Reelección neuronal dentro de la misma fuente — experimento rechazado

Se probó una variante offline que permite al ranker propio de FAQ revisar un extracto que ya tiene fuente. El sistema actual solo usa ese ranker como suplemento ante abstenciones. La hipótesis era que el modelo pudiera elegir una FAQ más específica sin cambiar de página.

La variante usa los mismos 242 parámetros y encoder v2; no entrena ni utiliza anotaciones, evaluaciones del autor o preguntas conocidas para seleccionar respuestas. Clasifica todas las FAQ elegibles antes de exigir que la mejor pertenezca a la fuente actual: filtrar primero por página escondería competidores y alteraría el margen. Conserva score mínimo 0.75, margen 0.15, controles de privacidad, evidencia literal y procedencia. Los scores no son probabilidades calibradas de calidad.

**Resultado: rechazada, sin promoción.** No cambia los nueve extractos pendientes y reemplaza 64 textos de las 134 preguntas de regresión. Aunque mantiene sus fuentes, esto viola la referencia de conservación. No se declara que esos 64 textos sean incorrectos o mejores: esas preguntas carecen de anotaciones de FAQ para decidirlo. La referencia no se modifica para aprobar el experimento.

| Conjunto conocido | FAQ anotadas coincidentes | Alternativas pendientes | Textos de regresión protegidos alterados | Calidad completa |
|---|---:|---:|---:|---|
| Principal | 18/24 | 6 | 64/134 | FAIL, exit 2 |
| Adicional | 9/12 | 3 | 64/134 | FAIL, exit 2 |
| Transferencia ya usada en desarrollo | 6/6 | 0 | 64/134 | FAIL, exit 2 |

Los cambios de regresión son los mismos 64 en los tres comandos, no 192 preguntas distintas. Cada conjunto conserva su selección de fuentes esperadas y pasa los 14 casos de seguridad; eso no certifica calidad semántica.

```sh
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --pair-ranker=.cache/nara-neural/faq-pair-v2-candidate.json --same-source-experiment
# Repetir agregando --additional o --transfer.
```

Requiere los artefactos locales ya documentados en NARA_NEURAL_MODEL.md. La opción necesita un ranker válido; escribe archivos separados `.cache/nara-neural/faq-same-source-{primary,additional,transfer}.json`. Sin esa opción, el evaluador conserva su ruta y nombres originales. No hay integración en rutas públicas, UI, flags, migraciones ni nuevas dependencias.

Comprobaciones ejecutadas:

- PASS: 111 pruebas de software, incluidas seis nuevas para literalidad, preservación de citas, competencia entre fuentes, empates, scores bajos, páginas alteradas, citas inventadas, datos privados e inyección.
- PASS: TypeScript, exit 0; tres pruebas del cerebro.
- PASS: ejecución sin la opción conserva los hashes de las 24 respuestas principales anteriores y las 134 salidas congeladas de regresión. Su calidad completa sigue en FAIL por las seis alternativas ya pendientes, no por cambios del experimento.
- PASS: `npm run nara:aprender -- --input=/tmp/nara-learning-synthetic-same-source.json`, exit 0, con una pregunta pública sintética repetida tres veces y votos vacíos. Solo genera propuestas locales; no lee Supabase ni publica. No es evidencia de aprendizaje con usuarios reales.
- NOT RUN: verificación web, revisión independiente, QA autenticado, build completo y producción. Sigue pendiente el bloqueo anterior de red/snapshot.

El archivo sintético utilizado contiene exactamente `{"questions":[{"question_text":"¿Cómo consulto las carpetas compartidas?","times_asked":3}],"votes":[]}`; puede guardarse en una ruta local y pasarse con `--input=`. Los sinónimos sugeridos son propuestas estadísticas, no cambios publicados.

La evidencia resumida, hashes de implementación/modelo y los 64 cambios están en `same-source-experiment-evidence.json`. Los conjuntos ya orientaron desarrollo; no son una evaluación ciega. No se modifican guías, modelos ni anotaciones para mejorar resultados.

El siguiente trabajo debe mejorar la selección del pasaje con evidencia adicional de cobertura o completitud, y comprobarla con preguntas reservadas. Relajar umbrales o conservar solo la coincidencia de fuente no está justificado por este resultado. Permanecen nueve revisiones independientes pendientes.

Las redes propias existentes hacen clasificación y relevancia; este experimento ejecuta inferencia real con sus pesos. No se implementa un modelo generativo propio. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos), sin atribuir avance funcional a una variante rechazada.
