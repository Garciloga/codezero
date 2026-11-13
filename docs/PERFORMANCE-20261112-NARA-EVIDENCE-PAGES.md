# Integridad y carga acotada: evidencias de Nara Sales

Continúa [NARA-SALES-LOAD](PERFORMANCE-20261112-NARA-SALES-LOAD.md). Base funcional `8729192`. Main comprobado `689c74a`; #677 conserva `3b95b334` y no modifica estos lectores. No se depende de sus migraciones/RPC de cuentas.

## Archivos y comportamiento

`app/admin/nara-sales/page.tsx`: cada lote de hasta 100 empresas solicitaba sus 5.000 actividades más recientes en una sola respuesta. Si el Data API devolvía menos filas, la pantalla podía omitir la evidencia de un contacto y clasificarlo solo por su correo, aun estando la referencia dentro de las 5.000 previstas.

Ahora pide conteo exacto en la primera página y avanza por las filas realmente recibidas. Conserva la petición inicial de hasta 5.000 y el mismo tope total de 5.000 por lote. Por tanto, no divide artificialmente una respuesta de 5.000 que el servidor sí pueda entregar. Solo lee páginas adicionales cuando el servidor devuelve menos de lo necesario para alcanzar el conjunto acotado. No pretende recuperar un historial completo posterior a ese tope.

Se conserva la prioridad por `created_at desc` y se añade `id desc` como desempate estable, igual al exportador existente. El orden de empates antes no estaba especificado: el nuevo desempate puede elegir otra referencia entre actividades con la misma fecha. No se usa el ID para sustituir la fecha. Se añade únicamente `id` a la proyección, necesario para detectar registros repetidos; no se descarga el registro completo ni se añade ese ID al HTML.

`lib/bounded-offset-rows.ts`: extrae el algoritmo de paginación ya implementado para prospectos, con tamaño de página y máximo configurables, conteo solo al inicio, avance por filas recibidas, comprobación de IDs únicos, respuestas incompletas y conteos inconsistentes. Devuelve la misma señal conservadora de truncación al alcanzar el máximo. Un callback puede propagar el error de la otra cadena antes de iniciar otra página; no cancela transporte ya iniciado. El helper es server-only, no infiere autorización y no tiene caché.

`lib/crm-leads-server.ts` utiliza esa utilidad en lugar de duplicar el algoritmo. Conserva páginas de 500, máximo de 10.000, filtros personales, proyecciones, orden, errores, contadores, objetos visibles y señal de truncación del exportador. La comparación verifica DTO y solicitudes idénticos en tres tamaños/caps, incluido el límite de 10.000. No cambia las mutaciones del CRM.

En Nara Sales se mantienen guardas de propietario y sesión de soporte antes del cliente admin, `source=outbound`, grupos de IDs autorizados, archivo paralelo, clasificación de contactos, filtros, paginación visible y acciones. JSX, CSS, colores, transparencias, animaciones, logos y reglas de contacto no cambian. No se modifica el exportador CSV, su tope de evidencias o sus validaciones, ni se ejecutan proveedores/integraciones. No cambian planes, pagos, permisos, RLS, dependencias o esquema.

`tests/helpers/nara-sales-evidence-fixture.mjs` ejecuta página y SDK reales con HTTP/autorización simulados. Registra proyecciones, filtros, orden, rangos y solicitudes de conteo. Usa datos sintéticos y puede limitar el API, retener páginas o devolver errores. `tests/nara-sales-evidence-pagination.test.mjs` añade ocho casos de evidencia más allá de 1.000, páginas cortas, tope intencional, datos inconsistentes, errores posteriores, desempates, metadata antigua, otros IDs de cuenta, conjunto vacío y detención tras fallo del archivo.

`tests/helpers/nara-sales-page-fixture.mjs` añade IDs sintéticos de actividad para el nuevo lector; `tests/nara-sales-page-performance.test.mjs` comprueba su nueva proyección/rango. `scripts/compare-nara-sales-evidence.mjs` compara cuatro escenarios de evidencias y tres de extracción del lector de prospectos contra los archivos anteriores.

## Mediciones locales

| Evidencias sintéticas de una empresa | Máximo API | Filas antes → después | Consultas totales de página antes → después |
| --- | --- | --- | --- |
| 12 | 1.000 | 12 → 12 | 3 → 3 |
| 1.201 | 1.000 | 1.000 → 1.201 | 3 → 4 |
| 1.201 | 100 | 100 → 1.201 | 3 → 15 |
| 6.000, referencia en la posición 5.000 | 5.000 | 5.000 → 5.000 | 3 → 3 |

Las consultas totales incluyen empresa y archivo. Los dos escenarios donde antes se recuperaba el conjunto previsto conservan HTML idéntico. En los otros dos, la referencia de departamento/fuente y la prioridad sintética se corrigen al recuperar datos omitidos; no son cargos o relaciones comerciales verificados. Una referencia en la posición 5.001 sigue fuera del preview, como antes.

