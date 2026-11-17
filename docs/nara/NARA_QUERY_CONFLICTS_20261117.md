# Origen de las contradicciones de entrenamiento

Se añadió `npm run nara:neural:faq:conflicts`, una auditoría del dataset de cortesía existente. Reconstruye la base, la ampliación completa y la aportación de cada una de las cuatro recetas. No entrena, elimina ejemplos, cambia etiquetas, modifica guías ni ajusta umbrales.

La reconstrucción por multiconjuntos conserva las frecuencias de cada vector, etiqueta y grupo FAQ. La suma de las aportaciones individuales coincide exactamente con la ampliación completa, tanto en entrenamiento como en validación. Si falta una fila base, se cambia su etiqueta o las recetas no reconstruyen el resultado, el comando falla en vez de producir una explicación parcial.

Resultado: seis vectores contradictorios de entrenamiento, con al menos 13 errores inevitables para un clasificador determinista que solo recibe esos vectores; cero contradicciones exactas en validación. En todos los conflictos hay ejemplos negativos de la base con la misma representación que ejemplos positivos de las variantes. «Necesito ayuda» también aporta negativos a algunos grupos; las otras recetas aportan positivos en los conflictos observados.

| Frecuencias por vector contradictorio | Negativos | Positivos | Error mínimo |
|---|---:|---:|---:|
| Grupo 1 | 2 | 9 | 2 |
| Grupo 2 | 2 | 6 | 2 |
| Grupo 3 | 2 | 6 | 2 |
| Grupo 4 | 1 | 3 | 1 |
| Grupo 5 | 5 | 9 | 5 |
| Grupo 6 | 1 | 3 | 1 |

El orden corresponde a los hashes de características del reporte, no a personas ni empresas. Se identifican nueve grupos FAQ objetivo de consultas, con fuentes públicas locales sobre complemento técnico, misiones, práctica y exportación de datos. Son instrucciones públicas genéricas; no se procesan datos reales de usuarios.

**Límite importante:** el grupo registrado identifica la FAQ objetivo de la consulta, no la FAQ candidata negativa concreta. Esta evidencia no basta para decidir si una etiqueta negativa es semánticamente incorrecta. Tampoco demuestra que las respuestas públicas sean falsas. No se borran los ejemplos conflictivos ni se cambia el balance para presentar una mejora aparente.

## Reproducción

```sh
npm run nara:neural:faq:conflicts
```

No requiere artefactos neuronales, credenciales, red o un snapshot del sitio. Reconstruye los datos desde las guías públicas locales y el encoder existente; escribe `.cache/nara-neural/query-conflicts.json`. El reporte contiene hashes de corpus, datasets e implementación, frecuencias, aportaciones por receta y referencias a las FAQ objetivo. No certifica la actualidad del sitio desplegado.

La herramienta exige vectores dispersos canónicos y etiquetas válidas; copia únicamente datos explícitos, sin campos arbitrarios de identidad. Rechaza recetas duplicadas, nombres que confundan la base y aportaciones no aditivas. Este diagnóstico está separado del entrenamiento y no alimenta automáticamente el conocimiento global.

## Verificación ejecutada

- PASS: 15 pruebas relacionadas — auditoría de características, variantes públicas y cinco pruebas nuevas de atribución, frecuencias, reconstrucción, eliminación/reetiquetado, vectores inválidos y salida sin campos de identidad.
- PASS: TypeScript, exit 0; comando de conflictos, exit 0; `git diff --check`.
- PASS: hashes de dataset base y ampliado coinciden con los artefactos estructurales que ya se entrenaron; sus manifiestos de implementación se conservan válidos.
- NOT RUN: suite neuronal completa, cerebro, reentrenamiento, evaluación de respuestas, sitio, aprendizaje desde memoria/feedback, build completo, QA autenticado, revisión independiente y producción en este bloque. Los resultados anteriores permanecen: candidata no promovida, tres respuestas de 42 en modo aislado y nueve revisiones pendientes.

Evidencia: `query-conflicts-evidence.json`. Solo se añadieron herramientas, tests, comandos y documentación; no cambia el código del modelo, encoder, constructor de datos, flags, migraciones, rutas o UI. No hay SQL remoto, merge, despliegue, publicación ni cambios de datos reales; se conserva el trabajo de Claude.

Siguiente paso: registrar la procedencia de las FAQ negativas en una revisión de dataset antes de decidir cambios de etiquetas, y evaluar representaciones que distingan los ejemplos sin memorizar identidades de fuentes. Los 13 errores mínimos son un límite de estos datos, no precisión conversacional.

La clasificación/relevancia neuronal propia ya existe; el modelo generativo propio continúa pendiente. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos). Esta auditoría no se cuenta como mejora en respuestas.
