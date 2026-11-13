# Rendimiento e integridad: evidencias del CSV de Nara Sales

Continúa [NARA-EVIDENCE-PAGES](PERFORMANCE-20261112-NARA-EVIDENCE-PAGES.md). Base funcional `00fac6f`. Main comprobado `689c74a`; #677 conserva `3b95b334` y no modifica este exportador. No se depende de migraciones nuevas.

## Archivos y problema corregido

`app/api/admin/nara-sales/export/route.ts`: el exportador ya procesaba evidencias por páginas de 500, pero interpretaba cualquier página menor como final del historial. Con un Data API limitado a 100 podía devolver un CSV sin departamento/fuente de contactos cuya evidencia sí estaba dentro del máximo previsto.

Ahora reutiliza el lector compartido con conteo exacto inicial y avance por las filas realmente recibidas. Mantiene páginas de hasta 500 y el rechazo conservador al alcanzar 10.000 evidencias por lote de hasta 100 empresas. Si el primer conteo ya alcanza el límite, conserva el resultado 503 y deja de descargar/procesar el resto. Un conteo ausente/inconsistente, una página prematura vacía, IDs repetidos o un error posterior impiden emitir el CSV; no se entrega un archivo parcial como satisfactorio.

Antes se guardaba la referencia más reciente de cada correo encontrado en las actividades, aunque no hubiera una fila de contacto que pudiera usarla. Ahora el conjunto de claves observables se calcula con las mismas claves que utiliza la salida CSV. Solo esas referencias se retienen. Se conservan normalización, selección por fecha/ID, metadata `contact_email`/`email`, URL HTTPS y valores de la primera referencia válida según el orden existente. No se cambian filas, orden, columnas o formato del CSV para conjuntos que ya se recuperaban completos.

`lib/bounded-offset-rows.ts` añade un consumidor local síncrono de páginas y la opción explícita de no retener el array completo de registros. La validación ocurre antes de llamar al consumidor. El progreso usa un contador separado, de modo que no depende de conservar filas. Descartar filas sin consumidor se rechaza antes de consultar. Los consumidores anteriores mantienen la retención por defecto y su contrato de retorno. La opción nueva preserva el procesamiento incremental que el CSV ya tenía; no se atribuye a este bloque haberlo inventado.

Se mantienen guardas de personal/propietario y sesión de soporte, límite de 10 exportaciones por hora, vistas permitidas, filtro `source=outbound`, grupos de IDs y orden `created_at desc, id desc`. No cambian permisos, RLS, aislamiento, mutaciones, planes, pagos, índices, dependencias, JSX o CSS. No se ejecutan integraciones o comunicaciones. Los encabezados privados y de seguridad, BOM y neutralización de fórmulas siguen usando el serializador existente sin modificarlo.

`tests/helpers/nara-sales-csv-fixture.mjs` ejecuta ruta, serializador y SDK reales con HTTP, autorización y rate limit simulados. Usa solo datos sintéticos. Instrumenta `Map.set` durante el fixture para contar referencias de departamento/URL del exportador; restaura el método al terminar y no cambia código productivo. No mide heap.

`tests/nara-sales-csv-pagination.test.mjs` añade seis casos para páginas cortas, guardas, privacidad/formato/vistas, límite de 10.000, fallos de página/conteo y selección de la referencia más reciente. `tests/bounded-offset-consumer.test.mjs` añade cuatro casos sobre agregación sin retención, comportamiento por defecto, validación previa al callback y errores del consumidor. `scripts/compare-nara-sales-csv.mjs` compara cuatro escenarios contra la ruta anterior.

## Mediciones locales reproducibles

| Fixture de una empresa | Consultas antes → después | Evidencias recibidas antes → después | Referencias de metadata retenidas antes → después |
| --- | --- | --- | --- |
| 12 actividades, máximo API 500 | 3 → 3 | 12 → 12 | 12 → 1 |
| 1.000 actividades, máximo API 500 | 5 → 4 | 1.000 → 1.000 | 1.000 → 1 |
| 1.201 actividades, máximo API 100 | 3 → 15 | 100 → 1.201 | 100 → 1 |
| 10.000 actividades, máximo API 500, rechazo 503 | 22 → 3 | 10.000 → 500 | 10.000 → 0 |

