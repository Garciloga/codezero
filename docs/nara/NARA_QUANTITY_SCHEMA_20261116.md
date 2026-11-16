# Cantidades y rangos — representación de consulta v2

## Resultado y alcance

La pregunta pendiente sobre horas extra ahora recupera la FAQ literal esperada:
«Entre 15 minutos y 12 horas por solicitud. Lo que tu empresa autorice depende de
su política.» Se conserva íntegra esa salvedad. No se generan ni convierten valores.

| Conjunto conocido de desarrollo | Fuentes esperadas | Coincide con FAQ anotada | Extractos por revisar | Abstenciones |
|---|---:|---:|---:|---:|
| Principal | 24/24, antes 23/24 | 18 | 6 | 0 |
| Adicional | 12/12 | 9 | 3 | 0 |
| Transferencia medida anteriormente | 6/6 | 6 | 0 | 0 |

No quedan abstenciones en estos conjuntos limitados. **Quedan nueve extractos
alternativos por revisar**: los conjuntos principal y adicional no pasan calidad
completa. Las 175 respuestas fundamentadas anteriores conservan texto y fuentes.
Los casos ya orientaron desarrollo; no es evaluación humana independiente ni
porcentaje de precisión general. No se cambiaron etiquetas o preguntas de regresión.

## Cambio de representación

El encoder trataba «rango» y ciertos verbos modales como términos del tema, aunque
ya identificaba la consulta como una pregunta de cantidad. Eso diluía la cobertura
frente a preguntas equivalentes como «¿Cuántas horas extra puedo solicitar?».

`faq-pair-features-v2` separa esas expresiones de la parte temática solo en preguntas
de cantidad. Conserva la forma interrogativa y los requisitos originales. Máximo,
mínimo, sujetos nombrados y términos desconocidos siguen presentes. No hay reglas
por URL, producto o respuesta esperada.

La inferencia exige para una pregunta de rango dos límites enteros de tiempo
explícitos y sus unidades, con formas «entre … y …» o «de … a …». Un máximo aislado,
dos cifras en frases separadas, rangos sin unidades temporales o decimales no pasan
este verificador conservador. No es un parser numérico general ni prueba de que
cualquier política sea aplicable a una persona.

El modelo se reentrenó y dos ejecuciones produjeron artefactos idénticos. Los pesos
**no cambiaron** respecto al candidato anterior:
`166d04d486247b59d7b6bedd80467b4320cf8d821ccc8586e57391104b861379`.
La validación sigue en 1,395/1,416 pares; no demuestra mejor generalización del modelo.
El avance es la representación de esta consulta y la comprobación de evidencia.

El score del caso observado pasa de 0.003465 a 0.999009 con la nueva representación.
No es probabilidad de respuesta correcta ni precisión de Nara. Los criterios
matemáticos siguen en 0.75 y margen 0.15. Las fuentes muestran cobertura léxica,
separada del score neuronal. El candidato sigue offline y sin aprobación global.

La codificación cambia de versión de forma explícita: los artefactos v1 se rechazan
con el encoder v2 en lugar de reinterpretarse silenciosamente. Los modelos activos,
los selectores de fuentes y las rutas no se modifican. El cerebro apagado conserva
su comportamiento anterior.

## Verificación estática del alcance de la guía

La FAQ coincide con la configuración del formulario:
`app/asistencia/overtime-request.tsx:42` declara `min="0.25"`, `max="12"` y
`step="0.25"` horas: mínimo configurado de 15 minutos y máximo de 12 horas.

La prevalidación de `app/api/v1/overtime/requests/route.ts:28` usa un mínimo de
1 minuto y máximo de 720. El manejador local también comprueba desde 1 minuto.
Se documentan esos límites de capas; no se ejecutaron solicitudes reales ni la
validación de base de datos y no se establece aquí cuál debe ser el contrato de API.
No se modifican reglas de asistencia, formulario, API, SQL o guía de Claude.
El rango recuperado corresponde a la guía de uso del formulario, no certifica un
mínimo universal para cualquier consumidor de API.

## Informe de revisión de este perfil

El comando existente admite seleccionar el candidato explícitamente:

