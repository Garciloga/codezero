# Rendimiento: bandeja de prospectos de Harkat

Continúa [HISTORICAL-FINGERPRINTS](PERFORMANCE-20261112-HISTORICAL-FINGERPRINTS.md). Base funcional `8e16662`. Main comprobado `689c74a`; #677 conserva `3b95b334` y no modifica el lector, la página o las rutas de esta bandeja. No se copia ni se depende de sus migraciones/RPC de paginación de cuentas.

## Archivos y comportamiento

`lib/crm-leads-server.ts`: `loadLeadInbox` leía primero todas las páginas de solicitudes y después todos los estados personales. Ahora ejecuta esas dos cadenas independientes en paralelo. Cada cadena mantiene páginas secuenciales de 500 filas y su límite de 10.000. No crea una petición por registro ni lanza todas las páginas a la vez. El total de consultas, las columnas, los filtros, el orden y los límites permanecen idénticos.

Antes se decoraban hasta 10.000 solicitudes con su estado y después se descartaban las no visibles. Ahora una pasada calcula los mismos contadores y selecciona referencias a las filas; se crean objetos de presentación solo para la porción solicitada. La pantalla y la acción de marcar pendientes visibles mantienen su máximo de 200. La exportación mantiene su máximo de 10.000, todos los campos, sus filtros y la señal de truncación que impide una descarga incompleta. Se conserva incluso la semántica de `slice` para límites fraccionarios, negativos, cero o no finitos.

Si una cadena falla, el conjunto se rechaza y una marca local impide iniciar más páginas de la otra cadena una vez observado el fallo. Las peticiones que ya estaban en vuelo pueden terminar; no se introduce cancelación de transporte o cambio del retry del SDK. No se presenta un resultado parcial como exitoso.

No se modifican JSX, CSS, imágenes, animaciones, rutas, mutaciones, clientes Supabase o reglas de acceso. Los guardas de personal autorizado y de sesión de soporte continúan ejecutándose antes del lector; la lectura administrativa existente conserva el estado filtrado por el usuario del personal. No se añade caché compartida, exposición de datos a otros usuarios, SQL, índices o dependencias.

`tests/helpers/crm-lead-inbox-fixture.mjs`: carga la función real con un transporte en memoria para instrumentar esperas y objetos creados; un segundo transporte usa el SDK real de Supabase y simula únicamente HTTP. Los fixtures contienen datos sintéticos. Las barreras del scheduler agrupan lecturas concurrentes sin depender de milisegundos.

`tests/crm-lead-inbox-performance.test.mjs`: ocho casos nuevos comprueban la concurrencia y secuencia de páginas; los cinco filtros y contadores completos; separación de estados entre dos usuarios concurrentes; entradas vacías; límites de visualización; truncación de cualquiera de los historiales; y errores iniciales o posteriores. Una página retenida de cualquiera de los historiales comprueba que el fallo del otro rechaza el conjunto y que liberar la petición pendiente no inicia páginas adicionales. El SDK real confirma peticiones GET, proyecciones, orden estable, rangos y filtro `user_id`.

`scripts/compare-crm-lead-inbox.mjs`: ejecuta el lector anterior y el actual sobre ocho escenarios. Compara el DTO completo y el conjunto exacto de consultas. No usa navegador, servidor productivo o credenciales reales.

## Mediciones locales reproducibles

| Escenario sintético | Consultas antes/después | Rondas antes → después | Objetos decorados antes → después |
| --- | --- | --- | --- |
| Vacío | 2 / 2 | 2 → 1 | 0 → 0 |
| 1.201 solicitudes, 901 estados, cada uno de cinco filtros, máximo 200 | 5 / 5 | 5 → 3 | 1.201 → 200 |
| Los mismos datos, exportación completa | 5 / 5 | 5 → 3 | 1.201 → 1.201 |
| Ambos historiales por encima de 10.000, máximo visible 200 | 40 / 40 | 40 → 20 | 10.000 → 200 |

