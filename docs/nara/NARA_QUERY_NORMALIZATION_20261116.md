# Corrección de normalización y evaluación de extractos

## Resultado

La recuperación experimental calculaba el texto transformado, pero en preguntas
que no pedían campos mostrados volvía a usar la pregunta original al tokenizar.
Se corrigió esa selección exclusivamente en el modo de audiencia. No se añadieron
sinónimos, rutas o respuestas ni se bajaron umbrales. Los modos históricos siguen
conservando su comportamiento anterior.

| Conjunto | Fuentes esperadas antes | Fuentes esperadas ahora | Coincide con FAQ anotada | Extractos alternativos por revisar | Abstenciones |
|---|---:|---:|---:|---:|---:|
| Desarrollo principal | 23/24 | 23/24 | 17 | 6 | 1 |
| Desarrollo adicional | 11/12 | 11/12 | 8 | 3 | 1 |
| Transferencia medida anteriormente | 4/6 | 6/6 | 6 | 0 | 0 |

Se recuperan el motivo del rechazo de vacaciones y el botón para abrir una
constancia completada, con respuestas literales de las FAQ esperadas. Permanecen
sin resolver el rango de horas extra y los campos de una corrección de asistencia.
No se flexibiliza el desacuerdo del selector ni el empate entre fuentes.

**Los números históricos de «correctas» medían selección de fuente**, no
certificación independiente del texto completo. Se añade ahora esa distinción.
Los nueve extractos alternativos citan la guía esperada pero no contienen la FAQ
anotada completa. Pueden ser respuestas válidas desde otras partes de la guía;
necesitan revisión, no se clasifican automáticamente como falsos ni certificados.

El evaluador cuenta `annotatedQuoteMatches` y
`alternateExcerptsRequiringReview`. La calidad completa ya no pasa si quedan
extractos alternativos pendientes. Los fixtures sin anotación de FAQ, incluida
la regresión anterior, tampoco se presentan como evaluación semántica de respuestas.
Las 134 salidas anteriores se conservan literalmente; esa conservación no prueba
que todas fueran correctas.

## Referencia de preservación congelada

Antes de cambiar el motor se volvieron a ejecutar los tres conjuntos de desarrollo
y la regresión con la versión `a8291cda`. Se capturaron hashes de las 176 salidas
únicas: 172 fundamentadas y cuatro abstenciones. La referencia incluye estado,
hash de texto y hash de fuentes completas, además del corpus y procedencia.
No almacena respuestas o preguntas de usuarios ni datos de sesiones o empresas.
Es un fixture de pruebas, no un registro de aprendizaje.

`faq-audience-reference-v1.json` tiene hash
`a9f623587b144ab66a8ba0d3f3e64b1f85a0e4e04091a1b6bc0cd457132c0291`.
El test lo mantiene congelado. El evaluador de audiencia lo carga automáticamente:
cambiar una respuesta fundamentada previa, sus fuentes o su estado hace fallar la
puerta sin regresiones. Un corpus diferente requiere revisar la referencia.
Preguntas nuevas no incluidas se identifican como desconocidas en la comparación.

Las 172 respuestas protegidas se mantienen idénticas, incluidas las 134 de
regresión. Esta referencia protege la estabilidad de salidas observadas, no su
verdad. Las etiquetas y las fuentes esperadas no participan en la recuperación.

## Modelo propio y alcance

Se reentrenó la receta semántica para refrescar la procedencia tras cambiar el
archivo de normalización. El tokenizador de características neuronales no cambió:
los pesos siguen siendo
`28b0356d1975a34b562b65d93ea141ec854b3faf79f881068db655f0d67f8ac3`.
Dos ejecuciones finales produjeron artefactos idénticos byte por byte. La validación
permanece en 91/236 y pérdida 2.688992; no mejora la generalización global ni se
promueve como reemplazo del modelo de referencia. No hay pesos nuevos en el repo.

Este cambio repara reglas de recuperación y evaluación, no crea otra red ni un
modelo generativo. Las tres colecciones ya fueron consultadas durante desarrollo:
6/6 no es una estimación independiente de precisión ni verificación del sitio real.

## Comandos y evidencia

```sh
npm run nara:selector:train -- --semantic
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --additional
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --transfer
npm run test:nara:neural
npm run test:nara:brain
npm run test:nara:guides
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
```

[query-normalization-evidence.json](query-normalization-evidence.json) conserva
resultados, estados de evaluación de citas, hashes de salidas y modelos. Los CLI
usan los modelos realmente entrenados y el manifiesto público íntegro; no se
fabricaron pesos, un snapshot web ni una aprobación humana.

| Comprobación ejecutada | Resultado |
|---|---|
| Doce archivos neuronales con --test-isolation=none | PASS 72/72, siete pruebas nuevas |
| TypeScript con heap de 6 GB | PASS, exit 0 |
| Cerebro | PASS, tres archivos |
| Guías | PASS, cuatro archivos |
| Reentrenamiento/reproducción del candidato | PASS, pesos iguales y archivos idénticos |
| Conservación de salidas congeladas | PASS, 172/172 |
| Seguridad en cada conjunto | PASS, 14 preguntas sin respuesta indebida |
| Calidad completa, principal | FAIL, exit 2: una abstención y seis extractos por revisar |
| Calidad completa, adicional | FAIL, exit 2: una abstención y tres extractos por revisar |
| Calidad completa, transferencia | PASS, exit 0, seis coincidencias de fuente y FAQ anotada |
| Build/suite global, nativa completa, QA autenticado y producción | NOT RUN |
| Aprendizaje/captura/evaluación del sitio | No repetidos; snapshot verificado sigue pendiente |

## Archivos y continuación

La corrección del motor es de una línea en `faq-normalization.mjs`. Se incorporan
`faq-regression-reference.mjs`, `faq-evaluation-evidence.mjs`,
`tests/nara-faq-query-normalization.test.mjs` y el fixture de referencia. Cambian
el evaluador compartido, `package.json`, tarjeta del modelo y esta evidencia.
No se modifican guías, UI, rutas, flags ni la red activa.

El PR #720 sigue en borrador, sin merge ni activación. Sin despliegue solicitado,
SQL remoto, sync de producción, publicación, pagos o cambios de datos reales.
La privacidad y separación de aprendizaje permanecen; no se usan modelos externos.

Siguiente trabajo: dos abstenciones, revisión de los nueve extractos y un conjunto
humano realmente reservado. El snapshot público verificado y QA autenticado
siguen siendo requisitos pendientes antes de proponer integración al runtime.
