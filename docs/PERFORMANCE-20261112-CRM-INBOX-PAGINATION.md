# Rendimiento e integridad: paginación de prospectos

Continúa [CRM-INBOX](PERFORMANCE-20261112-CRM-INBOX.md). Base funcional `80c2ca1`. Main comprobado `689c74a`; #677 conserva `3b95b334` y no modifica este lector. No se copian las RPC o migraciones de paginación de cuentas de ese PR.

## Archivos y problema corregido

`lib/crm-leads-server.ts`: antes una respuesta con menos de 500 filas se interpretaba como final del historial, aunque el Data API aplicase un máximo inferior al solicitado. Esto podía omitir solicitudes y estados personales, mostrar contadores incorrectos y permitir una exportación parcial sin marcarla truncada.

Un lector privado común a los dos historiales solicita conteo exacto solo en la primera página de cada uno. Avanza el offset por las filas realmente recibidas, conserva páginas de hasta 500 y sigue hasta el total contado o el tope existente de 10.000. No necesita una consulta `HEAD` adicional ni repite el conteo en páginas posteriores. Si el total es múltiplo de 500, evita la consulta vacía de terminación.

Se rechazan errores de consulta, conteos ausentes/no válidos, respuestas no matriciales, páginas vacías prematuras, páginas mayores al tamaño solicitado, exceso de filas frente al objetivo, IDs ausentes o repetidos. Se mantiene el mismo error de indisponibilidad para cada historial. La marca de fallo del bloque anterior detiene páginas futuras de la otra cadena, conservando el rechazo conjunto y sin presentar datos parciales como satisfactorios.

Se mantienen la lectura administrativa después de los guardas de personal/sesión de soporte, el filtro `user_id` de los estados, las columnas, el orden `created_at desc, id desc` de solicitudes y el orden por `intake_id` de estados. No se cambian JSX, CSS, permisos, RLS, aislamiento, mutaciones, rate limits, CSV, planes o pagos. La lectura sigue siendo específica de cada invocación, sin caché compartida. La pantalla y la acción sobre pendientes visibles siguen limitadas a 200 objetos de presentación; la exportación puede solicitar hasta 10.000.

La señal conservadora anterior de truncación al alcanzar exactamente 10.000 filas se mantiene, incluso si el conteo indica que no hay más. El exportador existente continúa rechazando esa señal. No se amplía el límite ni se modifica la regla empresarial para exportaciones.

`tests/helpers/loader-query-fixture.mjs` incorpora conteo antes del rango y un máximo simulado del API. `tests/helpers/crm-lead-inbox-fixture.mjs` usa esos datos en memoria y añade `Content-Range` al transporte HTTP simulado cuando el SDK realmente solicita `count=exact`. Registra offsets, proyecciones y el encabezado de conteo, sin registrar credenciales. Los demás consumidores del fixture compartido se vuelven a comprobar.

`tests/crm-lead-inbox-pagination.test.mjs` añade seis casos sobre el lector real y el SDK instalado: máximo del API inferior a 500, conteos y páginas inconsistentes, IDs repetidos, múltiplos exactos, datos vacíos, límites, cinco filtros y estados de otro usuario. `scripts/compare-crm-lead-pagination.mjs` compara tres escenarios con el lector real anterior. Todos los datos son sintéticos y HTTP está simulado.

## Mediciones locales

| Fixture, exportación hasta 10.000 | Peticiones antes → después | Prospectos recuperados antes → después | Resultado |
| --- | --- | --- | --- |
| 12 solicitudes, 9 estados, máximo API 500 | 2 → 2 | 12 → 12 | DTO idéntico |
| 1.000 solicitudes y 1.000 estados, máximo API 500 | 6 → 4 | 1.000 → 1.000 | DTO idéntico; elimina dos páginas vacías |
| 1.201 solicitudes, 901 estados, máximo API 100 | 2 → 23 | 100 → 1.201 | Corrige la omisión de datos |

En el tercer fixture, el lector anterior mostraba 100 pendientes y cero archivadas; el nuevo calcula los 300 pendientes y 301 archivadas del conjunto sintético completo. No son datos o contadores productivos. El lector nuevo solicita exactamente dos conteos iniciales en los tres escenarios.

