# Time Tracking: directorio y sesiones abiertas completos

Continuación para captura y cola offline: [CLOCK-OFFLINE-COMPAT](PERFORMANCE-20261112-CLOCK-OFFLINE-COMPAT.md).

Continúa [PERIOD-PAGINATION](PERFORMANCE-20261112-PERIOD-PAGINATION.md). Base funcional `89724f8`; main previo `689c74a`. No se incorporan migraciones ni cambios de #677.

## Archivos y cambios

`app/asistencia/equipo/page.tsx`: directorio activo y sesiones en WORKING/ON_BREAK/ON_MEAL pasan de respuesta única a páginas de hasta 500 filas, con conteo inicial y cursor id. Se reutiliza readTimeTrackingRows, sin duplicar el paginador. Cada colección mantiene el cliente de sesión y los filtros de organización/estado, después de autorizar contexto, manager y módulo. No se amplían columnas ni se crea caché. El directorio se utiliza como Map de nombres; su nuevo orden por id no determina el orden de una lista visible. Las sesiones antes no tenían order explícito y ahora se leen en orden de id.

Cada colección admite menos de 2.000 filas; alcanzar el límite o no poder completar la lectura produce error explícito, coherente con el límite existente del lector de métricas de empleados. Es una cota del lector, no una nueva regla laboral. No se afirma soporte de datasets mayores ni se descartan filas para simular un listado completo.

Si falla el directorio se avisa que los nombres no disponibles aparecen como «Empleado» y no se ofrecen aprobación/cierre del periodo basados en nombres sin comprobar. Los demás paneles conservan su fallback y sus controles anteriores; el aviso pide recargar antes de revisar solicitudes. Si fallan las sesiones se muestra estado no disponible, sin un falso contador cero ni la frase «Nadie está en turno». Una colección vacía comprobada conserva su estado vacío habitual.

El JSX, estilos, rutas, columnas, acciones y permisos del caso normal permanecen iguales. Los avisos usan role=alert y estilos existentes. No se modifican cálculos, fichajes, firmas, periodos, RLS, pagos o planes.

Evidencia: `tests/helpers/attendance-team-fixture.mjs`, `tests/attendance-directory-pagination.test.mjs`, `scripts/compare-attendance-directory.mjs`. La fixture mantiene el directorio de métricas y el de sesión con el mismo conjunto sintético para medir ambas lecturas existentes; no se comparten sus resultados entre clientes con distinto alcance de seguridad.

## Comparación reproducible

| Fixture | Consultas antes → después | Rondas antes → después | Resultado |
| --- | --- | --- | --- |
| Administrador, datos pequeños | 15 → 15 | 3 → 3 | HTML y props idénticos |
| Supervisor solo consulta | 14 → 14 | 3 → 3 | HTML y props idénticos |
| Sin periodo | 13 → 13 | 2 → 2 | HTML y props idénticos |
| 1.501 empleados, 1.101 sesiones; API limitada a 1.000 | 18 → 23 | 6 → 6 | Sesiones 1.000→1.101 y nombre de la última recuperado |

Las métricas ya paginaban su directorio admin, por lo que el caso grande anterior tenía 18 consultas, no las 15 del caso pequeño. La recuperación completa añade cinco consultas de sesión. No se afirma menor latencia, menos consultas o menor memoria total. Los límites acotan trabajo/DOM, pero 1.999 sesiones aún pueden ser costosas en Android; no se ha implementado virtualización.

```sh
git show 89724f8:app/asistencia/equipo/page.tsx > /tmp/garciloga-directory-page-before.tsx
node --experimental-strip-types scripts/compare-attendance-directory.mjs /tmp/garciloga-directory-page-before.tsx
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec tests/attendance-directory-pagination.test.mjs tests/attendance-period-pagination.test.mjs tests/overtime-metrics-pagination.test.mjs tests/attendance-team-performance.test.mjs tests/time-tracking-context-parallel.test.mjs tests/time-tracking-navigation.test.mjs tests/time-tracking-engine.test.mjs tests/time-tracking-config.test.mjs tests/presence-shield-timecard-guard.test.mjs
```

## Validaciones

- **51 casos PASS**, cero fallos, en nueve archivos. Los cinco nuevos cubren filas posteriores a 1.000, nombres completos, cliente/filtros, páginas de 100, supervisor solo consulta, errores posteriores, conteos ausentes, página vacía, techos y vacío real.
- Comparador: cuatro escenarios completados; HTML/props idénticos en los tres pequeños y recuperación de contador/nombre en el grande. Las queries del directorio/sesiones cambian de orden/conteo/límite, sin afirmar paridad literal de consultas.
- Semgrep estricto app/lib: **2.302 archivos, cero hallazgos y cero errores**, seis reglas existentes.
- Detect-secrets focalizado en los cuatro archivos de código/pruebas: cero hallazgos no permitidos, sin cambiar exclusiones o lista permitida. El escaneo global anterior sigue pendiente.
- Next.js 16.4.3, TypeScript y generación de 315 páginas completados, salida **0**. Comando directo `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes de Supabase; sin prebuild agregado. No se interpreta el tiempo de esta ejecución como una mejora del build.
- Sin E2E, Playwright, navegador, credenciales nuevas, usuarios de prueba, paquetes o SQL remoto. INP, LCP, CLS y memoria no medidos.

## Integración, riesgos y avance

El conteo exact y las páginas añaden carga. No se midieron EXPLAIN, saturación o latencia productivos; no se afirma menor costo. Las lecturas separadas no ofrecen una instantánea transaccional ante escrituras concurrentes. No se alteraron índices.

Estas listas quedan completas dentro de sus límites comprobados, no para cualquier tamaño de organización. Siguen pendientes la virtualización/paginación visible y la auditoría del resto de páginas y rutas de Time Tracking. No se da por cerrado el módulo completo.

Preparado en `perf/navigation-search-index`, PR #686 borrador; sin merge ni despliegue. Permanecen los controles globales de integración pendientes, sin exigir E2E. Rollback: revertir el commit; no hay SQL o datos que restaurar y reaparece el riesgo de truncación de las dos listas.

Inventario anterior 29/41. Se añade y cierra la tarea 42, lectura completa acotada de directorio/sesiones. Avance local **30/42 = 71,43%**; no equivale a porcentaje de despliegue o certificación de producción. No se agregan unidades por pruebas o diagnóstico ni se cuentan E2E.
