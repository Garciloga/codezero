# P0 · Bloque 6 · Actividad correcta por cuenta y reintento efectivo

> Informe histórico. Estado consolidado y nombres vigentes de migraciones: [aceptación del #677](P0-CONSOLIDATED-ACCEPTANCE.md).

2026-11-11. Base #683, 3ff1892; main fe45a31 y PR abiertos revisados, sin cambios nuevos de main. Dependiente de la pila #683/#682/#681/#677. Sin merge, despliegue, DDL remoto, servicios nuevos ni acciones comerciales.

## Diagnóstico y cambios

El detalle de cuenta obtenía los cuarenta eventos más recientes **de toda la cartera** y luego filtraba en memoria. Cuarenta notas recientes de otras cuentas ocultaban seguimientos existentes de la cuenta seleccionada. Además, un fallo de la consulta se convertía en lista vacía en el detalle.

- `lib/crm-account-activities.ts`: consulta de lectura por `account_id`, cuarenta eventos como máximo, orden `created_at DESC, id DESC`. Rechaza respuestas con cuentas ajenas y diferencia error (`null`) de vacío (`[]`), incluidos fallos de transporte. Sin caché compartida, JavaScript cliente nuevo ni paquetes. El índice por `(account_id,created_at DESC)` está definido en la migración existente `20261021120000_operations_crm_seats_retention_beta.sql`; no se añade índice/migración ni se afirma su aplicación remota en este bloque.
- `app/admin/crm/page.tsx`: inicia la consulta solo tras resolver una selección existente mediante la RPC de cuentas del padre; no usa directamente el parámetro de URL para leer actividad. Esa dependencia corre en paralelo con otras fuentes. La vista Actividad conserva su feed global previo. El detalle muestra sus eventos, un vacío real o «Actividad no disponible» con reintento. Autorización de operaciones y rechazo de soporte siguen antes del cliente privilegiado.
- La primera prueba de navegador detectó un defecto real del enlace de recuperación inicialmente implementado: misma URL y fragmento no generaban petición nueva. Se corrigió añadiendo `reintento_actividad`, contador acotado, al enlace, preservando cuenta/filtros/fragmento. Es navegación de lectura, sin mutaciones ni privilegios. Cada fallo genera un destino distinto; no precisa doble clic.
- `tests/harkat-account-activities.test.mjs`: cliente Supabase real con fetch simulado, verifica filtro/orden/límite/GET; vacío, HTTP/transport error, respuesta ajena y nueva lectura tras fallo. No hace llamadas reales a Supabase. El SDK puede reintentar lecturas fallidas internamente; no se afirma un único intento HTTP bajo errores.
- `tests/harkat-overview-page.test.mjs`: página real con SQL de selección real y actividad local, cuenta archivada fuera del filtro activo, owner/admin, inexistente/inválida/no seleccionada sin consulta, soporte/no autorizado sin cliente, errores/vacío y cambio de URL de reintento. Navegador ampliado con fallo controlado y recuperación con un clic.

## Evidencia y pruebas

[block6-account-activity-metrics.json](block6-account-activity-metrics.json): 84 eventos sintéticos (cuatro antiguos propios, ochenta recientes de otra cuenta), PGlite local, calentamiento + cinco muestras, sin red/throttling y con ejecutor compartido. La consulta anterior trae cuarenta eventos ajenos y muestra cero propios; la nueva trae y muestra los cuatro propios. JSON de actividad: **6.996 → 729 bytes** en esta fixture, una consulta lógica en ambos caminos. No se extrapola esa reducción a cuentas con cuarenta eventos propios.

Medianas locales **9,8 → 12,1 ms**: no se demuestra mejora de latencia SQL en este ejecutor compartido. Las cifras y EXPLAIN quedan en el JSON; no son TTFB, INP ni LCP. En esta tabla pequeña el optimizador elige lectura secuencial más ordenación: no se presenta como prueba de uso del índice ni garantía de menor latencia DB. Deben medirse planes/volúmenes reales. La mejora demostrada principal es exactitud del detalle y evitar traer eventos ajenos.

- PASS: cliente Supabase real con fetch simulado (una prueba), filtro/orden/límite/GET, errores/vacío/respuesta ajena y lectura nueva tras fallo.
- PASS: cinco pruebas de render de la página real con SQL real y autenticación simulada, incluido el caso de cuatro eventos propios ocultos por el feed global y reintentos con destinos distintos. Benchmark ejecutado y guardado durante esa prueba. Browser opcional omitido en esta ejecución y ejecutado aparte.
- PASS: Chromium, escritorio/Pixel 7 emulado × claro/oscuro, 4/4 combinaciones. Reproduce fallo controlado en detalle; un clic en reintento cambia destino, vuelve a solicitar y muestra cuatro eventos propios, sin ajenos. Primer intento de navegador FAIL por enlace sin navegación descrito arriba; corrección y repetición PASS.
- PASS: 24 regresiones CRM directas y veinte pruebas estáticas Talent; sintaxis del bootstrap Talent validada sin ejecutarlo ni crear fixtures remotas.
- PASS: typecheck independiente y build Next completo sobre fuente final, exit 0: compilación, tipos y generación de páginas. Primer build interrumpido antes del arreglo de reintento; no se cuenta como aprobado. No hubo cambios de aplicación durante el build final; después solo se completó este informe. Build con placeholders CI y `--ignore-scripts`, sin prebuild integral ni `npm test` global.
- CI en código 7788075: workflow Talent [42958902450](https://github.com/Garciloga/codezero/actions/runs/42958902450) FAIL. Job «Static contract and TypeScript» FAIL, sin pasos disponibles; E2E autenticado SKIPPED. Logs del job 130320486078 devuelven 404 BlobNotFound; causa sin determinar. Commit statuses vacío no acredita aprobación remota. Los checks estáticos correspondientes pasan localmente; no se relanzan workflows ni se espera indefinidamente a Actions.

Comandos reproducibles:

```sh
node tests/harkat-account-activities.test.mjs
node --experimental-strip-types tests/harkat-overview-page.test.mjs
HARKAT_ACCOUNT_ACTIVITY_METRICS_OUT=docs/performance/block6-account-activity-metrics.json node --experimental-strip-types tests/harkat-overview-page.test.mjs
HARKAT_OVERVIEW_BROWSER=1 node --experimental-strip-types --test --test-name-pattern=desktop/mobile tests/harkat-overview-page.test.mjs
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
```

Navegador: HTML de la página con Next Link/autenticación simulados, SQL local y CSS existente; escritorio y Pixel 7 emulado, preferencias claro/oscuro. No demuestra hidratación Next, autenticación real, Android físico ni toda la apariencia. Build con placeholders Supabase de CI, heap 6 GB y `--ignore-scripts`; no equivale al prebuild integral ni a `npm test` global.

## Riesgos, pendientes y rollback

La vista global Actividad sigue limitada a cuarenta eventos recientes. El detalle también presenta hasta cuarenta **de la cuenta**, sin paginar aquí su historial completo. No se modifican historial, marcas horarias, auditoría, formularios de escritura, permisos, RLS, preferencias ni acceso Pocket. Las consultas auxiliares de Resumen/Servicios y organizaciones fuera de Empresas mantienen sus límites anteriores.

Pendientes: QA autenticada multirol/multiempresa, E2E de Next y reintento bajo hidratación real, objetivos INP ≤ 200 ms/LCP ≤ 2,5 s, planes reales de consultas y migraciones pendientes del padre en el entorno autorizado. Sin esas pruebas no se declara completado el módulo ni desplegado. No se introduce migración nueva.

Rollback: revertir este bloque al padre #683. Recupera la limitación anterior del feed global en detalle y el mensaje de vacío ante fallo; no hay datos, permisos o migraciones que restaurar. El contador de URL no requiere limpieza de datos.

Avance del bloque: 7/8 criterios locales (87,5%) al completar diagnóstico, selección acotada, errores, reintento, integración autorizada, pruebas locales y evidencia/rollback; falta aceptación QA real. Aceptación integral auditada: Fase 1 0/8 (0%), programa 0/30 (0%). No mide madurez del producto ni niega las mejoras de los bloques implementados.
