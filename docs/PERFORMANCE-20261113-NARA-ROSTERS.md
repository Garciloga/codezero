# Integridad y carga acotada: empresas y archivo de Nara Sales

Continúa [NARA-CSV-EVIDENCE](PERFORMANCE-20261113-NARA-CSV-EVIDENCE.md). Base funcional `d161361`. Main comprobado `689c74a`; #677 conserva `3b95b334` y no modifica estos lectores. No se depende de sus RPC/migraciones de cuentas.

## Archivos y problema corregido

`app/admin/nara-sales/page.tsx` y `app/api/admin/nara-sales/export/route.ts` interpretaban una página menor de 200/100 empresas o entradas de archivo como fin del conjunto. Si el Data API recortaba la respuesta, podían faltar empresas o estados de archivo, afectando contadores, vistas y filas del CSV.

Ambos reutilizan ahora el lector compartido: conteo exacto solo en la primera página, avance por filas recibidas, detección de páginas incompletas e IDs repetidos. Se mantienen páginas de hasta 200 en pantalla y hasta 100 en CSV. Los techos conservadores de 10.000 registros siguen siendo errores, pero se detectan en el primer conteo antes de procesar el resto.

La pantalla conserva empresas→evidencias como cadena dependiente y archivo en paralelo, con detención de lecturas futuras cuando falla la otra cadena. Necesita mantener las empresas para sus métricas/clasificación globales. El archivo se agrega directamente al Set existente, sin otro array completo.

El CSV conserva el mapa de archivo y procesa las empresas por lotes. Su consumidor espera todas las evidencias del lote y genera sus filas antes de pedir la siguiente página de empresas. No carga toda la cartera en un nuevo array. El tamaño efectivo de cada lote puede ser menor de 100 si el API recorta páginas; los grupos de evidencias nunca exceden 100 IDs.

`lib/bounded-offset-rows.ts` admite consumidores locales síncronos o consumidores que esperan lecturas dependientes. Se espera su terminación antes de avanzar; un rechazo impide la siguiente página. Sin consumidor no se añade un await nuevo. Se mantienen contrato de retorno, retención por defecto, validación y máxima capacidad de los consumidores anteriores. Los consumidores no emiten una respuesta HTTP parcial ni realizan mutaciones.

No cambian guardas de personal/propietario, sesión de soporte, rate limits, filtro `source=outbound`, proyecciones, orden, clasificación, vistas o límites empresariales. Se conservan las respuestas 400/404/429/503 del exportador, encabezados privados, BOM y escape de fórmulas. No se cambia JSX, CSS, logos, animaciones, planes, pagos, RLS o permisos; no hay SQL o dependencias nuevas.

`tests/helpers/nara-roster-fixture.mjs` ejecuta página/ruta y SDK reales, con datos sintéticos y HTTP/autorización simulados. Aplica rangos, orden y máximo del API, y registra solicitudes y conteos. Los fixtures previos de evidencias/CSV añaden `Content-Range` para las nuevas solicitudes de conteo. La prueba de límite de pantalla comprueba el rechazo temprano en lugar de exigir 50 lecturas previas al mismo error.

`tests/nara-roster-pagination.test.mjs` añade cinco casos sobre caps pequeños, vistas/filas únicas, espera de evidencias antes de la siguiente página, errores/conteos/páginas inválidas y techos de empresas/archivo. `tests/bounded-offset-consumer.test.mjs` añade un caso de espera y rechazo asíncrono, sin iniciar la página siguiente antes de terminar el consumidor. `scripts/compare-nara-rosters.mjs` compara contra página, ruta y helper anteriores.

## Mediciones locales reproducibles

| Fixture | Pantalla: consultas antes → después | CSV: consultas antes → después | Empresas/archivo antes → después |
| --- | --- | --- | --- |
| 12 empresas, 3 archivadas, máximo API 1.000 | 3 → 3 | 3 → 3 | 12/3 → 12/3 |
| 200 empresas, 100 archivadas, máximo API 1.000 | 5 → 4 | 7 → 5 | 200/100 → 200/100 |
| 205 empresas, 105 archivadas, máximo API 37 | 3 → 12 | 3 → 15 | 37/37 → 205/105 |

El comparador cubre seis escenarios, tres por consumidor. Los cuatro que ya recuperaban el conjunto completo mantienen salida idéntica. Los dos recortados corrigen las empresas y estados omitidos. En el fixture completo con cap 37, la pantalla muestra 100 activas y 105 archivadas, mantiene 30 empresas por página y el CSV devuelve exactamente 205/100/105 contactos según la vista seleccionada.

