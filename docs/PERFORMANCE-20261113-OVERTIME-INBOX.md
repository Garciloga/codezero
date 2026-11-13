# Inbox de horas extra: decisiones pendientes por solicitud

## Problema y cambio

`app/asistencia/equipo/overtime-inbox.tsx` permitía dos decisiones antes del render, cada una con un UUID distinto. Además, un único ID de espera hacía que comenzar la fila B habilitara la fila A todavía pendiente; terminar cualquiera borraba el indicador de la otra.

Se añade una referencia `Set` de solicitudes pendientes. Aprobar y rechazar comparten bloqueo por ID, adquirido antes del diálogo de motivo y liberado en `finally`. Un segundo `Set` en estado React conserva las filas deshabilitadas hasta que termine su propia petición. Las otras filas siguen disponibles; no se serializa todo el inbox. El control de solo consulta también se comprueba al entrar en la función; la autorización efectiva del servidor permanece intacta.

Se conservan texto, CSS, estructura JSX, motivo solicitado, validación, payload, UUID por decisión aceptada, URL, mensajes de error y refresco tras éxito. Solo cambia el cálculo del atributo `disabled` para reflejar cada solicitud pendiente. No se cambia orden de aprobación, recálculo, permisos, RLS, aislamiento, contratos, pagos o planes. Sin SQL, dependencias o servicios nuevos.

`main` revisado en `689c74a`; los 83 archivos de #677 no incluyen este componente. La rama parte de `571a9b7`. Se reutilizan API, idempotencia y estilos existentes.

Archivos añadidos: `tests/helpers/overtime-inbox-fixture.mjs`, `tests/overtime-inbox-first-action.test.mjs`, `scripts/compare-overtime-inbox-gate.mjs`. El informe anterior enlaza este bloque.

## Medición y reproducción

`git show 571a9b7:app/asistencia/equipo/overtime-inbox.tsx > /tmp/garciloga-overtime-inbox-before.tsx`

`node scripts/compare-overtime-inbox-gate.mjs /tmp/garciloga-overtime-inbox-before.tsx`

Dos activaciones de aprobar antes de un commit React: **2 POST antes → 1 POST después**. Coinciden exactamente HTML inicial, pendiente de una fila y tras error. El payload empresarial coincide, excluyendo expresamente el UUID aleatorio. Las pruebas verifican presencia del UUID y otro UUID en un reintento explícito.

Pruebas de dos filas con ambas órdenes de finalización: la fila aún pendiente mantiene sus dos botones deshabilitados. Aprobar/rechazar sobre la misma solicitud producen una sola petición y rechazar repetido abre un solo prompt. La validación cancelada/corta permite actuar después sin petición ni refresco.

Es un harness unitario del componente real con hooks, router, prompt y API simulados. No mide latencia de red, INP, LCP, CLS, memoria o comportamiento táctil; no afirma cuántas filas se habrían escrito en producción. No sustituye un ciclo de vida real de React.

## Validaciones

- Seis pruebas nuevas PASS: deduplicación por ID antes/después del render, dos filas concurrentes y fin fuera de orden, rechazo/motivo/prompt, cancelación/validación, error/reintento con UUID nuevo, rechazo inesperado y solo consulta.
- Suite conjunta: **40 casos PASS**, `node --experimental-strip-types --test --test-isolation=none tests/overtime-inbox-first-action.test.mjs tests/overtime-request-first-action.test.mjs tests/overtime-metrics-pagination.test.mjs tests/time-tracking-engine.test.mjs tests/mx-attendance-compliance.test.mjs`.
- Build completo Next.js 16.4.3, TypeScript y 315 páginas: PASS, salida cero. `npm exec --ignore-scripts -- next build`, dos workers, heap 6 GiB y placeholders existentes; sin prebuild agregado. Código funcional fijo durante la ejecución.
- Comparador antes/después PASS.
- Detect-secrets 1.5.0 focalizado en los cuatro archivos de código/pruebas, configuración original: cero hallazgos. No sustituye el control global pendiente.
- Semgrep estricto, seis reglas originales, app/lib: PASS, salida cero, 2.306 archivos, cero hallazgos/errores. Ajustes/log locales en `/tmp`, sin cambios de reglas. `git diff --check`: PASS. APIs, helper HTTP, paquetes/lockfile, workflows, reglas y allowlist sin cambios.
- No E2E, Playwright, claves solicitadas, cuentas nuevas o SQL productivo.

## Entrega, límites y avance

Rama `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. No hay merge/despliegue mientras los controles globales críticos sigan pendientes; no es por E2E.

El bloqueo vive por componente y solicitud durante la operación; no coordina pestañas, remounts o respuestas perdidas. Se mantiene un UUID nuevo en reintentos explícitos. El refresco posterior sigue siendo independiente y el bloqueo no cubre su transición. El servidor continúa validando identidad, organización, etapa y decisión. No se certifica exactamente una escritura ante fallos ambiguos ni se modifican esas garantías.

Un rechazo inesperado libera la fila pero sigue rechazando la función del evento; los fallos de red normales los convierte `postJson` en el resultado de error existente. El aviso de error sigue siendo compartido por el inbox, como antes. Android y producción no verificados.

Inventario previo 44/56. Tarea 57: bloquear decisiones simultáneas de la misma solicitud y mantener las filas pendientes correctamente. Con validaciones locales cerradas: **45/57 = 78,95%**. Avance del inventario local, no porcentaje productivo; no se cuentan pruebas o E2E como tareas adicionales.

Rollback: revertir el commit, sin datos/esquema/servicios que restaurar.

Continuación: [acciones del tablero de asistencia](PERFORMANCE-20261113-ATTENDANCE-ACTIONS.md).
