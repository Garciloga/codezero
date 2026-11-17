# Cobertura de coincidencias de botones en el corpus local

Se amplió `npm run nara:neural:faq:actions` con la opción `--corpus`, para descubrir coincidencias fuera de los conflictos de entrenamiento ya identificados. El corpus de este comando son las **61 guías públicas locales con 287 FAQ**, no todas las páginas del sitio desplegado.

La herramienta verifica hashes de página, fuentes permitidas y asociación literal pregunta/respuesta. Cada extracto conserva URL, índice FAQ, hash y posición exacta en la página. Revalida el paquete, registro de propuestas y código de la regla existente antes del barrido. No ejecuta rutas de la aplicación ni APIs de datos.

## Resultado real

| Medida | Resultado |
|---|---:|
| Guías / FAQ comprobadas | 61 / 287 |
| FAQ con alguna instrucción literal `pulsa «…»` | 81 |
| Etiquetas de botón normalizadas distintas | 77 |
| Etiquetas repetidas | 6 |
| Pares entre fuentes distintas | 5 |
| Pares dentro de una misma fuente | 3 |
| Relaciones que cumplen el filtro de propuesta existente | 1 |
| Pares adicionales que necesitan regla/evidencia | 4 |

Los cinco pares entre guías se distribuyen así:

- «Enviar solicitud»: tres pares entre vacaciones, horas extra y documentos del equipo. Compartir la etiqueta no demuestra la misma acción; ninguno recibe propuesta de equivalencia.
- «Solicitar corrección»: un par entre registro y corrección de asistencia. Necesita regla acotada y evidencia de código antes de proponerse como acción compartida.
- «Descargar mis datos»: el par ya conocido de Perfil y Privacidad. Sigue siendo una propuesta pendiente, no una relación aprobada.

Las repeticiones internas corresponden a «Olvidé mi contraseña», «Guardar preferencias» y «Guardar puesto». Se conservan sus referencias y se cuentan aparte; no se convierten automáticamente en equivalencias ni nuevas preguntas de entrenamiento.

Se inició la comprobación estática del par de corrección. `app/asistencia/page.tsx:86` sitúa el formulario en «¿Olvidaste registrar?» y la línea siguiente condiciona su renderizado a `ctx.canEditTimeTracking`. En `correction-form.tsx`, el formulario usa `onSubmit={submit}`, llama `/api/v1/punches/correction-request` y muestra el texto del botón según `busy`. No se llamó a ese endpoint. La evidencia con hashes/líneas se conserva en el reporte; no es QA autenticado ni autoriza la misma acción para todos los usuarios. El verificador actual solo admite enlaces estáticos, así que no se añadió una regla incompatible ni se aprobó este par.

El buscador reconoce exclusivamente el patrón literal `pulsa «…»`. Las otras 206 FAQ no carecen necesariamente de acciones: pueden describirlas de otra forma. No se interpreta este recuento como cobertura de funcionalidades o precisión de Nara. La agrupación normaliza etiquetas para descubrir candidatos; las reglas siguen exigiendo citas y contexto.

## Reproducción

```sh
npm run nara:neural:faq:actions -- --corpus
```

Guarda `.cache/nara-neural/action-corpus.json`, separado del reporte original. Sin la opción, se mantiene la revisión del paquete de pares. Los cinco pares quedan pendientes de revisión independiente, con entrenamiento y publicación automáticos deshabilitados. No hay nuevas reglas ni etiquetas aprobadas.

## Verificación y bloqueo web

- PASS: 24 pruebas relacionadas de corpus, contrastes, revisión de acciones y revisión del autor. Las cinco nuevas cubren separación de descubrimiento/propuesta, botones genéricos, citas/posiciones, fuentes alteradas y metadatos de identidad.
- PASS: TypeScript, exit 0; barrido, exit 0; revisión original, exit 0; 25/25 contrastes controlados, exit 0; `git diff --check`.
- PASS: registros originales de propuestas sin cambios; pesos y manifiestos de los tres modelos conservados.
- FAIL: `npm run nara:site:learn`, exit 1, `SITEMAP_UNAVAILABLE`. Se reintentó el 17 de noviembre.
- FAIL: GET anónimo de `https://garciloga.com/sitemap.xml`, exit 2, `ECONNREFUSED` desde este entorno. No demuestra indisponibilidad del sitio para otras personas.
- FAIL: `npm run nara:site:evaluate`, exit 1, `ENOENT` al no existir `.cache/nara-site-snapshot.json`.
- NOT RUN: suite neuronal completa, cerebro, entrenamiento, evaluación de respuestas de la candidata, aprendizaje desde memoria/feedback, build completo, QA autenticado, revisión independiente y producción en este bloque.

No se fabricó un snapshot ni se intentó acceder con credenciales para sortear el bloqueo. La actualidad de páginas desplegadas sigue sin certificarse. La evidencia del barrido y resultados está en `action-corpus-evidence.json`.

Archivos principales: `scripts/lib/nara-action-corpus.mjs`, rama opcional del CLI existente y tests. No cambia el constructor, encoder, pesos, inferencia, guías, flags o migraciones. Sin SQL remoto, merge, despliegue, publicación o datos reales; se conserva el trabajo de Claude. La candidata neuronal aislada permanece sin promover y las nueve revisiones de extractos siguen pendientes.

Siguiente paso: formalizar evidencia de formularios y preservar condiciones de permiso antes de proponer una regla para corrección de asistencia. La clasificación/relevancia neuronal propia existe; el modelo generativo propio sigue sin implementar. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos), sin contar coincidencias de botones como mejora de respuestas.
