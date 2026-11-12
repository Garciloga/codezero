# Time Off: historial de ciclos sin truncación de movimientos

Continuación para navegación por solicitudes personales: [LEAVE-REQUEST-PAGES](PERFORMANCE-20261112-LEAVE-REQUEST-PAGES.md).

Continúa [CLOCK-OFFLINE-COMPAT](PERFORMANCE-20261112-CLOCK-OFFLINE-COMPAT.md). Base funcional `0372659`; main previo `689c74a`. #677 no modifica este lector. No hay migraciones, cambios de paquetes, reglas laborales, permisos o diseño.

## Archivos y corrección

`lib/leave/cycles-server.ts`: bolsas y libro de movimientos se leían con limit(1001)/limit(2501) en una sola respuesta. El límite de respuesta de 1.000 configurado en el repositorio puede truncar el libro antes de las comprobaciones de tamaño. No se presume haber comprobado ese límite en producción.

Ahora ambas colecciones usan el lector acotado existente readTimeTrackingRows, páginas de hasta 500 y conteo inicial. Las bolsas usan cursor id; el libro conserva el orden por effective_date y añade id como desempate y cursor compuesto. El filtro siguiente es fecha mayor o misma fecha con id mayor. Sus valores proceden de columnas date/uuid de la base, no de texto del usuario. Se conservan tenant_id, employee_id, policy_id y el límite superior de fecha en cada página.

Una adaptación privada conserva los códigos de error del módulo: más de 1.000 bolsas o más de 2.500 entradas devuelve CYCLE_HISTORY_TOO_LARGE; lecturas incompletas devuelven CYCLE_LEDGER_UNAVAILABLE. Los valores exactos 1.000/2.500 siguen admitidos. El exceso de tamaño se detecta con el primer conteo, sin descargar la colección completa. No se duplica el algoritmo del paginador ni se modifica el lector general o fetchLedger del flujo de solicitudes.

Se añade id a la proyección del libro solo para el cursor. Se mantienen todas las fórmulas, redondeo a cuatro decimales, categorías, elegibilidad de bolsas, contratos, política elegida, simulación de prorrateo y resultados del DTO. Los movimientos anteriores al ciclo siguen afectando al disponible, pero no a los acumulados del ciclo. No se añaden concesiones, consumos o escrituras. Página/API existentes conservan sus guardas y tratamiento de errores; no se presenta una lectura fallida como saldo cero.

`tests/helpers/leave-cycle-pagination-fixture.mjs`: usa el SDK Supabase instalado, HTTP simulado y tablas temporales PGlite locales. El adaptador verifica URL, filtros y cursor compuesto, aplica los predicados en SQL parametrizado y reproduce conteos/límites de respuesta. Normaliza columnas DATE a texto ISO como PostgREST; no autentica cuentas ni contacta una base remota. No certifica RLS productiva.

`tests/leave-cycle-pagination.test.mjs` y `scripts/compare-leave-cycle-pagination.mjs`: ejercitan el lector real y comparan contra su versión anterior, con las mismas tablas locales, sin modificar la rama para el baseline.

## Medición local reproducible

| Conjunto sintético | Antes | Después |
| --- | ---: | ---: |
| Doce movimientos, consultas | 5 | 5 |
| Doce movimientos, DTO completo | Igual | Igual |
| 2.101 movimientos, consultas | 5 | 9 |
| 2.101 movimientos, disponible calculado | 1.000 | 2.097,25 |
| Acumulado dentro del ciclo en ese conjunto | 200 | 1.297 |

El conjunto grande incluye 800 movimientos anteriores al ciclo y, después del tope anterior, consumos, transferencias, ajustes y reservas. El nuevo resultado incluye tomado 2, transferido 3, ajuste −0,5 y pendiente 0,25. Son unidades de estrés ficticias, no saldos de empleados ni nómina real. Las fórmulas no cambian: se recuperan filas omitidas. No se afirma menor número de consultas, memoria o latencia; el conteo exact y más filas tienen costo. No se midieron INP, LCP, CLS ni tiempos productivos.

```sh
git show 0372659:lib/leave/cycles-server.ts > /tmp/garciloga-leave-cycle-before.ts
node --experimental-strip-types scripts/compare-leave-cycle-pagination.mjs /tmp/garciloga-leave-cycle-before.ts
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec tests/leave-cycle-pagination.test.mjs tests/hr-leave-cycles.test.mjs tests/hr-timeoff-cycles-integration.test.mjs tests/leave-engine.test.mjs tests/leave-input-validation.test.mjs tests/leave-release-no-payroll.test.mjs tests/leave-tenant-attendance-contract.test.mjs tests/leave-balance-query-performance.test.mjs
```

## Validaciones

- Suite seleccionada: **33 casos PASS**, cero fallos, en ocho archivos; incluye ciclos, motor, fechas de contrato, tenant/roles, validaciones y el filtro de vencimientos existente de saldos.
- Cuatro casos nuevos con PostgreSQL local: más de 1.000 filas, orden cronológico y empates, cuatro decimales/categorías, páginas del servidor de 100, movimientos anteriores al ciclo, errores posteriores, conteo ausente, página vacía y límites exactos/excesivos. Revalidación focalizada final: cuatro PASS, con aserciones de intento de página posterior y rechazo temprano del exceso; no se duplican en el conteo de 33.
- Comparador: dos conjuntos completados; paridad total del DTO pequeño y recuperación de movimientos en el grande.
- Next.js 16.4.3, TypeScript y generación de 315 páginas completados, salida **0**. Comando directo `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes de Supabase; sin prebuild agregado.
- Semgrep estricto app/lib: **2.304 archivos, cero hallazgos y cero errores**, seis reglas existentes. Detect-secrets focalizado en los cuatro archivos de código/pruebas: cero hallazgos no permitidos, sin cambiar exclusiones/lista permitida. No resuelve el escaneo global anterior.
- Sin E2E, Playwright, navegador, usuarios/cuentas adicionales, credenciales nuevas o SQL contra producción. Las únicas tablas creadas son sintéticas y locales al test.

## Riesgos, integración y avance

Las páginas separadas no son una instantánea transaccional: algunas escrituras concurrentes pueden provocar rechazo y otras no detectarse. El desempate por id hace determinista el orden dentro de una fecha, antes no especificado. No se midieron EXPLAIN o carga productivos, ni se crearon índices.

La auditoría de Time Off sigue parcial: no se revisan aquí todos los historiales de asignaciones/políticas, solicitudes, aprobaciones o integraciones de ausencias. Sus límites y permisos permanecen. Este bloque no da por optimizado ni certificado el módulo completo.

Preparado en `perf/navigation-search-index`, PR #686 borrador; sin merge ni despliegue. Continúan los controles globales de integración pendientes; E2E no es requisito. Rollback: revertir el commit, sin restaurar SQL o datos; reaparece el riesgo anterior de truncar el historial.

Inventario anterior 31/43. Se añade y cierra la tarea 44, lectura completa acotada del historial de ciclos de Time Off. Avance local **32/44 = 72,73%**; no equivale a porcentaje de despliegue o certificación de producción. No se agregan unidades por pruebas o diagnóstico ni se cuentan E2E.
