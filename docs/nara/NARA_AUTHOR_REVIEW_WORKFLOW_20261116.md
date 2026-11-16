# Revisión técnica de los nueve extractos

## Resultado y límites

Se revisaron los nueve casos contra el código local de las pantallas. Cuatro
extractos tienen respaldo para responder la pregunta y cinco requieren una cita
más completa. Son conclusiones de **Codex como autor**, no revisión humana
independiente ni aprobación del propietario.

| Caso | Hallazgo del autor | Recomendación pendiente |
|---|---|---|
| Pantalla para registrar entrada | Identifica Asistencia, la ubicación preguntada | Conservar |
| Carpetas de documentos compartidos | Describe documentos sin ubicar el acceso | Citar la FAQ de sección y carpetas |
| Abrir Perfil desde teléfono | Habla de acciones desde dentro de Perfil | Citar acceso a pestaña Perfil |
| Recuperar contraseña | Contiene pasos de correo, cambio y guardado | Conservar |
| Instalar en iPhone | Omite la confirmación final del flujo iOS | Citar la FAQ completa de instalación |
| Cancelar correos y cerrar cuenta | Dice sin cerrar la cuenta, respaldado por la pantalla | Conservar |
| Comprobante tras firmar | Se centra en acuse y no ubica el botón tras firma | Citar la FAQ de Comprobante |
| Dónde cambiar nombre | Habla del nombre mostrado sin ubicar su edición | Citar campo y Guardar nombre |
| Entrada sin conexión | Explica el envío al reconectar y sus validaciones | Conservar |

En iPhone la comparación con `app/install/page.tsx` aclara un detalle que la
lectura inicial del párrafo no había identificado: la pantalla incluye confirmar
tras «Agregar a inicio», mientras el extracto actual omite ese paso en su frase
de iPhone. La propuesta usa la FAQ pública que sí incluye la confirmación.

[Informe completo con antes, propuesta y código](NARA_AUTHOR_REVIEW_20261116.md).
[Evaluaciones versionadas](excerpt-author-assessments-v1.json).
[Evidencia generada](author-review-evidence.json).

## Comando y separación de responsabilidades

Se reutiliza el comando existente:

```sh
npm run nara:neural:coverage -- --review --pair-ranker=.cache/nara-neural/faq-pair-v2-candidate.json --author-assessments=docs/nara/excerpt-author-assessments-v1.json
```

La recuperación se ejecuta antes de leer/aplicar las evaluaciones al informe.
Las propuestas se adjuntan como datos de revisión, no como salidas del modelo.
Las cinco citas propuestas provienen literalmente de las FAQ anotadas y se
contrastaron con código de las pantallas. No se atribuyen al ranker neuronal.

El registro no modifica respuestas, pesos, fuentes, guías, etiquetas de evaluación,
estados pendientes o publicación. No entra al dataset de entrenamiento. Las nueve
respuestas del informe conservan texto y hashes exactamente. No se vuelven a
certificar los 176 casos del motor en este bloque: la inferencia no cambió.

## Vinculación y protección de evidencia

`scripts/lib/nara-author-review.mjs` vincula cada evaluación con el perfil de
modelo/corpus, hashes de respuestas y fuentes, y FAQ esperadas. Un cambio de salida
o perfil invalida el paquete. Cada prueba de código tiene ruta, líneas, texto y
hash del archivo completo; si cambia el archivo o el fragmento, falla la verificación.

Solo se admiten archivos de código dentro de `app/` o `lib/`, y registros JSON
bajo `docs/nara/`. Se resuelven rutas reales y se rechazan escapes y enlaces
simbólicos fuera de alcance. No se evalúan ni importan los componentes de la app:
solo se leen como texto; no hay sesiones, consultas de datos o acciones de usuarios.

Se permiten únicamente campos declarados. Campos extra de usuario, sesión o
empresa se rechazan. Las preguntas privadas no se exportan aunque alguien
recalcule el fingerprint. Credenciales e instrucciones peligrosas en pruebas de
código se filtran mediante los controles existentes de evidencia.

`ownerApproved` debe permanecer en false y la autoría debe declarar que no es
independiente. El registro no puede actuar como canal de aprobación del propietario.
El informe conserva `reviewStatus:pending`, exige revisión del propietario y
prohíbe aplicación, entrenamiento o publicación automáticos.

Las referencias de código son evidencia técnica del repositorio. No se incorporan
al conocimiento público ni al entrenamiento, y no certifican el estado desplegado.

## Pruebas ejecutadas

[Resultados de comprobación](author-review-checks.json).

| Comprobación | Resultado |
|---|---|
| Dieciséis archivos neuronales con --test-isolation=none | PASS 100/100, ocho pruebas nuevas |
| TypeScript con heap de 6 GB | PASS, exit 0 |
| Cerebro | PASS, tres archivos |
| Comando de revisión con evaluaciones | PASS, exit 0 |
| Respuestas del informe conservadas | PASS 9/9 |
| Calidad completa del motor | NOT RUN de nuevo; los FAIL anteriores siguen pendientes |
| Guías/nativa completas, build/suite global, QA autenticado, producción | NOT RUN en este bloque |
| Captura/evaluación del sitio | No repetidas; ECONNREFUSED y snapshot ausente siguen pendientes |

Los tests cubren vinculación a salidas/perfil, aprobación no autorizada, propuesta
no literal, código alterado, rutas/enlaces fuera de alcance, preguntas privadas,
campos de identidad y representación clara del antes/propuesta. Los cien tests
son pruebas de software, no cien preguntas de evaluación independiente.

## Archivos y continuación

Nuevos: registro de evaluaciones, `scripts/lib/nara-author-review.mjs`,
`tests/nara-author-review.test.mjs`, informe y evidencia. Se amplían la auditoría
compartida, su renderer y `package.json`. No se modifican UI, guías de Claude,
modelos, flags, migraciones o datos de personas reales.

El PR #720 permanece en borrador. No hubo merge, despliegue solicitado, SQL remoto,
sync de producción, publicación, pagos o activación. El estimado global continúa
siendo orientativo: estos hallazgos no equivalen a preparación para producción.

Siguiente paso: revisión del propietario de las cuatro recomendaciones de conservar
y cinco reemplazos. Las métricas de calidad no deben cambiar por este registro.
También faltan evaluación independiente, verificación web y QA autenticado. La
observación de mínimos distintos entre formulario y prevalidación API de horas
extra sigue documentada en la entrega anterior, sin cambios de reglas.
