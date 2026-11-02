# Fábrica de Willy — incubadora de desarrollos ambiciosos

> **ÚNICO PR ACTIVO: [#423](https://github.com/Garciloga/codezero/pull/423).** Mantener en DRAFT. No fusionar a main ni publicar en producción.

## Regla de entrada

Cuando el propietario diga **«mándalo a la Fábrica»**, **«a la Fábrica de Willy»**, **«ponlo en Fábrica de Willy»** o equivalente, incorporar el módulo, invento, función o proyecto a esta rama `incubator/fabrica-de-willy-20261102` y actualizar [registry.json](./registry.json). La orden no autoriza publicación ni despliegue.

Esta es una zona de incubación para desarrollos ambiciosos de Garciloga, fuera del ciclo de lanzamiento.

## Nara QA — primer proyecto y fuente única de verdad

- El código íntegro de Nara QA se incorporó a esta rama desde el SHA `301ba5f4f10cb02d7c99b0db1fada28815e5b230` del antiguo PR #385; la comparación verificó que no faltaba ningún cambio.
- **La única línea activa para Nara QA es este PR #423.** El PR #385 se cierra **sin fusionarlo** por duplicidad. Mantener su historial como referencia, pero no hacer nuevos commits ni trabajos sobre su antigua rama.
- Los workflows, scripts de QA y botón de despacho se actualizaron para utilizar `incubator/fabrica-de-willy-20261102` como destino. No reactivar la rama anterior.
- Estado de Nara QA: **QA_BLOCKED / desarrollo**. Restan ejecución autónoma fuera de GitHub Actions, pruebas E2E reales, evidencia por SHA, limpieza de fixtures y validación de seguridad.
- **Pendiente de entorno:** los secretos/Vercel Preview, URL inmutable y guardas de hosts asociados a la antigua rama de QA **no se migran automáticamente**. Antes de cualquier E2E destructivo, verificar el nuevo deployment exacto, credenciales exclusivas para la Fábrica, RLS y teardown. No debilitar las guardas para fingir funcionamiento.
- Builds READY o contratos unitarios PASS no son certificación funcional integral.

## Reglas de seguridad y salida de la Fábrica

1. **Nunca fusionar todo el PR #423 a main ni producción.** Se mantiene borrador.
2. Cada idea se registra con ID, estado, alcance, pruebas y criterios de salida. No marcar como terminada sin evidencia.
3. Probar solo en QA con usuarios y datos desechables. Prohibidos Stripe Live, secretos de producción y operaciones sobre clientes.
4. Certificar el recorrido real: autenticación, aislamiento por tenant y rol, persistencia, interfaz, errores, evidencia, limpieza.
5. Cuando un módulo esté listo, **extraer únicamente su código revisado a un PR independiente** y solicitar aprobación para su integración. La Fábrica sigue incubando las demás iniciativas.
6. No volver a duplicar Nara QA en otro PR activo.

## Estados del registro

`BACKLOG` · `IN_DEVELOPMENT` · `QA_BLOCKED` · `E2E_VERIFIED` · `READY_FOR_EXTRACTION` · `PROMOTED`.
