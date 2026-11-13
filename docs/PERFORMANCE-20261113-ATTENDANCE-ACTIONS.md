# Tablero de asistencia: bloqueo de acciones pendientes

## Archivos y corrección

`app/asistencia/equipo/board.tsx`: referencias síncronas por instancia para `ExceptionsBoard`, `CorrectionReview`, `PeriodLock` y `PeriodForm`. Antes, `busy` solo impedía envíos después de aplicar el estado React. Dos eventos podían repetir resolución de anomalías, revisión de correcciones, cierre/exportación o creación de periodo.

Se comprueba y adquiere cada bloqueo antes de la petición o diálogo; `finally` libera referencia y feedback tanto en éxito como en error, cancelación o rechazo inesperado. Aprobar/rechazar una corrección comparten referencia. No se comparte bloqueo entre componentes independientes.

JSX, CSS, textos, selección propia/no propia, comentarios, confirmación de cierre, payloads, URLs, validaciones y servidor permanecen iguales. No se modifica lógica de nómina, cálculos, permisos, RLS, aislamiento, contratos, planes, precios o pagos. Los escenarios de cierre se ejecutan exclusivamente con mocks; no se cierra ningún periodo real. Sin migraciones, paquetes o servicios añadidos.

Se añaden `tests/helpers/attendance-board-action-fixture.mjs`, `tests/attendance-board-first-action.test.mjs`, `scripts/compare-attendance-board-gates.mjs` y este informe. El informe anterior enlaza este bloque. `main` revisado en `689c74a`, rama base `78c251a`; los 83 archivos de #677 no incluyen el tablero.

## Evidencia reproducible

Base: `git show 78c251a:app/asistencia/equipo/board.tsx > /tmp/garciloga-attendance-board-before.tsx`.

Comparación: `node scripts/compare-attendance-board-gates.mjs /tmp/garciloga-attendance-board-before.tsx`.

| Acción, dos activaciones antes del siguiente commit React | Antes | Después |
| --- | ---: | ---: |
| Resolver anomalías | 2 POST | 1 POST |
| Revisar corrección | 2 POST | 1 POST |
| Cerrar/exportar periodo | 2 POST | 1 POST |
| Crear periodo | 2 llamadas a acción | 1 llamada a acción |

Para cada componente coinciden exactamente HTML inicial, pendiente y tras error, y argumentos completos de la petición/acción. La medición utiliza componentes reales y hooks, router, diálogos, HTTP y acción de servidor simulados. No es una medición de tiempo, viajes reales a base de datos, memoria, INP, LCP o CLS; tampoco demuestra que antes se guardaran registros duplicados. El servidor conserva sus propias restricciones.

## Validación permitida

- **48 casos PASS**, `node --experimental-strip-types --test --test-isolation=none tests/attendance-board-first-action.test.mjs tests/overtime-inbox-first-action.test.mjs tests/overtime-request-first-action.test.mjs tests/time-tracking-engine.test.mjs tests/mx-attendance-compliance.test.mjs`.
- Catorce casos nuevos: tres por componente (envío repetido/payload/feedback/éxito, error con conservación de inputs y reintento, rechazo inesperado libera bloqueo), más revisión compartida/cancelación y confirmación de cierre/reanudación/detalle de pendientes. La selección de anomalías conserva exclusión propia, éxito muestra conteo, cierre ofrece CSV y creación limpia fechas como antes.
- Comparador: cuatro componentes PASS.
- Detect-secrets 1.5.0 focalizado en los cuatro archivos de código/pruebas con configuración original: cero hallazgos. No sustituye el control global pendiente.
- Semgrep estricto, seis reglas originales, app/lib: PASS, salida cero, 2.306 archivos, cero hallazgos/errores. Archivos locales de ajustes/log en `/tmp`, sin cambiar reglas.
- Build completo Next.js 16.4.3, TypeScript y 315 páginas: PASS, salida cero. `npm exec --ignore-scripts -- next build`, dos workers, heap 6 GiB y placeholders existentes; sin prebuild agregado. Código funcional fijo durante la ejecución.
- APIs, acción `createPeriod`, helper HTTP, paquetes/lockfile, workflows, reglas y allowlist sin cambios.
- `git diff --check`: PASS. Sin E2E, Playwright, claves solicitadas, cuentas nuevas o cambios de datos productivos.

## Entrega, límites y avance

Rama `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge o despliegue mientras los controles globales críticos permanezcan pendientes; E2E no es un requisito.

La referencia solo protege operaciones pendientes de una instancia. No coordina pestañas, remounts, componentes distintos sobre el mismo registro o reintentos tras respuestas perdidas. El refresco sigue siendo independiente. No se añade idempotencia persistente y no se certifica exactamente una escritura ante fallos ambiguos. Un rechazo inesperado sigue rechazando el evento, pero ya no deja el botón bloqueado. Los errores de red normales siguen pasando por el resultado existente de `postJson`.

No se verificó Android ni producción. Los controles restantes del módulo, incluido Presence Shield y ajustes, siguen fuera de este bloque. No se declara completa la auditoría general de asistencia.

Inventario previo 45/57. Tarea 58: cerrar la ventana de envíos repetidos en las cuatro acciones existentes del tablero. Tras validaciones locales: **46/58 = 79,31%**; avance del inventario local, no porcentaje desplegado o certificación. No se cuentan pruebas o E2E como tareas adicionales.

Rollback: revertir el commit; sin datos, esquema o servicios que restaurar.

Continuación: [revisión por entrada de Presence Shield](PERFORMANCE-20261113-PRESENCE-REVIEW.md).
