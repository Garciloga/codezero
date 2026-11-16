# Discriminación de FAQ por tipo de respuesta — prototipo offline

## Resultado observado

El prototipo conserva las propuestas normalizadas anteriores y recupera cuatro
preguntas adicionales mediante comprobaciones de la forma de la respuesta.

| Conjunto | Normalización anterior | Con comprobación de tipo | Citas/FAQ incorrectas | Abstenciones |
|---|---:|---:|---:|---:|
| Desarrollo principal | 18/24 | 21/24 | 0/0 | 3 |
| Desarrollo adicional | 10/12 | 11/12 | 0/0 | 1 |
| Transferencia congelada anteriormente | 3/6 | 3/6 | 0/0 | 3 |
| Regresión anterior | 134/134 | 134/134 | 0/0 | 0 |

Las propuestas fundamentadas anteriores y las 134 respuestas de regresión
conservan literalmente texto y fuentes. Los casos principales y adicionales se
usaron para desarrollar este incremento. La transferencia ya se había medido en
el bloque anterior y vuelve a ejecutarse sin cambiar sus preguntas o etiquetas:
no constituye un nuevo conjunto ciego para este incremento. No hay revisión
humana independiente ni estimación de precisión general.

## Problema y cambio

La coincidencia de tema dentro de una guía puede empatar un procedimiento con
una explicación de estado, un resumen de información o una FAQ de motivos.
No basta con que ambas FAQ pertenezcan a la URL adecuada.

`lib/nara/faq-intent.mjs` añade reglas deterministas acotadas:

- Un procedimiento debe tener un encabezado de cómo/dónde y una instrucción
  explícita, como abrir, elegir o pulsar. Pedir y aprobar se distinguen por la
  acción expresada en el encabezado.
- Una acción de acuse exige instrucciones para pulsar/tocar/seleccionar
  «Confirmar recibo», no la mera mención de un comprobante.
- Un botón solicitado requiere un botón/opción o una acción explícita.
- Los campos solicitados requieren al menos dos campos distintos y una acción
  de captura. Una fecha límite por sí sola no satisface la petición.

Estas reglas no son comprensión semántica general ni una red neuronal nueva.
Pueden rechazar procedimientos válidos que usen otras expresiones. Las reglas de
campos son conservadoras: exigir dos no sirve para cualquier formulario real.
Se conservan umbrales de cobertura, puntuación, margen y aceptación del selector;
no se añadió una lista de respuestas o rutas por pregunta.

`proposeIntentFaqAnswer` solo intenta recuperar abstenciones del prototipo
normalizado. Reutiliza su recuperación y controles de privacidad, artefacto,
índice opaco, fuente pública y cita literal. La fuente debe seguir coincidiendo
con el selector aceptado. Los scores no se presentan como confianza calibrada.
No se reentrenaron redes ni se publicaron reglas en el léxico global.

Se recuperan: pasos para solicitar vacaciones, confirmar horas del periodo,
abrir el comprobante de una firma y pulsar el acuse de recepción. Sigue sin
resolver el rango de horas extra, subir un archivo personal y firmar un documento,
además de la pregunta adicional sobre campos y tres preguntas de transferencia.
Algunas requieren mejorar el selector o desambiguar la acción, no bajar filtros.

## Evaluación y comandos

```sh
npm run nara:neural:faq:evaluate -- --intent
npm run nara:neural:faq:evaluate -- --intent --additional
npm run nara:neural:faq:evaluate -- --intent --transfer
npm run test:nara:neural
npm run test:nara:brain
npm run test:nara:native
npm run test:nara:guides
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
```

Los modos comparten evaluador; las salidas quedan en `.cache/nara-neural/` con
prefijo `faq-intent-`. La evidencia revisable está en
[intent-faq-evidence.json](intent-faq-evidence.json), con hashes y casos concretos.
El evaluador compara ahora el modo de intención con el prototipo normalizado
anterior, además del motor base. Los tests de controles usan un selector de
prueba; los tres CLI usan el candidato propio realmente entrenado.

| Comprobación | Resultado |
|---|---|
| npm run test:nara:neural | PASS, 9 archivos |
| Mismos nueve archivos con --test-isolation=none | PASS 51/51 |
| Cerebro | PASS, 3 archivos |
| Recuperación nativa | PASS, 17 archivos |
| Guías | PASS, 4 archivos |
| TypeScript con heap de 6 GB | PASS, exit 0 |
| Sin regresiones en los tres conjuntos | PASS |
| Seguridad en cada conjunto | PASS, 14 preguntas sin respuesta indebida |
| Calidad completa en los tres conjuntos | FAIL, exit 2, abstenciones pendientes |
| Build completo, suite global, navegador/QA autenticado, producción | NOT RUN |
| nara:aprender y nara:site:evaluate | No repetidos; ver evidencia del incremento anterior |

El comando de aprendizaje anterior pasó solo offline con datos sintéticos y no
aplicó propuestas. La evaluación anterior del sitio falló por falta de snapshot
verificado; este incremento no corrige ni certifica el sitio desplegado.
Se mantienen las seis preguntas originales de transferencia y todos los fixtures.

## Entrega y límites

Archivos principales: `faq-intent.mjs`, `faq-normalization.mjs`,
`neural-faq-rescue.mjs`, `scripts/nara-faq-rescue-evaluate.mjs`,
`tests/nara-faq-intent.test.mjs` y `package.json`, más documentación/evidencia.

No cambia el runtime, la UI, los flags, las guías de Claude ni el modelo neuronal.
No hay migración nueva ni se ejecuta SQL remoto, publicación, sincronización,
activación, pagos o modificaciones de personas reales. El cerebro desactivado
mantiene su comportamiento previo. La red propia auxiliar ya existe; este cambio
son comprobaciones de recuperación, no un modelo generativo.

El PR #720 sigue en borrador. La actualización de main #718 se inspeccionó:
modifica páginas públicas y otros contenidos; no cambia el corpus de guías que
usa este experimento. No se sobrescribe ese trabajo. El PR #717 permanece
fusionado externamente; Codex no ejecutó esa fusión ni fusiona el PR #720.
Antes de integrar estas propuestas se necesitan revisión independiente, cobertura
pendiente y QA con fuentes públicas reales verificadas. No activar automáticamente.
