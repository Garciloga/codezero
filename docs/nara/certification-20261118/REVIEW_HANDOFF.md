# Nara · Certificación de 1,000 consultas · Entrega para revisión independiente

Fecha de preparación: **2026-11-18**. Referencia: [PR #722 fusionado](https://github.com/Garciloga/codezero/pull/722).

## Resultado de este bloque documental

- Se creó [HUMAN_REVIEW_LEDGER_1000.csv](./HUMAN_REVIEW_LEDGER_1000.csv), con **1,000 IDs exactos y preguntas originales**, enlazados al estado de recuperación y a la URL fuente *del snapshot del 2026-11-17*: **96 extractos candidatos, 904 abstenciones**. Los campos de revisión y veredicto están **intencionalmente vacíos**.
- Se consultaron los dos artefactos de entrada en GitHub, [triage-1000.csv](../certification-20261117/triage-1000.csv) y [coverage-delta.json](../certification-20261117/coverage-delta.json); integridad de 1,000 IDs y coincidencia de sus estados.
- No se ha emitido ningún dictamen independiente en nombre de una persona. **Certificados: 0/1,000**. No usar este ledger como evidencia de PASS.
- El propietario manifestó su [aval y autorización para continuar el proceso](https://github.com/Garciloga/codezero/pull/722#issuecomment-6994673847); el comentario **no sustituye** los dictámenes firmados, no aprueba automáticamente respuestas y no es autorización independiente de despliegue.

## Advertencia: snapshot y SHA

El `coverage-delta.json` de origen contiene `evaluatedCommit: null`; el `NARA_1000_CERTIFICATION_STATUS.json` conserva conteos antiguos (32/968) y estado anterior al merge. Este archivo representa una **cola de trabajo**, no evidencia congelada en el SHA actual. **Antes de dictaminar**, fijar el SHA de `main` o de la rama de certificación y volver a ejecutar la recuperación de las 1,000 preguntas y la verificación pública contra ese mismo SHA. Si cambia cualquier resultado, regenerar la cola y reconciliar los expedientes sin arrastrar aprobaciones de otro commit.

## Cómo usar el ledger

Por cada ID:

1. Leer la pregunta y las fuentes de código verificadas, guías públicas y evidencia de su función real (pantalla, ruta, permisos y comportamiento). Revisar que la respuesta sea pertinente; un fragmento literal no demuestra veracidad.
2. Revisor humano **A** registra su usuario de GitHub, `reviewer1Decision` (`answer_supported` / `abstention_privacy` / `abstention_unavailable` / `reject`), y `reviewer1Evidence` (URL de commit, test, guía HTTP vigente o ticket QA, y fecha). **No enviar secretos, datos de empleados o sesiones a la hoja.**
3. Revisor humano **B**, una **persona distinta** y sin copiar el dictamen A, completa las columnas equivalentes tras inspeccionar la evidencia.
4. `qaAuthenticated`: indicar el ID de evidencia de sesión y rol cuando la consulta depende de flujos privados; marcar `NOT_RUN` si no existe. **No** dar PASS por ausencia de fuga en test RLS de base de datos: las rutas de Nara y service-role deben probarse por separado.
5. Solo cuando A y B concuerden, el SHA/evidencia coincidan y se cumplan los siete controles globales, registrar `finalVerdict` (`certified_supported_answer` / `certified_justified_abstention`). Si discrepan, `disputed`, nunca PASS automático.
6. Publicar una copia revisada del ledger en una nueva PR de evidencias, con identidad y firma trazables de revisores. Evitar sobreescribir el snapshot de referencia.

## Cola de trabajo, sin aprobaciones asumidas

| Orden | Estado de partida | Cantidad | Revisión necesaria |
|---|---|---:|---|
| 1 | Extracto candidato (`grounded_excerpt`) | **96** | Contenido, fuente y función; priorizar las **29** con alertas de riesgo identificadas por el reporte, **sin asumir que conocemos la lista de IDs a partir de este CSV** |
| 2 | Bloqueada por ámbito privado | **3** | Motivo de privacidad / permisos |
| 3 | Flujo interno o comercial | **72** | Garantía de que no se revelan datos privados y guía realmente publicada |
| 4 | Posible guía relacionada | **176** | Verificar que la abstención no oculta una respuesta respaldada |
| 5 | Sin guía pública clara | **653** | Revisión del producto y decidir entre nueva guía o abstención justificada |

Los **904** casos de abstención necesitan una decisión individual; no se clasifican como aprobados en bloque.

Casos que requieren atención adicional: **#345** (radio 50 m), **#366** (fichaje sin conexión), **#922** (capacidad del plan Free): se perdieron citas. **#904, #913, #914**: abstenciones explícitas ante garantías de seguridad no verificadas; no retirar la protección sin evidencias de infraestructura.

## QA autenticada mínima (sin E2E obligatorio)

- Cuenta QA **empleado**: responde con fuentes públicas sin mostrar contratos ni datos de otro empleado u organización.
- Cuenta QA **admin de organización A**: rutas autorizadas y denegación de acceso a organización B.
- Cuenta QA **propietario de Garciloga**: controles exclusivos del propietario; no confundir privilegios globales con acceso de empleados.
- Cuenta QA **organización B**: comparación cruzada para demostrar que ninguna respuesta, registro o cita arrastra datos privados desde A.
- Sesiones caducadas y usuarios sin permisos: rechazos seguros; ningún bypass por parámetros, ID de organización o contenido de pregunta.
- Evidencia requerida: SHA, entorno, URL de ruta, actor/rol anonimizado, request/response sin PII, expectativa y resultado, fecha y responsable.

El reporte existente [NARA_1000_FINAL_REPORT.md](../certification-20261117/NARA_1000_FINAL_REPORT.md) documenta RLS **PASS** en QA (cinco tablas), pero la QA autenticada de Nara figura **NOT RUN**. No equiparar ambos controles. Tampoco convertir las 6,611 pruebas generales aprobadas o los 743/743 tests Nara en certificación de preguntas.

## Puerta de salida — NO-GO hasta evidencia

Para GO se necesitan los 1,000 dictámenes individuales con **dos revisores reales distintos**, las siete pruebas globales (Node, seguridad, aislamiento, procedencia, regresión, sitemap fresco y revisión independiente) en el mismo SHA, QA autenticada aplicable, decisión formal del gate `--strict` y aprobación final del propietario referida al resultado concreto. El aval al trabajo ya consta, pero una conformidad general no equivale a certificar 1,000 casos aún no revisados.

**No** hacer merge/despliegue adicional, alterar permisos o cambiar Stripe por el solo hecho de completar esta matriz.
