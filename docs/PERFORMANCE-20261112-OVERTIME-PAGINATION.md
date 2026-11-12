# Time Tracking: métricas semanales sin truncación por respuesta

Continuación posterior para tarjetas y firmas del periodo: [PERIOD-PAGINATION](PERFORMANCE-20261112-PERIOD-PAGINATION.md).

Continúa [ATTENDANCE-TEAM](PERFORMANCE-20261112-ATTENDANCE-TEAM.md). Base `356d5ed`; main previo `689c74a`. #677 no modifica este lector. Sin migraciones, servicios nuevos, cambios visuales, reglas de cálculo o permisos.

## Archivos y corrección

`lib/time-tracking/overtime-metrics.ts` solicitaba hasta 2.000 empleados y 10.000 tarjetas/autorizaciones en una sola respuesta. `supabase/config.toml` fija `max_rows = 1000` para la configuración del repositorio; no se comprobó el límite remoto productivo. Una respuesta truncada por debajo del límite solicitado no activaba las comprobaciones de tamaño del lector.

Ahora cada una de las tres colecciones usa páginas de hasta 500 filas, ordenadas por su PK id y con cursor id mayor al último recibido. Se pide count exact solo en la primera página y se continúa hasta reunir ese total, incluso si el servidor entrega páginas menores de 500. Se añaden id a las proyecciones de tarjetas/autorizaciones solo para el cursor, sin enviarlos en el DTO final. Las tres colecciones siguen cargándose en paralelo después de resolver la semana.

Un helper privado rechaza conteos ausentes/inválidos, páginas vacías antes del total, secuencias repetidas/no ordenadas y filas por encima del conteo inicial. Se conservan los techos: 2.000 empleados o 10.000 tarjetas/autorizaciones producen error; no se elevan para esconder el problema. Un conteo que alcanza el techo rechaza esa colección después de la primera página. No se reutiliza readWorkspacePages: su contrato no exige conteo y tiene un techo general de 50.000 distinto de estos límites existentes.

No se cambian filtros de organización, empleado activo, semana o status APPROVED, exclusión de planes en fechas ya registradas, porcentajes, alertas o clasificación. Los límites y el fallback siguen sin presentar proyección como tiempo pagado. Los llamadores conservan sus controles de acceso: página de equipo y `/api/v1/overtime/alerts`. La ruta, autenticación, rate limit, RLS y respuesta 503 no se modifican. No hay caché compartida ni escrituras.

Archivos de evidencia: `tests/helpers/overtime-metrics-fixture.mjs`, `tests/overtime-metrics-pagination.test.mjs`, `scripts/compare-overtime-pagination.mjs`. Se adapta `tests/helpers/attendance-team-fixture.mjs` al conteo y al id de tarjetas para conservar sus pruebas con el lector real.

## Comparación local

El comparador ejecuta el lector real anterior y el nuevo con la misma API simulada que limita cada respuesta a 1.000 filas.

| Fixture | Antes | Después |
| --- | ---: | ---: |
| Empleados activos, conjunto de 1.201 | 1.000 | 1.201 |
| Minutos confirmados, 1.501 tarjetas de un minuto | 1.000 | 1.501 |
| Minutos planeados sin tarjeta en esa fecha | 1.000 | 2.002 |
| Consultas de ese caso | 5 | 13 |

En un conjunto de 12 empleados, 40 tarjetas y 521 autorizaciones, el objeto devuelto es idéntico; consultas 5→6 porque las autorizaciones requieren dos páginas de 500. La corrección aumenta la integridad de los resultados y acota cada respuesta; no se afirma reducción de consultas, latencia, memoria total, INP, LCP o CLS. El conteo exact y el id adicional tienen costo. No se midió su costo productivo ni saturación bajo carga.

Reproducción sin red, credenciales ni navegador:

```sh
git show 356d5ed:lib/time-tracking/overtime-metrics.ts > /tmp/garciloga-overtime-metrics-before.ts
node --experimental-strip-types scripts/compare-overtime-pagination.mjs /tmp/garciloga-overtime-metrics-before.ts
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec tests/overtime-metrics-pagination.test.mjs tests/attendance-team-performance.test.mjs tests/time-tracking-context-parallel.test.mjs tests/time-tracking-navigation.test.mjs tests/time-tracking-engine.test.mjs tests/time-tracking-config.test.mjs tests/presence-shield-timecard-guard.test.mjs
```

## Validaciones

- **42 casos PASS**, cero fallos, en siete archivos. Los seis nuevos cubren más de 1.000 filas, páginas del servidor de 100, separación de organizaciones/estado/semana, error posterior, conteo ausente, página incompleta, cursor repetido, techos exactos, valores justo debajo de los techos, vacío y respuesta del endpoint ante denegación o métricas incompletas.
- Comparación anterior/nueva: paridad completa del DTO pequeño y recuperación de registros omitidos en el caso grande.
- Semgrep estricto app/lib: **2.301 archivos, cero hallazgos y cero errores**, seis reglas existentes.
- Escaneo focalizado de los cinco archivos de código/pruebas del bloque con detect-secrets y las exclusiones/lista permitida existentes: cero hallazgos no permitidos. No resuelve el escaneo global previamente pendiente.
- Next.js 16.4.3, TypeScript y generación de 315 páginas completados, salida **0**. Comando directo `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes de Supabase; sin prebuild agregado.
- Sin E2E, Playwright, cuentas adicionales ni llamadas reales de autenticación. No se aplicó SQL ni se cambiaron paquetes.

## Límites, integración y avance

La paginación por cursor evita offsets crecientes y repetición de IDs. Varias respuestas no constituyen una instantánea transaccional: cambios simultáneos de datos pueden provocar rechazo por discrepancia, y algunos cambios con igual cardinalidad pueden pasar inadvertidos. Esto requiere una futura lectura agregada/transaccional para garantizar una fotografía única; no se inventa esa garantía aquí. El conteo exact añade trabajo y la concurrencia de las tres colecciones se conserva. El orden entre personas con nombre/proyección idénticos queda determinado por el id de lectura.

Las listas visibles y el resumen por periodo de Equipo siguen pendientes de paginación; este bloque no cierra la auditoría general de Time Tracking. El conjunto de salida aún puede contener hasta 1.999 empleados y no está virtualizado.

Preparado en `perf/navigation-search-index`, PR #686 borrador; sin merge ni despliegue. Mantiene los bloqueos de integración previamente documentados, sin usar E2E como requisito. Rollback: revertir el commit; reaparece el riesgo de truncación anterior y no hay datos o SQL que restaurar.

Inventario previo 27/39. Se añade y cierra la tarea 40, lectura completa y acotada de métricas semanales. Avance local: **28/40 = 70%**; no equivale a porcentaje de despliegue o certificación de producción. No se añaden unidades por pruebas o diagnóstico ni se cuentan E2E.
