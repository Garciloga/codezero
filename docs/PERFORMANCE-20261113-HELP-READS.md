# Centro de ayuda: lecturas independientes

## Alcance y problema

`app/help/page.tsx` esperaba el traductor, contexto de idioma, FAQ y estados propios secuencialmente. Se agrupan con `Promise.all` después de resolver `getServerUser()`. Se conservan las columnas, filtros, orden y límites originales. La consulta de tickets sigue requiriendo usuario y Nara habilitada; usa exclusivamente `user_id` del usuario autenticado y `id,status`, límite tres. No se añaden cachés ni clientes privilegiados. La caché por solicitud existente del contexto de idioma no cambia.

No cambia JSX, CSS, animaciones, enlaces, formularios, permisos, RLS, planes, pagos ni flags. La biblioteca editorial de Nara y la normalización de estados se aplican después de las lecturas igual que antes. Sin migraciones ni dependencias nuevas. `main` seguía en `689c74a` y PR #677 en `3b95b33`, borrador; sus 83 archivos no incluyen esta página.

Se extrae el fixture existente de `tests/help-page-performance.test.mjs` a `tests/helpers/help-page-fixture.mjs`, añadiendo barreras de resolución para medir esperas, errores controlados y retención de autenticación. Se incorpora `scripts/compare-help-page-load.mjs` para comparar el archivo anterior y el actual.

## Evidencia reproducible

Antes de editar: `git show f41060e:app/help/page.tsx > /tmp/garciloga-help-before.tsx`.

Comparación: `node scripts/compare-help-page-load.mjs /tmp/garciloga-help-before.tsx`.

Ocho escenarios: Nara apagada, encendida, anónimo, búsqueda traducida, búsqueda original, error de tickets y errores de FAQ con Nara encendida/apagada. En todos coinciden exactamente HTML, conjunto completo de consultas, props de Nara, número de autenticaciones y traducciones realizadas.

| Modelo local después de autenticación | Antes | Después | Consultas de página antes/después |
| --- | ---: | ---: | ---: |
| Nara apagada | 3 rondas | 1 ronda | 1 / 1 |
| Nara encendida con usuario | 4 rondas | 1 ronda | 2 / 2 |
| Nara encendida anónima | 3 rondas | 1 ronda | 1 / 1 |

Estas rondas modelan cada helper/consulta con una barrera `setImmediate`. El traductor y contexto de idioma se simulan como operaciones independientes; en producción comparten el contexto memoizado por solicitud y el traductor carga diccionarios. No se trata de un recuento de viajes reales a base de datos ni de latencia, INP, LCP o CLS. No se afirma menor cantidad de consultas, bytes o JavaScript. La mejora es retirar dependencias seriales innecesarias.

## Validaciones

- Veinte casos PASS: `node --experimental-strip-types --test --test-isolation=none tests/help-page-performance.test.mjs tests/nara-support-rls.test.mjs tests/nara-ticket-status.test.mjs tests/nara-knowledge-gate.test.mjs`. Seis casos ejercitan la página real con dependencias simuladas, incluyendo ningún trabajo antes de resolver autenticación, omisión de tickets cuando no corresponden, errores y búsqueda traducida. La prueba RLS existente usa PGlite local y actores sintéticos; no certifica la base productiva.
- Comparación: ocho escenarios PASS.
- Escáner de secretos 1.5.0 con configuración original sobre los cuatro archivos de código/pruebas: cero hallazgos. Esto no sustituye el control global pendiente.
- Semgrep estricto con las seis reglas originales sobre app/lib: PASS, salida cero, 2.306 archivos, cero hallazgos y cero errores. Se usaron las herramientas locales existentes; sus archivos de ajustes/log se dirigieron a `/tmp` porque el directorio personal es de solo lectura. No se cambiaron reglas.
- Build completo Next.js 16.4.3 con TypeScript y 315 páginas: PASS, salida cero. `npm exec --ignore-scripts -- next build`, dos workers, heap 6 GiB y placeholders existentes. Se omite el prebuild agregado; no se invocan suites E2E. El código funcional permaneció fijo durante el build.
- `git diff --check`: PASS. Sin cambios a paquetes, lockfile, helpers de sesión/idioma, workflows, reglas de seguridad o allowlist.
- Sin E2E, Playwright, usuarios nuevos, claves solicitadas, SQL productivo o costos añadidos.

## Integración, limitaciones y avance

Rama `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. No se promueve a `main` o producción mientras los controles globales críticos sigan pendientes; E2E está fuera de los requisitos.

Los errores devueltos por consultas conservan sus fallbacks. Rechazos de transporte/traductor/contexto siguen haciendo fallar la página; otras lecturas ya iniciadas pueden completarse porque `Promise.all` no las cancela. No se midió saturación, latencia real, navegación táctil ni Core Web Vitals. Se conserva el límite de tres estados y la carga de FAQ publicada existente; este bloque no certifica la auditoría general del módulo.

Inventario previo 42/54. Tarea concreta 55: eliminar esperas seriales independientes del Centro de ayuda después de autenticación. Tras cerrar validaciones locales: **43/55 = 78,18%**. Es avance del inventario local, no porcentaje desplegado o certificado. No se cuentan pruebas o E2E como tareas adicionales.

Rollback: revertir el commit; sin datos o esquema que restaurar.

Continuación: [protección de solicitudes de horas extra](PERFORMANCE-20261113-OVERTIME-GATE.md).
