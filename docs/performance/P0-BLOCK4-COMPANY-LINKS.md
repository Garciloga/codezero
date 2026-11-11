# P0 · Bloque 4 · Oportunidades vinculadas en Empresas

> Informe histórico. Estado consolidado y nombres vigentes de migraciones: [aceptación del #677](P0-CONSOLIDATED-ACCEPTANCE.md).

2026-11-11. Rama incremental sobre #681 (b59e5f4), dependiente de #677; independiente del bloque offline #679. Sin merge, despliegue, DDL remoto, servicios nuevos ni acciones comerciales.

## Diagnóstico

Se inspeccionó main fe45a31, incluyendo #680 (regresiones de navegación de un toque) y #678. Sus archivos no solapan este cambio. Se consultaron PR abiertos y migraciones reales del repositorio: `crm_accounts` ya tenía índice por organización, pero sin el orden de selección usado en Empresas. Una comprobación local `git merge-tree --write-tree origin/main 4e9257b` no encontró conflictos textuales en el padre #677; no fusiona ramas ni certifica integración funcional con main.

Empresas descargaba cuentas y archivos por lotes de 250, con límite explícito de 20.000, aunque solo utilizaba `rows.find(r => r.organization_id === o.id)` por compañía. El orden era `updated_at DESC, id DESC`. Los archivados participaban de ese vínculo; excluirlos cambiaría el producto. Los archivos se descargaban sin utilizarse en esta tabla.

## Cambios

- `supabase/migrations/20261111033436_harkat_company_deals.sql`: índice parcial `(organization_id, updated_at DESC, id DESC)` y RPC `crm_company_deals(uuid[])`. Consulta lateral del primer vínculo para cada ID distinto recibido, devuelve solo ID, nombre y organización; mantiene archivados y cualquier etapa. SECURITY INVOKER, STABLE, search_path fijado, EXECUTE exclusivo service_role. Sin escrituras de datos, políticas ni nuevos permisos sobre tablas.
- `lib/crm-company-deals.ts`: omite RPC si no hay compañías, deduplica IDs, valida filas y organizaciones de respuesta y rechaza errores explícitamente. Map por respuesta; sin caché compartida.
- `app/admin/crm/page.tsx`: conserva autorización de operaciones y exclusión de soporte antes del cliente privilegiado. Consulta vínculos solo en Empresas y solo para compañías obtenidas en esta petición. Elimina los dos últimos lectores completos de cartera/archivos y su límite de 20.000; usa Map para seleccionar vínculo. No cambia CSS, preferencias, contrato, suscripción ni acceso Pocket.
- `tests/harkat-company-deals.test.mjs`: SQL real/paridad, archivos, empates, compañías sin vínculo, IDs duplicados/nulos, selección por organización, cartera con más de 20.000 cuentas ajenas y denegación anon/authenticated. Benchmark opcional y plan representativo.
- `tests/harkat-overview-page.test.mjs`: extiende el render real con SQL real a Empresas, owner/admin simulados, sesión no autorizada/soporte, RPC ausente, cartera vacía y navegación HTML. `tests/harkat-full-portfolio-pagination.test.mjs` deja de exigir los lectores eliminados y verifica los orígenes acotados.

## Evidencia y validación

Métricas y EXPLAIN reproducibles en [block4-company-metrics.json](block4-company-metrics.json). PGlite, 2.362 cuentas sintéticas, 100 compañías vinculadas, sin contactos; calentamiento y cinco muestras. Comparación con el camino del padre #681. La mejora de carga de cartera es 12 → 1 consultas y 987.270 → 12.501 bytes (100 vínculos). No incluye consultas de compañías, contratos o Talent, autenticación, red, render ni hidratación. Las medianas son locales y se registran en el JSON; no son TTFB ni Web Vitals.

- PASS: dos pruebas funcionales de SQL/helper, incluida cartera superior a 20.000 cuentas; benchmark ejecutado por separado. Valida también respuestas malformadas, organizaciones ajenas y ausencia de caché entre llamadas.
- PASS: tres pruebas de render de página real/SQL con autenticación simulada. Incluye Empresas, vínculos archivados, contrato, owner/admin, soporte/no autorizado, cartera vacía y RPC fallida.
- PASS: 24 pruebas en seis archivos de regresión CRM ejecutados directamente con Node, sin sustituir sus pruebas por el resultado de un wrapper de procesos.
- PASS: typecheck independiente sobre el código final y build Next completo (exit 0: compilación, tipos y generación de páginas), con heap de 6 GB y variables Supabase ficticias de CI. Se ejecutó con `npm run build --ignore-scripts`; no ejecuta el prebuild integral. La aplicación permaneció sin modificaciones durante el build; después solo se corrigió el selector de prueba y se completó este informe.
- PASS: navegador ampliado, escritorio/Pixel 7 emulado × claro/oscuro, abre Empresas y comprueba visibilidad/texto del contrato y destino de la oportunidad archivada. Primer intento ampliado FAIL en móvil: selector de nombre accesible exacto omitía el rótulo responsive «Contrato» añadido por CSS. Se corrigió el selector de prueba a la celda con `data-label`, conservando las comprobaciones de texto y visibilidad; repetición 4/4 PASS. Sin cambios de CSS de producto.
- CI remoto en código 72dc793: workflow Talent [42954610538](https://github.com/Garciloga/codezero/actions/runs/42954610538) FAIL. Job «Static contract and TypeScript» FAIL, pasos no disponibles; viaje real SKIPPED. Logs del job 130306638041 devuelven 404 BlobNotFound; causa no determinada. Consulta de commit statuses vacía no acredita aprobación. No se relanzaron workflows ni se esperó indefinidamente a Actions.
- Pendiente: QA real e INP/LCP. No se ejecuta una suite global `npm test` ni se trata `--ignore-scripts` como ejecución del prebuild integral.

Medianas observadas: 1.276,1 → 8,1 ms en el ejecutor compartido con build/pruebas concurrentes, sin aislamiento de recursos. Se explicita esta carga en el JSON; las cifras más estables para comparar son cantidad de consultas y volumen de datos. El EXPLAIN representativo de un solo vínculo utiliza `crm_accounts_company_latest_idx`, 0,249 ms local; no mide la RPC completa ni garantiza el plan de producción.

Comandos:

```sh
node --experimental-strip-types tests/harkat-company-deals.test.mjs
HARKAT_COMPANY_METRICS_OUT=docs/performance/block4-company-metrics.json node --experimental-strip-types --test --test-name-pattern='record synthetic' tests/harkat-company-deals.test.mjs
node --experimental-strip-types tests/harkat-overview-page.test.mjs
HARKAT_OVERVIEW_BROWSER=1 node --experimental-strip-types --test --test-name-pattern=desktop/mobile tests/harkat-overview-page.test.mjs
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
```

El navegador sirve el HTML de la página real con Next Link/autenticación simulados y SQL local. Preferencias claro/oscuro y Pixel 7 emulado no equivalen a certificar hidratación Next, Android físico ni la apariencia integral.

## Pendientes y rollback

La consulta de organizaciones y las consultas auxiliares mantienen sus límites previos. Este bloque no añade paginación de compañías ni acredita que organizaciones/contratos estén completos más allá del máximo del Data API. Elimina el límite del lector de cuentas para buscar vínculos, no todos los límites del producto. El índice adicional consume espacio y trabajo en escrituras; CREATE INDEX estándar puede bloquear escrituras mientras se construye: validar volumen/ventana de aplicación antes de la liberación autorizada. No se retiró el índice previo por organización para evitar cambios ajenos a este flujo.

Falta QA autenticada, aplicar/verificar las migraciones de la pila en el entorno autorizado, E2E de Next completo y mediciones INP ≤ 200 ms/LCP ≤ 2,5 s. RPC ausente provoca el error recuperable del padre, sin fabricar vínculos vacíos. No se declara operativo en producción.

Rollback: revertir primero el código de este bloque a #681. Luego, sin consumidores, retirar `crm_company_deals(uuid[])` y `crm_accounts_company_latest_idx`. No hay datos ni RLS que restaurar. Eliminar únicamente la función con el código nuevo activo rompe Empresas.

Avance del bloque: 7/8 criterios locales (87,5%) tras completar diagnóstico, paridad SQL, consulta acotada, autorización/errores, integración, pruebas locales y evidencia/rollback; falta aceptación en QA autenticada. Aceptación integral de esta auditoría: Fase 1 0/8 (0%), programa 0/30 (0%); no mide madurez del producto ni niega el código implementado en los cuatro bloques.
