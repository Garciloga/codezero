# Diagnóstico de abstenciones del candidato estructural

Se agregó `npm run nara:neural:faq:diagnose`. Ejecuta inferencia aislada sobre las 42 preguntas públicas conocidas de desarrollo y explica el resultado mediante los mismos controles del ranker. No cambia puntuaciones, umbrales, fuentes, pesos, etiquetas o respuestas. Las anotaciones se consultan después del ranking para explicar la ubicación/exclusión de la FAQ esperada; no seleccionan respuestas ni entrenan el modelo.

| Resultado actual | Preguntas |
|---|---:|
| Respuesta emitida | 1 |
| Puntuación por debajo de 0.75 | 39 |
| Ninguna FAQ admisible | 2 |
| Ambigüedad por margen inferior a 0.15 | 0 |

Las dos preguntas sin FAQ admisible son:

- «¿Por qué podría bloquearse el envío de vacaciones?»: su FAQ anotada queda fuera por coincidencia léxica insuficiente.
- «¿Cómo agrego Garciloga al inicio de mi iPhone con Safari?»: su FAQ anotada queda fuera por incompatibilidad de acción/audiencia.

La FAQ anotada es admisible en 39 de las 42 preguntas y aparece primera en el ranking en 30. Eso no equivale a 30 respuestas válidas: la puntuación absoluta sigue impidiendo la emisión en la mayoría. Los scores no son probabilidades calibradas. Hay preguntas con varios extractos anotados; los recuentos de exclusiones por extracto no se deben confundir con categorías por pregunta.

El resultado sugiere estudiar la separación entre capacidad de ordenar y criterio de admisión, además de los dos filtros concretos. **No justifica bajar el score mínimo ni eliminar controles.** Primero se necesitan datos públicos de equivalencia de preguntas y validación reservada; las 42 preguntas ya orientan desarrollo y no deben incorporarse a los gradientes.

## Implementación y reproducción

```sh
npm run nara:neural:faq:diagnose
```

Requiere el artefacto local estructural descrito en `NARA_FAQ_STRUCTURE_CANDIDATE_20261116.md` y valida sus hashes de implementación antes de ejecutar. Escribe únicamente `.cache/nara-neural/structure-diagnostics.json`. No necesita credenciales, servicios externos o un snapshot del sitio desplegado.

El ranker compartido admite trazas opcionales de exclusión por acción/audiencia, requisitos de evidencia, cantidad/rango y coincidencia literal. Se aplica el mismo orden de controles. Solo las FAQ verificadas llegan a estas trazas; los registros que no cumplen la prueba literal se cuentan como no verificados. Los wrappers originales no devuelven trazas; su ranking y las respuestas quedan iguales.

`scripts/lib/nara-structure-diagnostics.mjs` rechaza preguntas privadas, modelos inválidos, fuentes alteradas, preguntas presentes en entrenamiento/validación y anotaciones ausentes. El reporte copia únicamente campos explícitos; no conserva campos arbitrarios de usuario, empresa o sesión. Son fixtures públicos, no registros de aprendizaje de usuarios reales.

Se añaden hashes de entradas, modelos e implementación, puntuaciones de los primeros candidatos, histogramas de exclusión y ubicación/exclusión de las FAQ anotadas. No se afirma que el sitio público esté actualizado o haya sido verificado en esta ejecución.

## Pruebas ejecutadas

- PASS: 131 pruebas de software con `--test-isolation=none`, incluidas cinco nuevas de trazas, categorías, independencia de anotaciones, privacidad, procedencia y rechazo de anotaciones ausentes.
- PASS: TypeScript, exit 0; tres pruebas del cerebro; comando de diagnóstico, exit 0.
- PASS: igualdad de hashes de las 42 respuestas aisladas respecto de la evidencia anterior y conservación de 176 salidas del modo suplemento. Los 14 casos de seguridad pasan en cada evaluación del suplemento.
- FAIL, exit 2: calidad completa actual principal/adicional, por seis y tres extractos pendientes. PASS, exit 0: suplemento transferencia. El modo principal v2 sigue con seis casos pendientes y cero cambios protegidos.
- NOT RUN: reentrenamiento, evaluación aislada completa de regresión, sitio, aprendizaje, build completo, QA autenticado, revisión independiente y producción en este bloque. El rechazo anterior del modo aislado permanece.

Evidencia: `structure-diagnostics-evidence.json`. No se modifica conocimiento ni el trabajo de Claude. No hay cambios de UI, flags, migraciones o runtime, SQL remoto, merge, despliegue, publicación ni datos reales.

La inferencia neuronal propia de clasificación/relevancia existe; el modelo generativo propio no está implementado. Permanecen nueve revisiones independientes pendientes. Estimación orientativa del alcance original: 65% completado, 35% restante (±15 puntos), sin atribuir mejora funcional a un diagnóstico.
