# Horas extra: protección frente a doble envío

## Cambio y alcance

`app/asistencia/overtime-request.tsx` solo deshabilitaba el botón mediante estado React. Dos eventos antes de que React aplicara el estado podían enviar dos POST con UUID distintos, eludiendo la deduplicación por clave del servidor. Se añade una referencia síncrona por instancia: se comprueba antes de cambiar avisos, se adquiere después de validar minutos y se libera en `finally` al terminar el envío. El estado `pending` conserva el feedback visual existente.

No cambia JSX, CSS, texto, validación, cálculo de minutos, payload, URL, generación de UUID por envío aceptado, autorización, RLS, aprobación ni refresco del historial. No se toca el endpoint `tt_submit_overtime`, contratos, planes o pagos. No hay migraciones, paquetes o servicios nuevos. `main` sigue en `689c74a`; los 83 archivos del PR #677 no incluyen este componente. Se aprovechan el cliente API y la idempotencia del servidor existentes.

Archivos añadidos: `tests/helpers/overtime-request-fixture.mjs`, `tests/overtime-request-first-action.test.mjs` y `scripts/compare-overtime-request-gate.mjs`.

## Medición reproducible

Base: `git show 042cbb9:app/asistencia/overtime-request.tsx > /tmp/garciloga-overtime-request-before.tsx`.

Ejecutar `node scripts/compare-overtime-request-gate.mjs /tmp/garciloga-overtime-request-before.tsx`.

Dos activaciones de la misma función de evento antes del siguiente render: **2 POST antes → 1 POST después**. Coinciden exactamente HTML inicial, pendiente y tras error, así como el payload empresarial. Se excluye expresamente el UUID aleatorio de la comparación de payload; las pruebas comprueban que existe y que un reintento explícito genera otro distinto.

La medición ejecuta el componente real con hooks y `postJson` simulados. No usa navegador, no ejecuta efectos de montaje y no mide solicitudes de montaje, latencia, INP, LCP, CLS o memoria. No afirma que antes se guardaran necesariamente dos filas: el servidor puede aplicar más restricciones.

## Validación permitida

- **34 casos PASS** con `node --experimental-strip-types --test --test-isolation=none tests/overtime-request-first-action.test.mjs tests/overtime-metrics-pagination.test.mjs tests/time-tracking-engine.test.mjs tests/mx-attendance-compliance.test.mjs`.
- Cinco casos nuevos: doble envío con función anterior al render y con render posterior; payload y feedback; error API/reintento; minutos inválidos/corrección; rechazo inesperado libera el bloqueo; éxito aprobado conserva aviso y consulta de refresco. Se prueban errores de detalle y red conservando el motivo. El harness no sustituye el ciclo de vida real de React.
- Comparador antes/después PASS.
- Escáner de secretos 1.5.0 focalizado en los cuatro archivos de código/pruebas con configuración original: cero hallazgos. No sustituye el control global pendiente.
- Semgrep estricto, seis reglas originales, app/lib: PASS, salida cero, 2.306 archivos, cero hallazgos/errores. Ajustes y log locales dirigidos a `/tmp`, sin cambios a reglas.
- Build completo Next.js 16.4.3 con TypeScript y 315 páginas: PASS, salida cero. `npm exec --ignore-scripts -- next build`, dos workers, heap 6 GiB y placeholders existentes; sin prebuild agregado. El código funcional permaneció fijo durante el build.
- `git diff --check`: PASS. API de horas extra, helper HTTP, paquetes/lockfile, workflows, reglas y allowlist sin cambios.
- No se ejecutan E2E ni Playwright; no se solicitan claves ni se crean cuentas.

## Entrega, riesgos y avance

Rama `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge/despliegue mientras los controles globales críticos permanezcan pendientes; E2E está fuera del alcance y no es bloqueo de integración.

El bloqueo cubre el envío pendiente en una instancia montada. No coordina otras pestañas, remounts ni reintentos tras una respuesta perdida. Se conserva la clave nueva de un reintento explícito y no se certifica exactamente una operación en el servidor ante fallos ambiguos. El refresco posterior sigue siendo independiente; no se retiene el bloqueo durante esa lectura. Un rechazo inesperado sigue rechazando la función de evento, pero ya libera feedback y referencia. `postJson` sigue convirtiendo fallos de red normales en su resultado de error existente. No se verificó Android o producción.

Inventario anterior 43/55. Se añade tarea 56, cerrar la ventana de doble envío de horas extra antes del render. Con validaciones locales cerradas: **44/56 = 78,57%**, sin contar E2E ni pruebas como tareas adicionales. Es avance local, no porcentaje desplegado.

Rollback: revertir el commit; sin cambios de datos, esquema o servicios.

Continuación: [decisiones por solicitud en el inbox](PERFORMANCE-20261113-OVERTIME-INBOX.md).