La extracción compartida del CRM conserva DTO y solicitudes exactos en fixtures de 12 prospectos, 1.201 con máximo API 100 y 10.000 con señal de truncación: respectivamente 2, 23 y 21 consultas en ambas versiones. No se cuenta esa extracción como una segunda optimización independiente.

El conteo exacto añade trabajo SQL y la proyección de ID añade bytes. Corregir omisiones requiere más lecturas/datos cuando el API recorta páginas. No se midieron coste de conteo, latencia, memoria heap, INP, LCP o CLS. No se afirma menor latencia o menor transferencia total. El índice `(account_id, created_at desc)` está declarado en una migración existente del repositorio; no se comprobó su instalación ni un plan productivo y no se añade otro índice por inferencia.

```sh
git show 8729192:app/admin/nara-sales/page.tsx > /tmp/nara-evidence-before.tsx
git show 8729192:lib/crm-leads-server.ts > /tmp/crm-pager-before.ts
node --experimental-strip-types scripts/compare-nara-sales-evidence.mjs /tmp/nara-evidence-before.tsx /tmp/crm-pager-before.ts
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec \
  tests/nara-sales-evidence-pagination.test.mjs tests/nara-sales-page-performance.test.mjs \
  tests/crm-lead-inbox-pagination.test.mjs tests/crm-lead-inbox-performance.test.mjs \
  tests/crm-request-archive-export.test.mjs tests/nara-sales-contact-role-suggestions.test.mjs \
  tests/nara-sales-review-queue.test.mjs
```

## Validaciones permitidas

- **47 casos PASS, cero fallos**, en siete archivos, para la versión final que conserva la petición inicial de 5.000. Incluye las regresiones de ambos consumidores del lector compartido, filtros personales, límites, errores, guardas, clasificación y archivo/CSV.
- Comparador: siete escenarios PASS, con igualdad de HTML donde el conjunto ya se recuperaba y corrección de la referencia omitida en los casos truncados. DTO y solicitudes del CRM idénticos en sus tres comparaciones.
- Semgrep estricto final con las seis reglas existentes, app/lib: **PASS, salida 0**, 2.306 archivos, incluido el helper nuevo, cero hallazgos y cero errores.
- Detect-secrets 1.5.0 focalizado en los ocho archivos de código/pruebas: cero hallazgos. No se modifican reglas, escáner, exclusiones o allowlist; los controles globales anteriores no se consideran aprobados.
- Build final Next.js 16.4.3, TypeScript y generación de 315 páginas: **PASS, salida 0**, posterior al ajuste que conserva la petición inicial de 5.000. No hubo cambios de código funcional durante la ejecución final. Comando `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y placeholders existentes, sin prebuild agregado.
- `git diff --check`: PASS.
- Sin E2E, Playwright, cuentas nuevas, credenciales solicitadas, SQL remoto, migraciones o servicios añadidos.

Se consultó la documentación actual de rangos de Supabase y se verificaron las peticiones con el SDK instalado. No se cambia su versión.

## Integración, riesgos y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge o promoción a producción. Siguen pendientes controles globales; E2E está excluido de los requisitos de entrega.

La integridad comprobada corresponde al conjunto acotado de hasta 5.000 actividades por lote con datos estáticos. Los conteos y páginas no son una instantánea transaccional. Se detectan páginas ausentes/excesivas y IDs repetidos, pero no se garantiza consistencia ante todas las escrituras concurrentes. Errores o cambios del conjunto pueden exigir un reintento.

La paginación de empresas/archivo de esta pantalla con caps inferiores a 200 y la integridad de los lectores propios del exportador CSV siguen pendientes. No se certifica cobertura de todas las referencias históricas, coherencia de todo el CSV o rendimiento productivo. Las lecturas se mantienen secuenciales dentro de cada cadena y la marca de error detiene futuras páginas, no peticiones ya iniciadas o retries del SDK. Un cap muy pequeño aumenta llamadas y duración; no se midió saturación.

Inventario previo 38/50. Se añade y cierra localmente la tarea concreta 51: recuperar las evidencias previstas por lote de Nara Sales cuando el Data API recorta respuestas, reutilizando el paginador y conservando el tope y los consumidores existentes. Avance local **39/51 = 76,47%**; no equivale a porcentaje de despliegue o certificación productiva. No se cuentan E2E, pruebas o diagnóstico como unidades adicionales.

Rollback: revertir conjuntamente el cambio de página, el consumidor CRM y el helper extraído. No hay datos o esquema que restaurar; la versión anterior conserva la limitación aquí descrita.

Continuación: [evidencias del CSV de Nara Sales](PERFORMANCE-20261113-NARA-CSV-EVIDENCE.md).