El límite exacto de 10.000 empresas o entradas de archivo se comprueba con una consulta de esa fuente y sin iniciar evidencias. Son datos y solicitudes simulados, no una medición de latencia o de registros productivos. El conteo añade trabajo SQL; recuperar datos omitidos aumenta las lecturas y filas cuando el API recorta páginas. No se midieron planes SQL, saturación, heap, INP, LCP o CLS.

```sh
git show d161361:app/admin/nara-sales/page.tsx > /tmp/nara-roster-page-before.tsx
git show d161361:app/api/admin/nara-sales/export/route.ts > /tmp/nara-roster-csv-before.ts
git show d161361:lib/bounded-offset-rows.ts > /tmp/nara-roster-reader-before.ts
node --experimental-strip-types scripts/compare-nara-rosters.mjs /tmp/nara-roster-page-before.tsx /tmp/nara-roster-csv-before.ts /tmp/nara-roster-reader-before.ts
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec \
  tests/nara-roster-pagination.test.mjs tests/bounded-offset-consumer.test.mjs \
  tests/nara-sales-page-performance.test.mjs tests/nara-sales-evidence-pagination.test.mjs \
  tests/nara-sales-csv-pagination.test.mjs tests/crm-lead-inbox-pagination.test.mjs \
  tests/crm-lead-inbox-performance.test.mjs tests/crm-request-archive-export.test.mjs
```

## Validaciones permitidas

- **48 casos PASS, cero fallos**, en ocho archivos. Incluyen los seis casos nuevos y las regresiones de consumidores anteriores, guardas, errores, límites, clasificación visible, vistas y protección del CSV.
- Comparador: seis escenarios PASS, con igualdad de salida en conjuntos completos y recuperación del conjunto sintético en los dos recortados.
- Prueba con evidencias retenidas confirma que el CSV no inicia otra página de empresas mientras el consumidor del lote anterior está pendiente. Un rechazo asíncrono del consumidor detiene lecturas posteriores.
- Semgrep estricto con las seis reglas existentes, app/lib: **PASS, salida 0**, 2.306 archivos, cero hallazgos y cero errores.
- Detect-secrets 1.5.0 focalizado en los diez archivos de código/pruebas, configuración original: cero hallazgos. No se modifican reglas, escáner, exclusiones o allowlist ni se considera aprobado el control global pendiente.
- Build completo Next.js 16.4.3, TypeScript y generación de 315 páginas: **PASS, salida 0**. No hubo cambios de código funcional durante la ejecución. Comando `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y placeholders existentes, sin prebuild agregado.
- `git diff --check`: PASS.
- Sin E2E, Playwright, cuentas nuevas, credenciales solicitadas, SQL remoto, migraciones o servicios contratados.

## Integración, riesgos y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge o promoción a producción. Los controles globales pendientes siguen abiertos; E2E no forma parte de los requisitos de entrega.

Se comprueba integridad de los conjuntos sintéticos por debajo de los límites y rechazo al alcanzarlos. No se garantiza una instantánea transaccional entre empresas, archivo, contactos y evidencias. Cambios concurrentes pueden provocar rechazos o exigir reintento; el conteo y la unicidad no detectan todas las combinaciones posibles de cambios. Los límites internos de las relaciones embebidas de contactos y la configuración productiva del Data API no se verificaron.

El CSV sigue acumulando sus filas finales antes de responder; no es streaming HTTP. Sus mapas y conjuntos de IDs consumen memoria. Los caps bajos pueden aumentar mucho las consultas, sin garantía de tiempo de respuesta. La pantalla conserva como máximo dos cadenas independientes en vuelo y los errores no cancelan peticiones o retries ya iniciados. No se certifican aquí producción o la auditoría general del CRM.

Inventario previo 40/52. Se añade y cierra localmente la tarea concreta 53: completar los listados de empresas/archivo de Nara Sales ante páginas cortas en pantalla y CSV, conservando sus límites y procesamiento por lotes. Avance local **41/53 = 77,36%**; no equivale a porcentaje de despliegue o certificación productiva. No se cuentan pruebas, diagnóstico o E2E como unidades adicionales.

Rollback: revertir conjuntamente ambos consumidores y el soporte asíncrono del helper. No hay datos o esquema que restaurar.

Continuación: [carga de casos de soporte](PERFORMANCE-20261113-SUPPORT-READS.md).
