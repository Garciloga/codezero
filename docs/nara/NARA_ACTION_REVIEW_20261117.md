# Revisión acotada de acciones compartidas — propuesta sin aplicar

Se añadió `npm run nara:neural:faq:actions`. Examina los negativos del informe de procedencia de pares y propone relaciones para revisión cuando dos FAQ públicas describen una misma acción respaldada por un enlace estático del código. No modifica etiquetas ni entrena modelos.

La única regla inicial es una propuesta técnica de Codex para «Descargar mis datos» en Perfil. Está en `action-review-rules-v1.json`, vinculada al hash del paquete de pares y a las dos guías concretas. Exige el botón literal, su ubicación Perfil y el destino `/api/profile/export` en `app/profile/page.tsx:180`. Se reutiliza la verificación existente de código: hash completo, líneas, texto exacto y confinamiento de rutas/symlinks. No se ejecuta ni importa la pantalla o el endpoint.

## Alcance de la propuesta

De 13 filas negativas revisadas, propone **una relación entre FAQ en tres formulaciones**. Las otras diez filas no cumplen la regla acotada. No son tres relaciones distintas ni tres respuestas nuevas.

Ambas guías contienen una instrucción literal de pulsar «Descargar mis datos» en Perfil. La fuente de Perfil añade una instrucción separada para solicitar acceso o eliminación; la regla no extiende la propuesta a esas acciones.

La consulta se reconstruye por hash a partir de la pregunta pública original, su variante normalizada o sus envolturas de cortesía conocidas. Si no coincide, no se infiere intención a partir del texto redactado. La regla rechaza condiciones, negaciones, cantidades y consultas sobre eliminar, borrar, cancelar, retirar o comprar. También bloquea ámbitos distintos, botones diferentes y reglas ambiguas. Estas comprobaciones reducen el alcance; no son un motor general de comprensión semántica.

**Todas las propuestas siguen pendientes de revisión independiente y del propietario.** Se mantienen `labelChangesApplied: 0`, `automaticTrainingAllowed: false` y `automaticPublicationAllowed: false`. Encontrar la misma acción no aprueba una equivalencia global, no certifica una respuesta y no permite reutilizar etiquetas de evaluación para entrenar.

## Reproducción y trazabilidad

```sh
npm run nara:neural:faq:actions
```

Lee `pair-provenance-evidence.json`, la regla versionada y el corpus público local. Guarda `.cache/nara-neural/action-review.json`. Cada propuesta conserva FAQ objetivo/candidata, hash de página, hash de consulta/vector, frecuencia y las dos oraciones que describen la acción.

Cambios en el paquete, fuentes o código invalidan la revisión. La regla no acepta afirmaciones de aprobación, campos adicionales de identidad o un enlace distinto del probado. Se validan las citas contra páginas locales verificadas; no se certifica disponibilidad o actualidad del sitio desplegado.

No hay reglas activas en la recuperación, memoria o entrenamiento. El archivo JSON es un registro de propuestas del autor, con aprobación e independencia en false; no es un lexicón aprendido ni un registro de acciones aprobadas. No se llamaron APIs privadas ni se descargaron datos reales.

## Verificación ejecutada

- PASS: 19 pruebas relacionadas de revisión de acciones, revisión del autor y procedencia de pares. Las seis nuevas cubren condiciones/contexto, propuesta sin mutación, fuentes/código alterados, destino incorrecto, ambigüedad, intención no reconstruible y campos de identidad/aprobación.
- PASS: TypeScript, exit 0; comando de acciones, exit 0; `git diff --check`.
- PASS: hashes de pesos y manifiestos de los tres modelos anteriores permanecen válidos e idénticos.
- NOT RUN: suite neuronal completa, cerebro, entrenamiento, evaluación de respuestas, sitio, aprendizaje desde memoria/feedback, build completo, QA autenticado, revisión independiente y producción en este bloque.

Evidencia: `action-review-evidence.json`. Los resultados anteriores siguen vigentes: candidata aislada sin promover, tres respuestas de 42 conocidas y nueve revisiones de extractos pendientes. Esta relación propuesta es una revisión adicional del dataset, no resolución de esas nueve.

Archivos principales: `scripts/lib/nara-action-review.mjs`, CLI, tests y registro JSON. En `nara-author-review.mjs` solo se exportó el verificador existente para reutilizarlo. No se modifican guías, etiquetas, pesos, constructor de datos, encoder, inferencia, flags o migraciones. Sin SQL remoto, merge, despliegue, publicación o datos reales; se conserva el trabajo de Claude.

Siguiente paso: contrastar esta regla con casos públicos reservados y evaluar su cobertura antes de proponer cualquier cambio de dataset. La evidencia del autor no sustituye revisión independiente.

La clasificación/relevancia neuronal propia existe; el modelo generativo propio sigue sin implementar. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos), sin atribuir una mejora funcional a una propuesta no aplicada.
