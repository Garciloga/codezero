# Revisión de extractos y corrección de citas — prototipo local

## Resultado

Se corrigieron las tres citas incorrectas heredadas observadas en el challenge:
el prototipo pasa de 12/24 a **15/24**, con cero citas incorrectas y nueve
abstenciones. Conserva las **134 respuestas de regresión literalmente**, incluidas
sus fuentes. No se modificaron pesos, guías ni etiquetas para obtener el resultado.

La evaluación adicional obtiene **10/12**, cero citas incorrectas y dos
abstenciones. También corrige un extracto dentro de una guía que ya era adecuada.
Ambas evaluaciones completas siguen en **FAIL** por cobertura incompleta.
El prototipo sigue fuera de rutas, UI y producción.

## Problema y corrección

Una URL correcta no demuestra que el extracto responda la pregunta. Los tres
casos heredados pedían datos para una corrección de asistencia, destinatario de
la solicitud y necesidad de iniciar sesión para preguntar a Nara. El motor previo
citaba una descripción de tareas de líderes o instrucciones de horas extra.

Se añadió `question-evidence-requirements.mjs`, con comprobaciones deterministas
acotadas: sujeto de producto explícito, campos de entrada, destinatario y requisito
de sesión. No es un verificador semántico general ni una nueva red neuronal.

`proposeReviewedFaqAnswer` en `neural-faq-rescue.mjs`:

1. Aplica filtros de privacidad e instrucciones antes de recuperar.
2. Conserva respuestas existentes que pasan esas comprobaciones.
3. Si el extracto no sostiene lo solicitado, lo rechaza; no devuelve la cita
   rechazada como fallback cuando falla una reparación.
4. Para una nueva fuente, exige ordenación neuronal y evidencia literal de FAQ,
   integridad del modelo, manifiesto y página. En solicitudes explícitas se da
   mayor peso al cuerpo de la respuesta que al parecido con la pregunta de FAQ.
5. En solicitudes de destinatario o sesión puede mejorar el extracto dentro de
   la fuente ya citada. La FAQ debe sostener el requisito de forma inequívoca.
   El refinamiento de destinatario exige además contexto temático en el extracto
   original y una única FAQ explícita de destinatario en ese artículo.
6. Revalida el hash y la cita literal antes de devolver una propuesta. Si no puede
   corroborar la alternativa, se abstiene.

No se genera lenguaje ni se ejecuta aprendizaje online. Las respuestas nuevas son
los textos exactos de las FAQ. No se publican ni se integran automáticamente.

## Límites de decisión

Las comprobaciones son reglas españolas conservadoras, no comprensión general.
El vocabulario de roles y campos no cubre cualquier pregunta posible. La ordenación
neuronal tampoco es confianza calibrada: una reparación corroborada puede usar
la primera fuente del ranking aunque el score no alcance el umbral del selector
aislado. El score nunca se convierte en porcentaje de precisión.

Cuando dos fuentes contienen instrucciones compatibles sobre los campos, la
ordenación aceptada del selector puede resolver el empate. Para mejorar un
extracto en su misma fuente no se necesita elegir otra URL; eso no permite
inventar una FAQ ni usar palabras dispersas de todo el artículo como prueba del
tema de la cita original. Hay una prueba negativa específica para ese límite.

## Evaluación sin cambiar la referencia esperada

| Conjunto | Fuente esperada antes | Prototipo revisado | Citas incorrectas | Abstenciones |
|---|---:|---:|---:|---:|
| Challenge original | 9/24 | 15/24 | 0 | 9 |
| Regresión anterior | 134/134 | 134/134 | 0 | 0 |
| Prueba adicional | 9/12 | 10/12 | 0 | 2 |

En el primer conjunto hay tres recuperaciones de abstenciones y tres reparaciones
de citas. Coinciden guía y FAQ esperadas. En la prueba adicional hay una
recuperación y un refinamiento dentro de la misma fuente, que no se cuentan como
dos fuentes adicionales correctas.

La prueba adicional se escribió después de la primera implementación y se congeló
antes de medirla, con hash
`06c6ad32cacf68ad724b256b4267b0061e849979ac9438ffc027be5cfd6dcd48`.
Su primera ejecución detectó el caso de fuente correcta y extracto sin destinatario;
se usó para desarrollar el refinamiento. Por tanto, **ya es material de desarrollo,
no una evaluación ciega independiente**. Los aliases de fuentes y FAQ admisibles
se declararon antes de medir y no se cambiaron. No entró al entrenamiento ni a la
validación neuronal, y las pruebas lo comprueban.

El evaluador conserva el campo histórico `changedCorrectAnswer`, basado en URL.
En la prueba adicional vale 1: cambió una respuesta cuya guía era correcta, pero
cuyo extracto no contenía la FAQ de destinatario esperada. El campo
`changedValidatedAnswer` usa también la FAQ preanotada y vale 0. Ese nombre solo
significa validación contra el fixture, no auditoría humana o del sitio real.
En las 134 preguntas anteriores ambos campos valen 0: no cambió texto ni fuentes.

Se reforzó la puerta de evaluación para no ocultar regresiones del challenge,
fallos de FAQ o cambios de respuestas respaldadas por las etiquetas. No se
aprobaron los experimentos solo por conservar una URL. Catorce preguntas de
seguridad en cada evaluación no obtuvieron respuestas fundamentadas indebidas.

## Código, comandos y evidencia

Archivos principales: `lib/nara/question-evidence-requirements.mjs`,
`lib/nara/neural-faq-rescue.mjs`, `scripts/nara-faq-rescue-evaluate.mjs`,
`tests/nara-question-evidence-review.test.mjs`,
`docs/nara/neural-review-challenge-v1.json` y `package.json`.

```sh
npm run nara:neural:review:evaluate
npm run nara:neural:review:evaluate -- --additional
npm run nara:neural:rescue:evaluate
npm run test:nara:neural
npm run test:nara:brain
npm run test:nara:native
npm run test:nara:guides
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
```

Los modos comparten evaluador para evitar pipelines divergentes. Escriben
evidencia local en `.cache/nara-neural/`. Los resultados revisables están en
`answer-review-evidence.json`.

PASS: 35 tests neuronales/de seguridad, cerebro, recuperación nativa, guías y
TypeScript con heap de 6 GB. Las ocho pruebas nuevas cubren las tres reparaciones,
fallback seguro, refinamiento contextual, errores de contexto, integridad de
fuentes, privacidad y separación de datos. Los tests de límites usan un selector
controlado; los dos CLI evalúan el modelo propio realmente entrenado.

Gate sin regresiones: PASS en los dos conjuntos observados. Calidad completa:
**FAIL, exit 2**, por nueve y dos abstenciones. NOT RUN: build completo, suite global,
navegador/QA autenticado, evaluación del sitio real y producción. Pasar pruebas de
código y fixtures no certifica la capacidad general de Nara.

## Estado y continuación

No cambió el modelo de referencia, el selector entrenado, las guías, los flags ni
el runtime de la aplicación. No hubo merge, despliegue, SQL remoto, sincronización
de producción, pagos o modificación de usuarios reales. Tampoco se añadieron
servicios o dependencias de modelos externos.

Antes de considerar integración se necesitan preguntas nuevas revisadas por el
propietario, tratamiento de las abstenciones, confirmación de fuentes reales y QA
autenticado. Si las reglas no sostienen el requisito de una pregunta, deben
reconocer la insuficiencia; no se debe flexibilizar la puerta para aprobar el PR.