```sh
npm run nara:neural:coverage -- --review --pair-ranker=.cache/nara-neural/faq-pair-v2-candidate.json
```

Genera nueve casos pendientes y ninguna abstención para este perfil. El modo
`--review` sin ranker conserva el diagnóstico del pipeline anterior, con diez casos.
El informe separa salida del motor de FAQ anotada y mantiene estados pendientes;
las anotaciones no se usan para responder ni entrenar.

[Informe legible actualizado](NARA_QUANTITY_REVIEW_20261116.md) y
[evidencia de revisión](quantity-review-evidence.json).

## Verificación del sitio: bloqueada desde este entorno

Se ejecutó `npm run nara:site:learn`, que solo lee páginas públicas y escribe una
captura local. Falló con **SITEMAP_UNAVAILABLE**, exit 1. Una comprobación anónima
limitada al mismo sitemap falló con **ECONNREFUSED**, exit 2. Esto describe la
conexión desde este entorno, no la disponibilidad del sitio para otras personas.

`npm run nara:site:evaluate` también se ejecutó y falló con **ENOENT**, exit 1,
porque no hay snapshot verificado. No se fabricó una captura con las guías locales,
no se usaron cookies/credenciales ni se alteraron protecciones o producción.
La verificación web y frescura de las fuentes desplegadas permanecen pendientes.

## Comandos y pruebas

```sh
npm run nara:neural:faq:train -- --output=.cache/nara-neural/faq-pair-v2-candidate.json
npm run nara:neural:faq:train -- --output=/tmp/nara-faq-quantity-repro.json
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --pair-ranker=.cache/nara-neural/faq-pair-v2-candidate.json
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --pair-ranker=.cache/nara-neural/faq-pair-v2-candidate.json --additional
npm run nara:neural:faq:evaluate -- --supplement=.cache/nara-neural/selector-semantic.json --audience --pair-ranker=.cache/nara-neural/faq-pair-v2-candidate.json --transfer
npm run test:nara:neural
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
npm run test:nara:brain
npm run nara:site:learn
npm run nara:site:evaluate
```

| Comprobación ejecutada | Resultado |
|---|---|
| Quince archivos neuronales con --test-isolation=none | PASS 92/92 |
| TypeScript con heap 6 GB | PASS, exit 0 |
| Cerebro | PASS, tres archivos |
| Reentrenamiento/reproducción | PASS, artefactos idénticos y pesos iguales |
| Respuestas anteriores conservadas | PASS 175/175 |
| Informe explícito v2 | PASS, nueve extractos pendientes |
| Seguridad por conjunto | PASS, 14 preguntas sin respuesta indebida |
| Calidad completa principal | FAIL, exit 2: seis extractos por revisar |
| Calidad completa adicional | FAIL, exit 2: tres extractos por revisar |
| Calidad completa transferencia | PASS, exit 0: seis coincidencias anotadas |
| Captura y evaluación del sitio | FAIL, conexión y snapshot ausente |
| Guías/nativa completas, aprendizaje, build/suite global, QA autenticado, producción | NOT RUN en este bloque |

Se añadieron cuatro pruebas sobre tema/cantidad, conservación de restricciones,
límites explícitos, fuente literal y versión del encoder, y una para el perfil de
revisión. El test previo de empate usa ahora una cantidad sin pedir rango, para
seguir comprobando la ambigüedad entre dos candidatos que pasan el filtro.
No cambian las etiquetas de evaluación. Los CLI usan el modelo entrenado real;
los tests de controles usan modelos controlados.

[Evidencia, perfiles, red y hashes de código](quantity-schema-evidence.json).

## Entrega y continuación

Se modifican características/inferencia de FAQ, evaluador y auditoría compartidos,
dos archivos de pruebas, tarjeta del modelo y documentación. No hay UI, variable,
migración, guía o dependencia nueva. No se cambia el número de parámetros ni se
implementa un modelo generativo.

El PR #720 permanece en borrador. Sin merge, despliegue solicitado, SQL remoto,
sync de producción, publicación, pagos, activación o cambios de datos reales.
Quedan los nueve extractos, revisión independiente, aclaración de alcance UI/API,
verificación del sitio y QA autenticado antes de proponer integración al runtime.