Los ocho escenarios conservan salida y consultas idénticas. La instrumentación cuenta operaciones de propagación de propiedades de las filas; no mide memoria heap, trabajo del navegador, bytes transferidos o latencia. Los datos descargados desde Supabase no disminuyen en este bloque. No se midieron INP, LCP, CLS ni velocidad productiva y no se dan por alcanzados sus objetivos.

Reproducción desde la raíz:

```sh
git show 8e16662:lib/crm-leads-server.ts > /tmp/garciloga-crm-leads-before.ts
node --experimental-strip-types scripts/compare-crm-lead-inbox.mjs /tmp/garciloga-crm-leads-before.ts
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec \
  tests/crm-lead-inbox-performance.test.mjs \
  tests/crm-request-archive-export.test.mjs \
  tests/crm-lead-notifications.test.mjs
```

## Validaciones permitidas

- **16 casos PASS, cero fallos**, en tres archivos, repetidos después de añadir la detención de páginas tras un error: los ocho casos nuevos y los existentes de captura comercial, deduplicación, avisos, estados personales, archivo, exportación CSV y permisos. La integración SQL existente usa PGlite local y no afecta producción.
- Comparador: ocho escenarios PASS, mismo DTO y consultas en todos.
- Semgrep estricto final con las seis reglas existentes sobre app/lib: PASS en 2.305 archivos, cero hallazgos y cero errores, repetido tras añadir la detención de páginas.
- Detect-secrets 1.5.0 focalizado en los cuatro archivos de código/pruebas: cero hallazgos con los detectores y exclusiones originales. El escaneo global pendiente de bloques anteriores no se considera aprobado; no se cambia ninguna excepción en este bloque.
- Build final de Next.js 16.4.3, TypeScript y generación de 315 páginas: **PASS, salida 0**, después de añadir la detención de páginas tras errores. Se usó `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes, sin prebuild agregado. El build previo también pasó, pero la evidencia final corresponde al código completo de este bloque.
- `git diff --check`: PASS.
- Sin E2E, Playwright, cuentas nuevas, secretos solicitados, migraciones remotas o servicios contratados.

Se consultó la documentación actual de `range` mediante la conexión Supabase. El changelog público no pudo descargarse por la conectividad del entorno; no se introduce una API de Supabase nueva ni se cambia su versión. La serialización efectiva de las consultas existentes se comprobó con el SDK instalado.

## Estado, riesgos y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge ni despliegue de este bloque. Los controles de integración globales siguen pendientes, independientemente de la exclusión explícita de E2E.

Riesgo: hasta dos páginas pueden estar en vuelo por petición en lugar de una. No se midió saturación bajo concurrencia productiva. Las lecturas siguen sin una transacción que garantice una instantánea entre páginas o entre ambos historiales; ya era así antes. Un error de cualquiera de las cadenas rechaza el conjunto y detiene las páginas futuras de la otra una vez observado. Las peticiones ya iniciadas y sus retries del SDK no se cancelan. No se ofrece un resumen parcial como exitoso.

Los límites existentes se conservan, incluida la señal conservadora de truncación al alcanzar exactamente 10.000 filas. No se resuelve aquí una configuración de Data API inferior a 500 filas, ni las escrituras secuenciales de la acción `read_all`, ni la paginación/virtualización general del CRM. Esta tarea no completa la auditoría del módulo Harkat.

Inventario previo 33/45. Se añade y cierra localmente la tarea concreta 46: eliminar la espera serial entre historiales independientes y los DTO descartados de la bandeja de prospectos, con detención de páginas futuras tras errores. Avance local **34/46 = 73,91%**. No equivale a porcentaje de despliegue o certificación productiva. No se añaden unidades por las pruebas, el diagnóstico o E2E.

Rollback: revertir el commit funcional. No hay esquema, datos o configuración de servicios que restaurar.

Continuación: [paginación completa de prospectos con límites menores del API](PERFORMANCE-20261112-CRM-INBOX-PAGINATION.md).
