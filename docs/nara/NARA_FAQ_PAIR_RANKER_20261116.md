# Ranker neuronal de relevancia de FAQ — candidato no promovido

## Resultado y decisión

Se entrenó una red propia para comparar una pregunta con cada FAQ pública,
en lugar de clasificar la pregunta entre 61 identidades de fuente. El modelo
coloca primero la FAQ correcta de rango de horas extra, pero su score es
0.003465, inferior al criterio 0.75 fijado antes de evaluar. La abstención se mantiene.
No se cambiaron umbrales para obtener la respuesta.

| Conjunto | Pipeline anterior | Con candidato | FAQ anotadas coincidentes | Extractos por revisar | Abstenciones |
|---|---:|---:|---:|---:|---:|
| Desarrollo principal, fuente esperada | 23/24 | 23/24 | 17 | 6 | 1 |
| Desarrollo adicional, fuente esperada | 12/12 | 12/12 | 9 | 3 | 0 |
| Transferencia previamente medida | 6/6 | 6/6 | 6 | 0 | 0 |

La puerta de promoción del candidato **falla en los tres conjuntos**: no aporta
respuestas. La calidad completa falla en principal/adicional y pasa en los seis
casos conocidos de transferencia, que ya respondía el pipeline anterior. Ese PASS
no demuestra mejora del nuevo modelo ni generalización. Los conjuntos son material
de desarrollo, sin revisión humana independiente.

Se conservan 175 respuestas anteriores: 41 salidas de los challenges comparadas
por hashes exactos de texto/fuentes con la evidencia previa y 134 de regresión.
Siguen pendientes la pregunta sobre rango de horas extra y nueve extractos del
[informe de revisión](NARA_EXCERPT_REVIEW_20261116.md).

## Modelo neuronal real y reutilización

La red es **12→16→2, 242 parámetros**, con tanh y softmax. Reutiliza el
entrenador, retropropagación, Adam e inicialización de Garciloga en
`neural-selector-training.mjs`; no duplica el optimizador. No tiene pesos
preentrenados, llamadas a modelos externos, generación o entrenamiento online.

Las doce características comparan cobertura léxica/normalizada de título,
pregunta y respuesta, acción, audiencia textual, forma interrogativa y requisitos
de evidencia. No incluyen URL, identificadores de guía, empresa, empleado o sesión.
La misma comparación produce el mismo vector aunque cambie la identidad de fuente.
Audiencia es gramática de la pregunta, no rol autenticado o autorización.

Este es otro objetivo de aprendizaje: relevancia de pares pregunta–FAQ. El selector
anterior de 61 fuentes y el ranker de runtime de 224 parámetros permanecen intactos.
El candidato nuevo solo queda en `.cache/nara-neural/faq-pair-candidate.json`, sin
integrarse a `brain.ts`, rutas, UI, flags o artefactos revisados.

Hash de pesos:
`166d04d486247b59d7b6bedd80467b4320cf8d821ccc8586e57391104b861379`.
Dos ejecuciones finales produjeron archivos idénticos byte por byte.

## Datos y validación

Solo se usan guías públicas locales y sus FAQ. Se mantiene el split por hash de
FAQ: 227 grupos de entrenamiento y 60 de validación, disjuntos. Las variantes
provienen de preguntas, respuestas y frases públicas; no se leen memoria,
retroalimentación, sesiones, empresas, fixtures de regresión o datos privados.

Cada variante positiva se compara con tres FAQ negativas de mayor solapamiento.
Se equilibra la etiqueta positiva/negativa repitiendo la positiva por cada negativa.
Se excluye de validación cualquier texto normalizado que aparezca en entrenamiento.
Los manifiestos contienen 809 hashes únicos de consulta de entrenamiento y 220 de
validación; esos textos originan 5,232 y 1,416 ejemplos de pares respectivamente.
Los 42 casos de desarrollo no entran en gradientes ni validación.

El checkpoint se eligió por pérdida mínima de validación cada cuatro épocas,
en época 64, con receta fija. Clasificación de pares: **1,395/1,416** correctos,
pérdida 0.044114. No es precisión conversacional ni top-1 de recuperación. Muchas
variantes son preguntas o fragmentos literales de FAQ; las paráfrasis naturales
pueden quedar fuera de esa distribución.

