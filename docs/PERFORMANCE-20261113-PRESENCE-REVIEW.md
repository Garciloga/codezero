# Presence Shield: revisión pendiente por entrada

## Archivos y problema

`app/asistencia/equipo/presence-review-inbox.tsx`: antes, dos eventos previos al render podían repetir una revisión. El único ID de espera también habilitaba una fila pendiente al iniciar/terminar otra. Ahora una referencia `Set` bloquea por ID las acciones confirmar/disputar; un `Set` de estado React mantiene cada fila deshabilitada hasta terminar su POST y el refresco ya esperado por la función original.

La referencia se adquiere después de validar el motivo y se libera en `finally`. Se comprueban también `canEdit` y entrada propia al iniciar el evento, coherentes con los controles ya ocultos. La autorización efectiva permanece en el servidor. Las otras filas siguen disponibles y pueden operar concurrentemente.

No cambia JSX salvo la condición de `disabled`, ni CSS, textos, motivo, credenciales de mismo origen, política `no-store`, payload, endpoints, carga inicial o mensajes/fallbacks. Se conservan la prohibición de autorrevisión y la distinción entre revisión humana y verificación GPS/QR. No se altera recálculo, cómputo de horas, contratos, permisos, RLS, aislamiento, pagos, planes o precios. Sin migraciones, dependencias o servicios nuevos.

Se añaden `tests/helpers/presence-inbox-action-fixture.mjs`, `tests/presence-inbox-first-action.test.mjs`, `scripts/compare-presence-inbox-gate.mjs` y este informe. `main` revisado en `689c74a`, base de rama `bff9406`; los 83 archivos del PR #677 no incluyen este componente.

## Medición local reproducible

`git show bff9406:app/asistencia/equipo/presence-review-inbox.tsx > /tmp/garciloga-presence-inbox-before.tsx`

`node scripts/compare-presence-inbox-gate.mjs /tmp/garciloga-presence-inbox-before.tsx`

Dos activaciones de confirmar antes del siguiente render: **2 POST antes → 1 POST después**. Coinciden exactamente HTML inicial, pendiente de una entrada y tras error; también la petición completa, body y lecturas del escenario.

El harness ejecuta el componente y su efecto inicial con hooks y HTTP simulados. Resuelve POST/GET a voluntad para comprobar espera durante el refresco y ambas órdenes de finalización de dos filas. No es navegador ni ciclo completo de React, ni certificación de seguridad productiva. No se midieron latencia, memoria, INP, LCP o CLS; el servidor ya conserva su actualización condicional `PENDING`, por lo que no se afirma que antes se grabaran dos decisiones.

## Validaciones

- **51 casos PASS**: `node --experimental-strip-types --test --test-isolation=none tests/presence-inbox-first-action.test.mjs tests/attendance-board-first-action.test.mjs tests/overtime-inbox-first-action.test.mjs tests/presence-shield-timecard-guard.test.mjs tests/time-tracking-engine.test.mjs tests/mx-attendance-compliance.test.mjs`.
- Seis casos nuevos: bloqueo compartido y refresco retenido; concurrencia entre filas en ambos órdenes; motivo inválido/corregido; errores HTTP/red/JSON y reintento; error del refresco; ocultación de acciones propias/solo consulta.
- Comparador antes/después PASS.
- Detect-secrets 1.5.0 focalizado en los cuatro archivos de código/pruebas con configuración original: cero hallazgos. No sustituye el control global pendiente.
- Semgrep estricto, seis reglas originales, app/lib: PASS, salida cero, 2.306 archivos, cero hallazgos/errores. Ajustes y log locales en `/tmp`, sin cambios a reglas.
- Build completo Next.js 16.4.3, TypeScript y 315 páginas: PASS, salida cero. `npm exec --ignore-scripts -- next build`, dos workers, heap 6 GiB y placeholders existentes; sin prebuild agregado. Código funcional fijo durante la ejecución.
- APIs, paquetes/lockfile, workflows, reglas y allowlist sin cambios.
- `git diff --check`: PASS. Sin E2E, Playwright, claves solicitadas, cuentas nuevas, SQL o datos productivos modificados.

## Entrega, riesgos y avance

Rama `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge/despliegue mientras los controles globales críticos permanezcan pendientes; E2E está fuera de la entrega.

El bloqueo cubre por instancia el POST y refresco esperado de una entrada. No coordina pestañas, remounts ni respuestas perdidas, no añade idempotencia persistente ni certifica exactamente una escritura. Las lecturas concurrentes mantienen su comportamiento anterior: no se añade versionado de resultados ni cancelación. Un refresco fallido conserva el error y libera la fila, permitiendo reintento; el servidor sigue rechazando entradas ya revisadas. El aviso de error continúa compartido entre filas.

No se verificó Android o producción. Las optimizaciones restantes de ajustes y la auditoría general del módulo siguen abiertas.

Inventario previo 46/58. Tarea 59: cerrar la ventana de revisión repetida y preservar el estado pendiente por entrada de Presence Shield. Tras validaciones locales: **47/59 = 79,66%**; avance local, no porcentaje desplegado/certificado. No se cuentan pruebas o E2E como tareas adicionales.

Rollback: revertir el commit; sin datos/esquema/servicios que restaurar.
