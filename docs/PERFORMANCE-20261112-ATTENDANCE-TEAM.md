# Rendimiento: carga de Asistencia del equipo

Continúa [LOGIN-GATE](PERFORMANCE-20261112-LOGIN-GATE.md). Base funcional `3f88f05`; main comprobado `689c74a`. #677 conserva `3b95b334` y no modifica esta página. Bloque independiente sin SQL, dependencias nuevas, cambios visuales ni ajustes de permisos o reglas empresariales.

## Archivos y problema corregido

`app/asistencia/equipo/page.tsx`: las siete lecturas del tablero comenzaban después del inbox y las métricas de horas extra. Ahora comparten la misma espera inicial. Las métricas mantienen internamente su lectura de configuración y después sus cuatro lecturas dependientes. Las firmas y tarjetas del periodo siguen cargándose después de seleccionar el periodo.

Los controles de contexto, rol manager y acceso al módulo se ejecutan antes de crear el cliente admin o iniciar datos. Se conservan filtros, columnas, límites, orden, clientes admin/sesión, condición de tickets solo para administradores, selección del periodo, fallback de métricas, props de los componentes y JSX. No se añade caché ni escritura. Aumenta la concurrencia inicial: se elimina espera serial, no consultas.

`tests/helpers/attendance-team-fixture.mjs`: página real y función real loadOvertimeMetrics, con Supabase y componentes secundarios simulados; scheduler discreto por rondas de consultas, datos sintéticos y fecha fija. Las rondas no representan tiempo real ni viajes HTTP del navegador.

`tests/attendance-team-performance.test.mjs`: cuatro casos para comienzo independiente de las lecturas, denegación sin consultas, supervisor solo consulta, periodos ausentes y fallback de errores. Se comprueba que conservar el error de configuración no impida el resto del tablero.

`scripts/compare-attendance-team.mjs`: compara el HTML completo, props de componentes secundarios y las mismas consultas (incluyendo filtros, proyección y límites) contra la página anterior. No cambia la rama ni ejecuta navegador o SQL.

## Mediciones locales

| Fixture | Consultas antes/después | Rondas antes → después |
| --- | --- | --- |
| Administrador con periodo | 15 / 15 | 4 → 3 |
| Supervisor solo consulta | 14 / 14 | 4 → 3 |
| Sin periodo | 13 / 13 | 3 → 2 |
| Error de configuración de horas extra | 11 / 11 | 3 → 2 |
| Error del inbox de horas extra | 15 / 15 | 4 → 3 |

Las cinco comparaciones conservan HTML, consultas y props idénticos. No se midieron INP, LCP, CLS, memoria o velocidad de producción; menos rondas sintéticas no garantiza un porcentaje de aceleración.

Reproducción desde la raíz del repositorio:

```sh
git show 3f88f05:app/asistencia/equipo/page.tsx > /tmp/garciloga-attendance-team-before.tsx
node --experimental-strip-types scripts/compare-attendance-team.mjs /tmp/garciloga-attendance-team-before.tsx
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec tests/attendance-team-performance.test.mjs tests/time-tracking-context-parallel.test.mjs tests/time-tracking-navigation.test.mjs tests/time-tracking-engine.test.mjs tests/time-tracking-config.test.mjs tests/presence-shield-timecard-guard.test.mjs
```

## Validaciones

- Los seis archivos de pruebas seleccionados suman **36 casos PASS, cero fallos**.
- Comparador: cinco escenarios PASS, misma salida y consultas en todos.
- Semgrep estricto con las seis reglas existentes, app/lib: **2.301 archivos, cero hallazgos y cero errores**.
- Escaneo focalizado de los cuatro archivos de código/pruebas del bloque con detect-secrets 1.5.0, detectores y exclusiones existentes: cero hallazgos no permitidos. No se alteran controles ni se da por resuelto el escaneo global anterior.
- Compilación Next.js 16.4.3, TypeScript y generación de 315 páginas completadas, salida **0**. Comando directo `npm exec --ignore-scripts -- next build`, con dos workers, heap de 6 GiB y los placeholders existentes de Supabase. No se ejecuta el prebuild agregado.
- No se ejecutaron E2E, Playwright ni comprobaciones de navegador. No se pidieron credenciales ni se crearon cuentas.

## Límites detectados y trabajo pendiente

La revisión de paginación de Time Tracking sigue parcial. Historial ya acota por mes y empleado y limita a 200 tarjetas/turnos. Equipo limita anomalías a 150, correcciones a 50, periodos a seis y turnos/tickets a 20. La lista de empleados/sesiones y las tarjetas/firmas por periodo no tienen paginación explícita. Las métricas limitan empleados a 2.000 y tarjetas/autorizaciones a 10.000; alcanzar esos límites genera error, pero un límite inferior del servidor podría truncar antes. No se comprobó la configuración productiva de PostgREST en este bloque.

Este cambio no amplía esos límites ni resuelve la posible truncación. La carga paginada/agrupada y la virtualización requieren resolver conjuntamente totales, selección y navegación; la tarea general de listas extensas permanece abierta. La prueba con mocks no acredita integridad de un dataset productivo mayor que los límites.

## Integración, riesgos y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge ni despliegue de este bloque. Los bloqueos de integración previamente documentados siguen pendientes; la ausencia de E2E no es un bloqueo de esta entrega.

Riesgo principal: mayor concurrencia inicial en el servidor, con el mismo total de consultas por solicitud. No se midió saturación bajo carga. Se preserva el rechazo conjunto ante excepciones de transporte y los errores de datos existentes. Rollback: revertir el commit funcional, sin migraciones o datos que restaurar.

Inventario previo 26/38. Se añade y cierra la tarea concreta 39, espera serial innecesaria del tablero de Asistencia. Avance local **27/39 = 69,23%**; no se da por completada la auditoría general de Time Tracking por este cambio ni se añaden unidades por pruebas o diagnóstico. No es un porcentaje de entrega productiva.