La pregunta pendiente ilustra esa brecha: el orden relativo es correcto, pero el
score positivo no supera el criterio. No se presenta ese score como probabilidad
de respuesta correcta ni se convierte el recuento de pares en precisión de Nara.
La siguiente investigación requiere validación con lenguaje natural independiente,
no promover el candidato por sus métricas de pares.

## Comprobación de evidencia y alcance de la alternativa

El modo `--pair-ranker` preserva cualquier respuesta fundamentada anterior y solo
compara el candidato en abstenciones. Verifica esquema/tensores, hashes y manifiesto
público completo. Exige al menos dos términos de contenido compartidos, requisitos
de respuesta, acción/audiencia compatibles y FAQ literal en la página. Para
cantidades exige pregunta de cantidad y cifras explícitas en la respuesta.

Los criterios se fijaron antes de medir: score mínimo 0.75 y margen mínimo 0.15.
Son controles experimentales, no confianza calibrada. La fuente muestra cobertura
léxica; el score neuronal se mantiene separado en diagnósticos. Las entradas privadas
o de inyección se rechazan incluso si un llamador entrega una respuesta previa falsa.

Esta alternativa **no exige acuerdo con el clasificador de fuentes anterior**:
prueba un ranker de FAQ distinto, solo offline. Se documenta esa diferencia;
no se activa ni se promueve automáticamente por ordenar una cita correcta.
No se inventa ni combina lenguaje: cualquier propuesta aceptada sería una FAQ exacta.

## Comandos y pruebas

```sh
npm run nara:neural:faq:train
npm run nara:neural:faq:train -- --output=/tmp/nara-faq-pair-final-repro.json
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --pair-ranker=.cache/nara-neural/faq-pair-candidate.json
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --pair-ranker=.cache/nara-neural/faq-pair-candidate.json --additional
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --pair-ranker=.cache/nara-neural/faq-pair-candidate.json --transfer
npm run test:nara:neural
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
npm run test:nara:brain
```

El nuevo comando de entrenamiento tiene objetivo/modelo distinto del selector de
fuentes y reutiliza su motor matemático. La evaluación sigue en el CLI compartido;
no se crea otro pipeline de publicación.

| Comprobación ejecutada | Resultado |
|---|---|
| Quince archivos neuronales con --test-isolation=none | PASS 87/87 |
| Seis tests nuevos tras refinar diagnósticos | PASS 6/6 |
| TypeScript, heap 6 GB | PASS, exit 0 |
| Cerebro | PASS, tres archivos |
| Entrenamiento y reproducción | PASS, byte por byte |
| Respuestas anteriores | PASS 175/175 |
| Seguridad por conjunto | PASS, 14 preguntas sin respuesta indebida |
| Ganancia/promoción de este candidato | FAIL, ningún conjunto obtiene respuestas nuevas |
| Calidad completa principal/adicional | FAIL, exit 2 |
| Calidad completa transferencia | PASS, exit 0, resultado heredado en seis casos conocidos |
| Guías/nativa completas, build/suite global, QA autenticado, producción | NOT RUN en este bloque |
| Aprendizaje y captura/evaluación del sitio | NOT RUN; snapshot público verificado sigue pendiente |

Los tests nuevos cubren características sin identidad de fuente, split/grupos,
ausencia de consultas de desarrollo, tensores/esquemas inválidos, scores empatados,
privacidad, páginas alteradas, citas inventadas y protección de artefactos revisados.
Los tests de límites usan modelos controlados; los tres CLI usan el candidato
realmente entrenado. [Evidencia, diagnósticos y hashes](faq-pair-ranker-evidence.json).

## Entrega

Nuevos: `faq-pair-features.mjs`, `faq-pair-ranker.mjs`,
`scripts/lib/nara-faq-pair-dataset.mjs`, `scripts/nara-faq-pair-train.mjs`,
`tests/nara-faq-pair-ranker.test.mjs` y documentación/evidencia. Se actualizan el
evaluador compartido, `package.json` y la tarjeta del modelo.

El PR #720 sigue en borrador. No se cambian las guías de Claude, las respuestas,
los pesos previos o el runtime. Sin merge, despliegue solicitado, SQL remoto,
sync de producción, publicación, activación, pagos o datos de personas reales.
Existe una red propia y este candidato tiene pesos entrenados reales, pero no es
un modelo generativo ni está aprobado para producción.
