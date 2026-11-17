# Contextos del formulario de corrección: proyecciones sintéticas

Se añadió `npm run nara:neural:faq:actions -- --form-context`. Revalida el contrato estático y sus fuentes, y después proyecta diez estados sintéticos sobre las expresiones verificadas del formulario. No ejecuta el componente, su handler o el endpoint; no carga contexto de una cuenta ni persiste identificadores o payloads reales.

El evaluador admite únicamente propiedades propias de los valores sintéticos, literales, comparaciones estrictas, condicionales y cortocircuitos `&&`/`||`. Rechaza otros operadores, funciones, globals, acceso por índice y propiedades de prototipo. Tiene límites de tamaño y pasos. No usa `eval`, `Function` ni transpila código para ejecutarlo.

`new Date(...).toISOString()` se reconoce como una conversión **diferida**, sin llamar al constructor ni producir una fecha. Los valores sintéticos de tiempo no son entradas reales de `datetime-local`. No se prueba zona horaria, formato, navegador o validez de negocio. Se proyecta la presencia de campos, no un cuerpo listo para enviar.

## Resultados de los diez escenarios

| Contexto sintético | Resultado de las expresiones observadas |
|---|---|
| `CLOCK_IN` | Jornada oculta y `workSessionId` omitido |
| `BREAK_START` | Jornada visible y `breakKind: UNPAID_MEAL` |
| `BREAK_END` / `CLOCK_OUT` | Jornada visible; `breakKind` omitido |
| Guardia UI falsa | Formulario no proyectado; no se proyecta payload |
| Jornada vacía fuera de `CLOCK_IN` | Falta el campo HTML requerido y se omite `workSessionId` |
| Fecha/hora vacía | Falta el campo HTML requerido y la expresión devuelve cadena vacía |
| Motivo vacío | No aparece `required` HTML, pero el payload proyectado contiene un motivo vacío; su validez API no se evalúa |
| Comentario sintético presente | Se observa presencia del campo opcional, sin persistir su contenido |
| Jornada y fecha vacías en `BREAK_START` | Se detectan ambos campos HTML vacíos; no se declara validez de negocio |

Algunos estados son deliberadamente negativos o podrían no alcanzarse desde los controles normales. Una lista vacía de campos requeridos vacíos no significa que el navegador permita enviar, ni que la API acepte la solicitud. **En todos los casos** se mantienen `apiAuthorization: NOT_TESTED`, `businessValidity: NOT_EVALUATED` y `endpointCalled: false`.

Los tipos y motivos usados proceden de los arrays literales `TYPES` y `REASONS` del archivo verificado. Los escenarios se vinculan al hash del registro de reglas y nunca se usan para entrenar. Un resultado distinto de la expectativa se conserva como fallo; no cambia la etiqueta esperada para aprobarlo.

## Contexto de las FAQ

Para `CLOCK_IN`, no se identifica una omisión de jornada en esta proyección. Para los otros tipos, se señala que la primera FAQ no menciona un control condicional que aparece en el código; la segunda sí lo menciona. Con la guardia falsa, se pide revisar el contexto de visibilidad.

Son observaciones de contexto, no declaraciones de respuesta incorrecta, equivalencia o acceso autorizado. Las FAQ pueden resumir y el formulario puede tener valores iniciales. Se conservan las citas existentes y no se modifica la documentación de Claude.

## Reproducción

```sh
npm run nara:neural:faq:actions -- --form-context
```

Lee `form-context-cases-v1.json` y `form-review-rules-v1.json`, vuelve a verificar código y fuentes y guarda `.cache/nara-neural/form-context-review.json`. Los modos `--forms`, `--corpus` y `--form-context` son mutuamente excluyentes y generan reportes separados. El comando sale con exit 2 si alguna proyección no coincide.

## Verificación consolidada

- PASS: suite neuronal completa de **174 pruebas de software**, ejecutada con `--test-isolation=none` sobre los archivos de `test:nara:neural`. No son 174 preguntas independientes de Nara.
- PASS: subconjunto relacionado de 36 pruebas, incluido en esas 174; no se suma como otro conjunto independiente.
- PASS: tres archivos de pruebas del cerebro; TypeScript, exit 0; diez escenarios sintéticos, exit 0; 25 contrastes controlados, exit 0.
- PASS: modos anteriores con registros/grupos idénticos y pesos/manifiestos de los tres modelos conservados.
- Las seis pruebas nuevas cubren condiciones, observaciones sobre FAQ, operadores permitidos, llamadas/globals/prototipos rechazados, fecha simbólica, privacidad, reglas obsoletas y conservación de fallos.
- NOT RUN: evaluación de calidad de respuestas, sitio, aprendizaje desde memoria/feedback, build completo, QA autenticado, revisión independiente y producción en este bloque. La captura web anterior sigue sin snapshot verificado; la candidata aislada y nueve extractos siguen pendientes.

Evidencia: `form-context-evidence.json`. No cambia el formulario, API, constructor de entrenamiento, encoder, pesos, guías, etiquetas, flags o migraciones. No se añaden dependencias, SQL remoto, merge, despliegue, publicación o datos reales. La aprobación de equivalencias y el uso para entrenamiento continúan deshabilitados.

La clasificación/relevancia neuronal propia existe; el modelo generativo propio sigue sin implementar. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos). Las proyecciones sintéticas no se convierten en precisión de respuestas ni en porcentaje de capacidad neuronal.
