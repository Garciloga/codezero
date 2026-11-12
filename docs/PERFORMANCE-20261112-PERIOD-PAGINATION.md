# Time Tracking: tarjetas y firmas completas por periodo

Continuación posterior para directorio y sesiones abiertas: [DIRECTORY-PAGINATION](PERFORMANCE-20261112-DIRECTORY-PAGINATION.md).

Continúa [OVERTIME-PAGINATION](PERFORMANCE-20261112-OVERTIME-PAGINATION.md). Base funcional `6ec00b9`; main revisado `689c74a`. No se incorporan cambios de #677 ni migraciones.

## Archivos y corrección

`app/asistencia/equipo/page.tsx`: tarjetas y firmas del periodo seleccionado se leían en una sola respuesta. Ahora cada colección usa páginas de hasta 500 filas con conteo inicial. Las consultas siguen utilizando el cliente de sesión después de autorizar contexto, rol manager y acceso al módulo. Conservan el filtro de periodo y añaden organization_id explícito. Las firmas se ordenan/paginan por employee_id, único dentro del periodo por su PK compuesta; las tarjetas por id, su PK. Se añade id a la proyección de tarjetas solo para el cursor.

Si una lectura falla o está incompleta, se muestra un mensaje role=alert en el detalle del periodo; no se presentan totales vacíos/parciales ni controles de firma o cierre de ese periodo basados en ellos. El resto del tablero, incluida la creación de periodos según los permisos anteriores, permanece disponible. En lecturas completas se conserva el JSX, estilos, columnas, fórmulas, acciones y reglas de acceso propias/de terceros.

Límites explícitos de trabajo: menos de 2.000 firmas, menos de 50.000 tarjetas y menos de 2.000 personas en el resumen. Alcanzarlos muestra el mismo error de periodo completo. Son límites del lector para evitar descargar/renderizar sin cota, no nuevas reglas laborales. No se afirma soporte de datasets superiores; requieren agregación/paginación adicional. No se modifican registros, firmas, aprobaciones o periodos en la base.

`lib/time-tracking/paged-rows.ts`: se extrae el lector acotado existente de métricas, con cursor configurable y código de error del llamador. `lib/time-tracking/overtime-metrics.ts` lo reutiliza con sus mismos límites, columnas, consultas y error. No se duplica otro paginador ni se cambia el contrato general readWorkspacePages. La extracción conserva la verificación de conteo, avance de cursor y páginas incompletas, sin caché o estado compartido.

Evidencia: `tests/helpers/attendance-team-fixture.mjs`, `tests/attendance-period-pagination.test.mjs`, `scripts/compare-attendance-period.mjs`. Los datos y lecturas son simulados; la página y los lectores son los reales.

## Medición local reproducible

| Fixture | Consultas antes → después | Rondas antes → después | Resultado |
| --- | --- | --- | --- |
| Administrador, periodo pequeño | 15 → 15 | 3 → 3 | HTML y props idénticos |
| Supervisor solo consulta | 14 → 14 | 3 → 3 | HTML y props idénticos |
| Sin periodo | 13 → 13 | 2 → 2 | HTML y props idénticos |
| 1.501 tarjetas, 1.101 firmas; API limitada a 1.000 | 15 → 20 | 3 → 6 | Se recuperan totales y última firma |

En el último fixture, 1.500 tarjetas de ocho horas pertenecen a la primera persona y una a otra. El primer total sintético pasa de 8.000 a 12.000 horas y se recupera la firma SUPERVISOR_APPROVED de employee-01100 antes omitida. Es un dataset de estrés sintético, no jornadas reales ni validación de una nómina. La corrección recupera información; no demuestra menor latencia o consumo total de memoria. Se descargan más registros cuando antes se truncaban.

La extracción del lector de métricas conserva DTO y consultas completos en tres comparaciones contra su versión real anterior: conjunto grande (13 consultas), pequeño (6) y API con páginas de 100 (15). Las consultas del detalle de periodo sí cambian en proyección, orden y conteo, según lo descrito; no se afirma que sean idénticas.

```sh
git show 6ec00b9:app/asistencia/equipo/page.tsx > /tmp/garciloga-period-page-before.tsx
node --experimental-strip-types scripts/compare-attendance-period.mjs /tmp/garciloga-period-page-before.tsx
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec tests/attendance-period-pagination.test.mjs tests/overtime-metrics-pagination.test.mjs tests/attendance-team-performance.test.mjs tests/time-tracking-context-parallel.test.mjs tests/time-tracking-navigation.test.mjs tests/time-tracking-engine.test.mjs tests/time-tracking-config.test.mjs tests/presence-shield-timecard-guard.test.mjs
```

## Validaciones

- **46 casos PASS**, cero fallos, en ocho archivos. Los cuatro casos nuevos cubren más de 1.000 filas, firma posterior al límite, cliente de sesión/filtros, páginas de 100, supervisor solo consulta, fallo posterior, conteo ausente, página vacía y los límites de firmas, tarjetas y personas.
- Comparación de página: cuatro escenarios completados; paridad de HTML/props en los tres pequeños y recuperación de datos en el grande. Comparación del lector de métricas: tres escenarios con DTO y consultas idénticos.
- Semgrep estricto app/lib: **2.302 archivos, cero hallazgos y cero errores**; se confirmó que incluye el nuevo lector compartido. Se conservan las seis reglas.
- Escaneo focalizado de los seis archivos de código/pruebas: cero hallazgos no permitidos, con detect-secrets y sus exclusiones/lista existentes. No resuelve el escaneo global pendiente.
- Next.js 16.4.3, TypeScript y generación de 315 páginas completados, salida **0**. Comando directo `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes de Supabase; sin prebuild agregado. No se infiere una mejora de tiempo de build de esta ejecución.
- Sin E2E, Playwright, navegador, nuevas credenciales, cuentas, paquetes o SQL remoto. INP, LCP, CLS y memoria no medidos.

## Riesgos, integración y avance

El conteo exact y las páginas añaden trabajo; no se midieron EXPLAIN ni saturación productivos. El repositorio ya define el índice de tarjetas (period_id,employee_id) y la PK de firmas (period_id,employee_id); no se creó un índice nuevo ni se presume que optimicen por completo el orden por id de tarjetas.

Las respuestas separadas no forman una instantánea transaccional. Algunas variaciones concurrentes provocan discrepancia/error y otras pueden pasar inadvertidas. El orden de tarjetas queda determinado por id y, con ello, el de primera aparición en los totales; antes no había order explícito. No se cambian las fórmulas ni las decisiones laborales.

La lista de empleados y sesiones abiertas del tablero aún carece de paginación explícita. En organizaciones grandes pueden faltar nombres o sesiones; este bloque no certifica esas listas ni cierra la auditoría completa de Time Tracking. Tampoco virtualiza el resumen: el nuevo límite evita más de 1.999 personas, sin prometer fluidez en dispositivos Android para ese máximo.

Preparado en `perf/navigation-search-index`, PR #686 borrador; sin merge ni despliegue. Continúan los controles globales de integración pendientes; E2E no es requisito. Rollback: revertir el commit funcional; no hay SQL ni datos que restaurar y reaparece el riesgo anterior de detalle truncado.

Inventario anterior 28/40. Se añade y cierra la tarea 41, lectura acotada completa de tarjetas/firmas del periodo. Avance local **29/41 = 70,73%**; no equivale a porcentaje de despliegue o certificación de producción. No se agregan unidades por pruebas o diagnóstico ni se cuentan E2E.