La corrección de integridad descarga más datos cuando antes se omitían. El conteo exacto añade trabajo SQL y el conjunto de IDs vistos añade memoria temporal acotada por historial. No se midieron latencia SQL, heap, INP, LCP, CLS o velocidad productiva. Menos peticiones en el caso de múltiplos no demuestra menor tiempo total frente al coste de `COUNT(*)`.

Reproducción desde la raíz:

```sh
git show 80c2ca1:lib/crm-leads-server.ts > /tmp/garciloga-crm-inbox-pagination-before.ts
node --experimental-strip-types scripts/compare-crm-lead-pagination.mjs /tmp/garciloga-crm-inbox-pagination-before.ts
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec \
  tests/crm-lead-inbox-pagination.test.mjs tests/crm-lead-inbox-performance.test.mjs \
  tests/crm-request-archive-export.test.mjs tests/crm-lead-notifications.test.mjs \
  tests/employee-reader-performance.test.mjs tests/pocket-prisma-loader-performance.test.mjs \
  tests/training-page-performance.test.mjs
```

## Validaciones permitidas

- **40 casos PASS, cero fallos**, en siete archivos: 22 del CRM y 18 regresiones de los lectores que comparten el fixture. La integración SQL existente del CRM usa PGlite local; no consulta ni modifica producción.
- Comparador: tres escenarios PASS. Los dos conjuntos que ya se recuperaban completos conservan DTO idéntico; el conjunto omitido ahora coincide con los datos sintéticos completos.
- Escaneo focalizado de los cinco archivos de código/pruebas con detect-secrets 1.5.0 y configuración original: cero hallazgos. No se modifica el allowlist ni se da por aprobado el escaneo global pendiente de otros bloques.
- Semgrep estricto sobre app/lib con las seis reglas existentes: **PASS, salida 0**, 2.305 archivos, cero hallazgos y cero errores.
- Build completo de Next.js 16.4.3, TypeScript y generación de 315 páginas: **PASS, salida 0**. Se usó `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes, sin prebuild agregado. No se modificó código funcional durante su ejecución.
- `git diff --check`: PASS.
- Sin E2E, Playwright, credenciales nuevas, servicios externos añadidos, migraciones o SQL remoto.

Se consultó la documentación de rangos de Supabase y la implementación/documentación de conteos del SDK instalado. No se cambia su versión o API. La limitación de conectividad al changelog público documentada en el bloque anterior no se considera una consulta satisfactoria.

## Riesgos, integración y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge o promoción a producción de este bloque. Las validaciones globales pendientes continúan abiertas; E2E está excluido de los requisitos de entrega.

El conteo y las páginas no forman una instantánea transaccional. La validación detecta páginas faltantes, excesos y duplicados, pero no certifica una fotografía consistente frente a todas las escrituras concurrentes. Si el conjunto cambia durante la lectura puede ser necesario reintentar. No se comprobó la configuración productiva de límites del Data API ni el plan/coste del conteo. No se crean índices sin evidencia SQL que los justifique.

El número de lecturas aumenta con un máximo del API pequeño, aunque ambas cadenas conservan un máximo de dos páginas simultáneas por petición y hasta 10.000 filas por historial. No se midió saturación bajo carga. Las peticiones ya iniciadas y sus retries del SDK no se cancelan al fallar la otra cadena. Las escrituras secuenciales de `read_all`, la paginación de otros listados y la auditoría general de Harkat siguen fuera de este bloque.

Inventario previo 34/46. Se añade y cierra localmente la tarea concreta 47: completar los historiales de prospectos y estados con páginas menores a las solicitadas, sin exportación parcial silenciosa y sin páginas vacías innecesarias. Avance local **35/47 = 74,47%**; no equivale a porcentaje de despliegue o certificación productiva. No se cuentan E2E, pruebas o diagnóstico como tareas adicionales.

Rollback: revertir el commit funcional y los cambios de fixtures. No hay datos o esquema que restaurar; la versión anterior conserva la limitación de páginas cortas aquí descrita.

Continuación: [envíos de Nara Desarrollo](PERFORMANCE-20261112-NARA-CAREER-GATE.md).
