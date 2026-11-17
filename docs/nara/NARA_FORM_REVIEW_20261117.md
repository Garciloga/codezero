# Validación estática del formulario de corrección

Se añadió `npm run nara:neural:faq:actions -- --forms`. Verifica la estructura real del formulario de corrección de asistencia mediante el parser de TypeScript ya instalado. No importa ni ejecuta las pantallas, funciones o endpoints de la aplicación. No necesita credenciales o datos de cuentas.

La regla de evidencia `form-review-rules-v1.json` fija el corpus público y tres archivos de código por hash y líneas: página de Asistencia, componente `CorrectionForm` y helper HTTP. Se reutiliza el verificador existente con confinamiento de rutas/symlinks. Después se analiza el texto completo verificado, sin copiarlo entero al reporte.

## Qué comprueba

- La página importa el componente desde `./correction-form` y lo renderiza bajo `ctx.canEditTimeTracking`.
- El formulario enlaza `onSubmit` con `submit`, que invoca `preventDefault` antes del envío.
- La llamada observada es `postJson` al destino literal `/api/v1/punches/correction-request`; el helper importado envía `POST`, `JSON.stringify(body)` y credenciales `same-origin`.
- El botón está deshabilitado por `busy` y cambia de «Solicitar corrección» a «Enviando…» según ese estado.
- Los controles están vinculados a tipo, jornada, fecha/hora, motivo y comentario.
- La jornada aparece bajo `f.type !== "CLOCK_IN"` y su envío conserva la expresión condicional correspondiente. Se verifica cada expresión del payload contra la evidencia declarada; no se leen valores de personas u organizaciones.

| Control observado | Atributo HTML `required` | Condición adicional |
|---|---|---|
| Marca/tipo | No declarado | — |
| Jornada | Sí | Tipo distinto de `CLOCK_IN` |
| Fecha y hora | Sí | — |
| Motivo | No declarado | — |
| Comentario | No declarado | — |

Ausencia de `required` no demuestra que un campo sea opcional para el negocio o la API: puede tener valor inicial o validación en otra capa. El reporte usa `htmlRequired` para mantener esta distinción. Las expresiones del payload son símbolos del código, no valores privados.

La comprobación detecta cambios de permiso/importación/handler/endpoint, campos y condiciones, etiquetas dinámicas, atributos duplicados o spread y deriva del método HTTP/credenciales. Su alcance son estos patrones sintácticos fijados; no es un analizador general de comportamiento JavaScript.

## Revisión de las dos FAQ

Las FAQ de registro y corrección se validan literalmente contra sus páginas y hashes locales. La primera no menciona jornada en su respuesta; la segunda sí. Esa observación **no declara incorrecta la primera**: la jornada es condicional y la respuesta puede ser resumida. Queda como dato para revisión contextual, sin modificar la guía de Claude.

La visibilidad del formulario no certifica autorización de la API, aislamiento entre empresas o funcionamiento con una cuenta real. No se comprobó el servidor ni se enviaron solicitudes. Se mantienen `authorizationCertified: false`, `equivalenceEstablished: false`, aprobación pendiente y entrenamiento/publicación automáticos deshabilitados. No se añadió una regla de equivalencia ni se cambiaron etiquetas.

## Reproducción y compatibilidad

```sh
npm run nara:neural:faq:actions -- --forms
```

Genera `.cache/nara-neural/form-contract-review.json`, separado de los reportes normales y del corpus. No se puede combinar `--forms` con `--corpus`. Sin opciones nuevas, se mantienen los registros anteriores. Los hashes verifican el código local actual, no la versión desplegada; la verificación web sigue bloqueada según la evidencia previa.

## Pruebas ejecutadas

- PASS: 30 pruebas relacionadas, incluidas seis nuevas del formulario: permiso, importación, envío, payload, campos, jornada condicional, estado ocupado, fuentes alteradas y aprobación/identidad.
- PASS: prueba con código sintético que lanzaría una excepción si se ejecutara; el parser solo lo analiza y no lo ejecuta.
- PASS: TypeScript, exit 0; modo formularios, exit 0; modos original y corpus, exit 0; 25/25 contrastes controlados.
- PASS: registros originales y grupos del corpus idénticos; hashes de pesos y manifiestos de los tres modelos conservados.
- NOT RUN: suite neuronal completa, cerebro, entrenamiento, calidad de respuestas, sitio, aprendizaje desde memoria/feedback, build completo, QA autenticado, revisión independiente y producción en este bloque.

Evidencia: `form-review-evidence.json`. No se añaden dependencias: el parser pertenece al TypeScript instalado del proyecto. Solo se modifica tooling, tests, un registro de evidencia y documentación; las pantallas, helper HTTP y endpoint no cambian. El verificador de código ahora devuelve internamente el texto ya leído para reutilizarlo; sus consumidores anteriores conservan resultados.

Sin SQL remoto, merge, despliegue, publicación o datos reales. La candidata neuronal permanece sin promover y las nueve revisiones de extractos continúan pendientes. Siguiente paso: revisar el contexto de cada consulta y los campos condicionales antes de plantear equivalencias para formularios.

La clasificación/relevancia neuronal propia existe; el modelo generativo propio sigue sin implementar. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos). Esta inspección sintáctica no representa una mejora medida en respuestas.
