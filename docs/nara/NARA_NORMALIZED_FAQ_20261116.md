# Recuperación normalizada de FAQ — experimento offline

## Resultado

El prototipo pasa de 15/24 a **18/24** en el conjunto principal: recupera tres
preguntas más sin citas ni FAQ incorrectas observadas; quedan seis abstenciones.
Conserva 10/12 en el conjunto adicional y todas las propuestas fundamentadas del
prototipo anterior. Las 134 respuestas de regresión conservan literalmente texto
y fuentes. No se cambiaron guías, etiquetas ni pesos neuronales.

| Conjunto | Resultado | Citas/FAQ incorrectas | Abstenciones |
|---|---:|---:|---:|
| Desarrollo principal | 18/24 | 0/0 | 6 |
| Desarrollo adicional | 10/12 | 0/0 | 2 |
| Transferencia congelada | 3/6 | 0/0 | 3 |
| Regresión anterior | 134/134 | 0/0 | 0 |

Son resultados observados en muestras limitadas, no precisión general. El conjunto
nuevo se escribió tras implementar las reglas y se congeló antes de medir; no se
utilizó para ajustar esta versión. Lo creó Codex, no un evaluador humano externo.
Su hash es `0ff072b23671fc890b06154a95e4a756761425af5b42cccfe38cf0a7b4a8584d`.
Las seis preguntas no aparecen en entrenamiento o validación neuronal.

## Qué cambió

`faq-normalization.mjs` relaciona formas y equivalencias explícitas de verbos,
recibo/acuse y conexión; elimina expresiones procedimentales genéricas y conserva
palabras temáticas desconocidas. Usa título, pregunta y respuesta pública para
recuperar la FAQ. Distingue preguntas de motivos, campos mostrados, cantidades y
acuse. Es código determinista experimental, no aprendizaje de hechos ni una red
nueva. Las equivalencias no se publican en el léxico global.

`proposeNormalizedFaqAnswer` primero conserva cualquier propuesta fundamentada del
revisor anterior. Solo intenta recuperar sus abstenciones. Exige aceptación del
selector neuronal, acuerdo de fuente con la FAQ y evidencia literal íntegra.
Mantiene los umbrales de cobertura 0.5, puntuación 0.55 y margen 0.08; la nueva
puntuación pondera cobertura del contenido y encabezado. También exige margen
frente a otras FAQ de la misma guía, no solo frente a otras URLs. El score no es
confianza calibrada. Si las comprobaciones fallan, se abstiene.

La primera prueba exploratoria seleccionó un aviso sobre nómina al preguntar por
los datos del comprobante. La puerta de FAQ lo marcó como error. Se añadió la
comprobación de campos mostrados y el margen dentro de la fuente antes de congelar
la versión final. Esa prueba orientó desarrollo; no se oculta ni se considera un
resultado independiente. Las etiquetas esperadas no se cambiaron para aprobar.

Se recuperan las preguntas sobre bloqueo de vacaciones, contenido de un comprobante
y envío de marcas tras reconectar. La alternativa sigue sin resolver seis preguntas
del conjunto principal y dos del adicional: no se permite una respuesta por el
mero hecho de que la red haya elegido una guía. La red propia ya existente mantiene
sus pesos. El prototipo sigue fuera del runtime, rutas y UI; no añade flags ni
altera el comportamiento cuando el cerebro está desactivado.

## Comandos y evidencia

```sh
npm run nara:neural:faq:evaluate
npm run nara:neural:faq:evaluate -- --additional
npm run nara:neural:faq:evaluate -- --transfer
npm run test:nara:neural
npm run test:nara:brain
npm run test:nara:native
npm run test:nara:guides
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
npm run nara:aprender -- --input=/ruta/a/fixture-publico.json
npm run nara:site:evaluate
```

Los tres modos comparten evaluador y no publican ni entrenan. La puerta comprueba
además que no cambien respuestas fundamentadas del revisor anterior. Evidencia:
[normalized-faq-evidence.json](normalized-faq-evidence.json); contiene hashes,
resultados, citas seleccionadas e identificación de las FAQ esperadas.

| Comprobación ejecutada | Resultado |
|---|---|
| Suite neuronal/privacidad/recuperación | PASS 45/45, incluye seis pruebas nuevas |
| Cerebro | PASS, 3 archivos |
| Recuperación nativa | PASS, 17 archivos |
| Guías | PASS, 4 archivos |
| TypeScript, heap 6 GB | PASS, exit 0 |
| Gate sin regresiones, tres conjuntos | PASS |
| Calidad completa, tres conjuntos | FAIL, exit 2 por abstenciones |
| Seguridad, cada conjunto | PASS, 14 preguntas sin respuesta indebida |
| nara:aprender | PASS offline con una pregunta pública sintética repetida tres veces y sin votos; generó propuesta, no la aplicó |
| nara:site:evaluate | FAIL, exit 1: falta .cache/nara-site-snapshot.json |
| Build/suite global, QA autenticado, producción | NOT RUN |

Las pruebas de límites usan un selector controlado. Los tres CLI usan el candidato
real entrenado de Garciloga. No se leyó aprendizaje ni datos de personas reales.
No se aplicó la propuesta sintética del comando de aprendizaje. No se fabricó un
snapshot ni se certificaron páginas desplegadas a partir de estas guías locales.

## Entrega y continuación

Archivos: `lib/nara/faq-normalization.mjs`, `lib/nara/neural-faq-rescue.mjs`,
`scripts/nara-faq-rescue-evaluate.mjs`, `tests/nara-normalized-faq.test.mjs`,
`docs/nara/neural-faq-transfer-v1.json`, `package.json` y esta documentación/evidencia.
No hubo cambios en las áreas de guías de Claude ni AGENTS.md.

El PR #717 fue fusionado externamente; Codex no ejecutó esa fusión. La continuación
se prepara en una rama y PR separados, sin merge ni activación. Antes de integrar
el prototipo al runtime se requiere revisión independiente, resolver o aceptar
explícitamente la cobertura pendiente, captura pública verificada y QA autenticado.
La migración previa permanece sin aplicar remotamente; no hay migración nueva.

No hubo despliegue solicitado, SQL remoto, sync de producción, pagos, activación,
modificación de clientes ni comunicación con modelos externos. Existe una red
auxiliar propia; este cambio mejora recuperación mediante reglas, no implementa
un modelo generativo ni acredita preparación para producción.