El escenario truncado recupera el departamento/fuente sintéticos antes omitidos; requiere más lecturas porque antes faltaban datos. En los otros tres se conservan cuerpo y encabezados exactos, incluido el mismo error genérico 503 al alcanzar el límite. La reducción de referencias corresponde a correos no usados por el único contacto del fixture, no a eliminación de contactos exportados.

La prueba del consumidor recorre 1.201 registros en páginas simuladas y retorna `rows: []`, mientras su agregación recibe los 1.201. Sigue existiendo un conjunto temporal de IDs para validar unicidad y un array por página. Menos entradas de metadata/filas retenidas no acredita una cifra de ahorro de heap. El conteo añade trabajo SQL; no se midieron su coste, latencia, INP, LCP, CLS o velocidad productiva.

```sh
git show 00fac6f:app/api/admin/nara-sales/export/route.ts > /tmp/garciloga-nara-csv-before.ts
node --experimental-strip-types scripts/compare-nara-sales-csv.mjs /tmp/garciloga-nara-csv-before.ts
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec \
  tests/nara-sales-csv-pagination.test.mjs tests/bounded-offset-consumer.test.mjs \
  tests/nara-sales-evidence-pagination.test.mjs tests/nara-sales-page-performance.test.mjs \
  tests/crm-lead-inbox-pagination.test.mjs tests/crm-lead-inbox-performance.test.mjs \
  tests/crm-request-archive-export.test.mjs
```

## Validaciones permitidas

- **42 casos PASS, cero fallos**, en siete archivos: diez casos nuevos y las regresiones de los consumidores existentes del paginador, además de guardas de archivo/CSV.
- Comparador: cuatro escenarios PASS; los tres conjuntos que no cambian datos mantienen cuerpo y encabezados exactos. El escenario con máximo API 100 corrige la referencia omitida.
- Se verifican `private, no-store`, `nosniff`, CSP, BOM, nombres de descarga, comillas y neutralización de fórmulas. Se mantienen las vistas activas/archivadas/todas y el rechazo sin contenido privado para errores.
- Semgrep estricto con las seis reglas existentes, app/lib: **PASS, salida 0**, 2.306 archivos, cero hallazgos y cero errores.
- Detect-secrets 1.5.0 focalizado en los seis archivos de código/pruebas, configuración original: cero hallazgos. No se cambia escáner, reglas, exclusiones o allowlist ni se considera aprobado el control global pendiente.
- Build completo Next.js 16.4.3, TypeScript y generación de 315 páginas: **PASS, salida 0**. No hubo cambios de código funcional durante la ejecución. Comando `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y placeholders existentes, sin prebuild agregado.
- `git diff --check`: PASS.
- Sin E2E, Playwright, SQL remoto, migraciones, cuentas nuevas, credenciales solicitadas o servicios añadidos.

## Integración, riesgos y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge o promoción a producción. Los controles globales pendientes continúan abiertos; E2E no forma parte de los requisitos.

El callback solo agrega en memoria local y el CSV se construye al terminar todas las lecturas. Si una página o el callback falla, el mapa local se descarta y no hay una descarga parcial ya emitida. La ruta sigue acumulando las filas finales del CSV, como antes; no implementa streaming HTTP. El conjunto de IDs y las claves de contactos siguen consumiendo memoria y no se midió saturación.

Los conteos y páginas no constituyen una instantánea transaccional. El cambio no certifica coherencia frente a todas las escrituras concurrentes. La paginación de empresas/archivo con caps inferiores a 100 en este exportador, y la recuperación de empresas/archivo con caps inferiores a 200 en la pantalla, siguen pendientes. No se certifica todavía integridad de toda la cartera bajo cualquier configuración del Data API.

Inventario previo 39/51. Se añade y cierra localmente la tarea concreta 52: completar evidencias del CSV ante páginas cortas y evitar referencias no observables, conservando su procesamiento incremental y rechazo del límite. Avance local **40/52 = 76,92%**; no equivale a porcentaje de despliegue o certificación productiva. No se cuentan pruebas, diagnóstico o E2E como unidades adicionales.

Rollback: revertir conjuntamente el cambio de ruta y las opciones nuevas del lector compartido. No hay datos o esquema que restaurar.

Continuación: [empresas y archivo de Nara Sales](PERFORMANCE-20261113-NARA-ROSTERS.md).
