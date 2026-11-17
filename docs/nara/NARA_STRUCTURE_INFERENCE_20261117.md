# Inferencia del candidato estructural: sin promoción

Se incorporó un adaptador offline para el candidato propio de 338 parámetros. Valida esquema, orden de características, dimensiones, hash de pesos y corpus público. Exige que todas las restricciones de uso/generación/publicación permanezcan desactivadas. Comparte con v2 la implementación de controles de entrada, fuentes literales, cantidad/rangos, score mínimo 0.75 y margen 0.15. No depende de proveedores externos ni cambia pesos.

La refactorización conserva los wrappers originales de v2 con su validación y encoder fijos; no permite pasarles una configuración alternativa. El candidato usa `faq-structure-adapter.mjs` y se rechaza en el wrapper v2. Las páginas alteradas, citas inventadas, inyección y preguntas privadas no producen respuestas nuevas. No hay integración en rutas o UI.

## Dos evaluaciones diferentes

En modo suplemento, el candidato solo actúa si los pasos previos se abstienen. Conserva exactamente las 42 respuestas de desarrollo y las 134 de regresión. Emite una sola respuesta propia: la FAQ literal sobre rango de horas extra. Las demás proceden del pipeline anterior; no se atribuyen a esta red. Persisten seis y tres extractos alternativos pendientes en principal/adicional.

El modo aislado omite esos pasos previos y usa únicamente el adaptador neuronal con los mismos controles de evidencia y privacidad. Resultado:

| Conjunto conocido | Fuente esperada | Coincidencia FAQ anotada | Abstenciones | Fuentes incorrectas emitidas |
|---|---:|---:|---:|---:|
| Principal | 1/24 | 1 | 23 | 0 |
| Adicional | 0/12 | 0 | 12 | 0 |
| Transferencia ya observada | 0/6 | 0 | 6 | 0 |
| Regresión | 78/134 | Sin anotaciones de FAQ | 56 | 0 |

Los mismos 134 casos de regresión se ejecutan en cada comando: no son 402 preguntas distintas. Su selección de fuente no certifica el contenido de los 78 extractos. El modo aislado altera las 134 salidas protegidas (incluye cambios de texto, metadatos de cita o abstención), por lo que falla conservación. No se modifica la referencia para aprobarlo. Los 14 casos de seguridad de cada conjunto pasan en ambos modos.

**Decisión: no promover.** La clasificación previa de 1,416/1,416 pares no predice esta cobertura en preguntas completas. Tampoco basta con mantener cero fuentes incorrectas cuando se abstiene en casi todo el conjunto de desarrollo. Estos conjuntos orientaron el trabajo; no son evaluación independiente. Los nueve casos pendientes no se declaran resueltos.

## Reproducción

Requiere los artefactos locales descritos en `NARA_FAQ_STRUCTURE_CANDIDATE_20261116.md`.

```sh
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --structure-ranker=.cache/nara-neural/faq-structure-candidate.json
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --structure-ranker=.cache/nara-neural/faq-structure-candidate.json --structure-only
# Repetir cada comando con --additional y --transfer.
```

Ambos modos guardan reportes separados `faq-structure-*-evaluation.json` y `faq-structure-only-*-evaluation.json` en `.cache/nara-neural`. No sobrescriben los reportes v2. `--structure-only` requiere el candidato; combinarlo con `--pair-ranker` o el experimento de reelección se rechaza. Sin las opciones nuevas se mantiene la ruta original del evaluador.

`structurePromotionGate` permanece false. Las puertas genéricas de pares comparan contra el pipeline previo a cualquier ranker FAQ; no prueban superioridad sobre v2 ni autorizan reemplazo.

## Pruebas y límites

- PASS: 126 pruebas de software, incluidas cinco nuevas del adaptador; TypeScript, exit 0; tres pruebas del cerebro.
- PASS: preservación de 176 salidas en modo suplemento y conservación de referencia en la ejecución principal v2.
- FAIL, exit 2: calidad completa del suplemento principal/adicional, por los nueve extractos ya pendientes. PASS, exit 0: suplemento transferencia.
- FAIL, exit 2: calidad completa del modo aislado en los tres conjuntos, por cobertura/conservación.
- PASS: 14 controles de seguridad por conjunto y modo. Los unit tests incluyen restricciones, tensor corrupto, score bajo/empate, fuentes cambiadas, citas inventadas, preguntas privadas e inyección.
- NOT RUN: sitio, aprendizaje estadístico, build completo, QA autenticado, revisión independiente y producción en este bloque.

Evidencia, hashes de implementación, preguntas y resultados: `structure-inference-evidence.json`. El bloqueo web anterior y las nueve revisiones del propietario permanecen. No cambian guías, anotaciones, encoder, pesos, flags o migraciones; no se ejecutan SQL remoto, merge, despliegue, publicación o cambios de datos reales.

Siguiente paso: diagnosticar por qué consultas completas quedan por debajo de los filtros/umbrales y construir datos públicos de equivalencia de preguntas, separados de pruebas reservadas. Este resultado no justifica relajar controles a ciegas.

Existen redes neuronales propias de clasificación/relevancia, ahora con inferencia real del esquema estructural. El modelo generativo propio sigue sin implementar. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos); no se atribuye incremento de capacidad a una candidata no promovida.
