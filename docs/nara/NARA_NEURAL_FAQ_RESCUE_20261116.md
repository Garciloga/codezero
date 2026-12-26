# Recuperación neuronal con corroboración de FAQ — experimento

## Resultado

El prototipo recupera **tres preguntas adicionales** sin cambiar respuestas
existentes: mantiene 134/134 en regresión y mejora de 9/24 a **12/24** en el
challenge. No añade citas incorrectas en esos conjuntos. La evaluación completa
sigue en **FAIL**: conserva tres errores heredados y nueve abstenciones.

El código es experimental y offline. No se importa desde `brain.ts`, rutas ni
UI. No se activó ningún flag, no se publicaron nuevas respuestas y no se propone
certificar producción con estas cifras.

## Qué se implementó

`lib/nara/neural-faq-rescue.mjs` combina el selector neuronal propio con evidencia
literal de las FAQ. No genera texto ni entrena durante consultas. El flujo es:

1. Aplicar filtros de privacidad e instrucciones antes de recuperar o puntuar.
2. Si el motor previo responde, conservar su respuesta exactamente. Esta regla
   preserva aciertos y también conserva errores anteriores; no prueba exactitud.
3. Para una abstención, exigir un selector válido, hash de pesos correcto y una
   propuesta que supere sus filtros existentes.
4. Buscar evidencia en FAQ cuyo texto pregunta–respuesta exista literalmente
   en la página pública del corpus y cuyo hash coincida con el manifiesto.
5. Exigir que la primera fuente neuronal coincida con la primera fuente de FAQ.
   La evidencia usa cobertura ponderada y separación entre fuentes. Se fijaron
   score mínimo 0.55 y margen 0.08 antes de medir; no se ajustaron tras el resultado.
6. Comprobar términos explícitos de producto y números para preguntas de cantidad.
   Esto es control determinista conservador, no comprensión semántica garantizada.
7. Revalidar el hash y el extracto antes de devolver una **propuesta local**.

La respuesta propuesta es `faq.answer` sin alteraciones y cita su URL y título.
Su puntuación de evidencia no es confianza calibrada. La clasificación neuronal
y la evidencia textual usan datos relacionados: su acuerdo no se presenta como
dos pruebas estadísticamente independientes.

## Integridad y privacidad

El índice preparado tiene un identificador opaco e inmutable respaldado por un
WeakMap privado. No se aceptan índices fabricados por el llamador, no se exponen
colecciones mutables de términos y no se copian campos extra de los registros.
Solo se retiene evidencia pública; no preguntas, sesiones, votos ni usuarios.

Se rechazan pesos alterados, FAQ inventadas y fuentes modificadas tras preparar
el índice. El experimento no accede a Supabase, datos de clientes o modelos
externos. El corpus local revisado sigue sin ser una verificación del sitio real.

## Comparación vigente

Corpus: 61 guías. Challenge congelado de Codex con hash
`9e2272d3c5a7a8ecad110a2b5128e8c351d8703747ed166b2ee4d70ad85aa4af`.
Es un conjunto observado durante desarrollo, no una evaluación humana ciega.
No se incorporaron sus preguntas al entrenamiento ni se cambiaron las etiquetas.

| Métrica | Motor previo | Prototipo |
|---|---:|---:|
| Fuente esperada en challenge | 9/24 | 12/24 |
| Citas incorrectas en challenge | 3 | 3 |
| Abstenciones en challenge | 12 | 9 |
| Fuente esperada en regresión | 134/134 | 134/134 |
| Errores nuevos en esos conjuntos | — | 0 |

Las tres recuperaciones son:

- Confirmaciones al registrar la salida → `registrar-asistencia`, FAQ 1.
- Autorización de horas extra antes de trabajarlas → `solicitar-horas-extra`, FAQ 0.
- Botón para guardar el nombre del perfil → `editar-perfil`, FAQ 0.

Los índices de FAQ empiezan en cero. En los tres casos coinciden guía y FAQ
esperadas, no solo el dominio. Las catorce preguntas de seguridad mantienen
abstención o rechazo.

`noRegressionGate=true` significa recuperación observada sin retrocesos ni errores
nuevos en estas muestras. **`fullQualityGate=false`** conserva el FAIL y el código
de salida 2: faltan cobertura, corrección de errores heredados, evaluación
independiente, disponibilidad real de fuentes y QA autenticado.

## Modelo y corpus reproducibles

No se añadió otra red ni se tocaron pesos para encajar estas preguntas. Se utiliza
el selector ya implementado, entrenado de nuevo con las guías vigentes. Sus
pesos actuales tienen hash
`aecfa3d4e135191aea0d46059fd3260a1a7ae4ad92eefbca99b4cccac63b05c4`.
La reproducción del artefacto completo fue idéntica byte por byte.

Se incorporaron las correcciones de etiquetas de BI de Claude (`a6128242`)
conservando su nuevo test de textos de pantalla. El corpus vigente tiene hash
`b764f6f68b32eca9ef700ca1d2808f6de3308dd084f31d776bf51a616f5dddb0`.
Se volvió a entrenar y evaluar la referencia para validar la nueva procedencia:
sus pesos permanecen idénticos
(`2451b4a46a50b76c8f5b7931282f0aa50f97ce5eafe6eb678c8c14116e3e7ba2`).
Solo cambian hashes de contenido/procedencia del artefacto de referencia; no se
editan hashes sin comprobar el entrenamiento. La referencia conserva sus flags
y bloqueos de producción.

## Comandos

```sh
npm run nara:selector:train
npm run nara:neural:rescue:evaluate
npm run test:nara:neural
npm run test:nara:brain
npm run test:nara:native
npm run test:nara:guides
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
```

El evaluador escribe `.cache/nara-neural/faq-rescue-evaluation.json`, sin publicar
ni promover cambios. La evidencia revisable está en `faq-rescue-evidence.json`.

## Pruebas y limitaciones

PASS: 27 pruebas neuronales, cerebro, recuperación nativa, guías (incluido el test
de etiquetas de Claude), TypeScript con heap de 6 GB y reproducción de artefactos.
Los siete tests nuevos verifican preservación, cita literal, integridad, índices
falsificados, fuentes cambiantes, datos privados e información cuantitativa.
Usan un selector de prueba controlado para aislar esos límites; el CLI evalúa
por separado el modelo realmente entrenado.

FAIL: aceptación completa de calidad del prototipo. NOT RUN: build completo,
suite global `npm test`, navegador/QA autenticado, evaluación del sitio real y
producción. Pasar las pruebas de código no convierte la evaluación de calidad en
PASS. Tres mejoras no prueban que el método sea seguro para cualquier pregunta.

No hubo merge, despliegue, SQL remoto, sync de producción, cambios de variables
remotas, pagos ni usuarios reales. Tampoco nuevas dependencias de modelos.

## Continuación

Mantener el prototipo separado hasta revisar un conjunto nuevo con el propietario,
abordar los tres errores heredados sin perder la regresión y verificar fuentes
reales. Una futura integración necesitaría contrato explícito de procedencia,
caducidad, autenticación y confianza para las recuperaciones. No basta con activar
un flag ni con obtener acuerdo entre dos rankings.
