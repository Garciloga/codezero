# P0 · Bloque 5 · Empresas paginadas y servicios acotados

> Informe histórico. Estado consolidado y nombres vigentes de migraciones: [aceptación del #677](P0-CONSOLIDATED-ACCEPTANCE.md).

2026-11-11. Rama sobre #682, e56ff4b; depende de #681 y #677. main fe45a31 y los PR recientes/abiertos se revisaron antes de implementar. No hay cambios nuevos de main respecto al análisis anterior. Sin merge, despliegue, DDL remoto, servicios nuevos ni acciones comerciales.

## Diagnóstico e implementación

Aunque #682 dejó de descargar toda la cartera, Empresas aún consultaba organizaciones, contratos y Talent sin paginación explícita. Un máximo del Data API puede ocultar compañías y servicios; renderizar todo también aumenta HTML y búsquedas en memoria. Las claves primarias de `organization_contracts.organization_id` y `talent_subscriptions.organization_id` permiten limitar cada tabla a una fila por compañía de la página.

- `supabase/migrations/20261111034928_harkat_company_page.sql`: RPC de lectura `crm_company_page(bigint)`, conteo exacto y cincuenta organizaciones por página, sin límite total artificial. Mantiene el orden nativo por nombre y añade ID para estabilizar empates, incluye activas/inactivas y ajusta páginas fuera de rango. SECURITY INVOKER/STABLE, search_path fijo, EXECUTE exclusivo service_role. Índice `(name,id)`; no cambios de datos, RLS ni permisos sobre tablas.
- `lib/crm-company-page.ts`: validación de resultado y página, errores explícitos, sin caché compartida. Contratos/Talent con `.in(organization_id, idsDeLaPagina)`; si Talent está apagado no lo consulta y no presenta columna. Página vacía no consulta servicios. Errores de servicios abortan con recuperación mediante el error boundary heredado, evitando mostrar «Sin contrato» como si la consulta hubiera funcionado.
- `app/admin/crm/page.tsx`: Empresas usa esa página en lugar de la consulta global; oportunidades y servicios se cargan en paralelo solo para sus IDs. Navegación Anterior/Siguiente y estado accesible «Mostrando… de…», parámetro `empresas_pagina`. Autorización de operaciones y exclusión de soporte siguen antes de crear cliente privilegiado. Conserva CSS, marca, estados activo/inactivo, contratos y vínculos archivados.
- `tests/harkat-company-page.test.mjs`: SQL real, más de mil empresas, todos los IDs/páginas, nombres repetidos/acentos, conteo, clamp/extremos, vacío, grants denegados a anon/authenticated, errores del loader y servicios filtrados/Talent apagado.
- `tests/harkat-overview-page.test.mjs`: página real con SQL y sesión simulada, última empresa de 1.203 con contrato/Talent y oportunidad archivada, errores, roles y consultas acotadas; fixture de navegación ampliada a segunda página de Empresas.

## Evidencia

[block5-company-page-metrics.json](block5-company-page-metrics.json): PGlite, 1.203 compañías sintéticas, máximo Data API **simulado** de 1.000, una ejecución de calentamiento y cinco muestras, sin red ni throttling; ejecutor compartido, tiempos sin aislamiento. No se ha comprobado el máximo configurado en producción.

| Lectura de organizaciones | Camino anterior simulado | Primera página nueva |
| --- | ---: | ---: |
| Filas devueltas | 1.000 | 50 |
| Compañías alcanzables | 1.000 | 1.203 en 25 páginas |
| JSON | 117.936 bytes | 5.948 bytes, incluye total/página |
| Mediana local | 19,1 ms | 2,4 ms |

La prueba funcional recorre las 25 páginas sin omisiones ni duplicados. Servicios y oportunidades quedan acotados a cincuenta IDs como máximo en Empresas. No se afirma una reducción del número total de consultas en este bloque: cambia su volumen y completitud. Las métricas excluyen autenticación, transporte, servicios, oportunidades, render e hidratación. No acreditan INP, LCP, CLS ni TTFB.

EXPLAIN representativo de la primera página usa `organizations_crm_page_idx`, 0,913 ms en la fixture. No mide el conteo/RPC completo ni garantiza el plan productivo.

## Validación

- PASS: dos pruebas funcionales SQL/helper sobre la fuente final; benchmark opcional ejecutado por separado con evidencia JSON. Incluye validación de metadatos incompletos, servicios no disponibles, respuesta ajena, Talent apagado y ausencia de caché.
- PASS: cuatro pruebas de render real con SQL real y autenticación simulada. Se verifican la empresa 1.203, Talent encendido/apagado, archivos, autorización antes del cliente privilegiado y errores de RPC/servicios.
- PASS: 24 regresiones CRM en seis archivos ejecutados directamente con Node.
- PASS: navegador Chromium escritorio/Pixel 7 emulado × claro/oscuro, 4/4 combinaciones; navegación Resumen/Pipeline/Actividad/Empresas y segunda página de Empresas, con contrato, Talent y oportunidad correctos.
- PASS: typecheck independiente final. Typecheck inicial FAIL por dos parámetros implícitos `any` del validador: corregidos con guardia de `unknown` y tipo explícito. El primer build se interrumpió al detectar ese fallo para repetirlo sobre la fuente corregida; no se cuenta como aprobado.
- PASS: build Next completo final, exit 0: compilación, tipos y generación de páginas. El código de aplicación permaneció fijo durante ese build; después solo se completó este informe. Se usaron placeholders CI y `--ignore-scripts`, sin prebuild integral ni `npm test` global.
- CI del código 7b34046: workflow Talent [42956047955](https://github.com/Garciloga/codezero/actions/runs/42956047955) FAIL, job «Static contract and TypeScript» sin pasos disponibles; recorrido autenticado SKIPPED. Logs del job 130311285210 devuelven 404 BlobNotFound; causa sin determinar. Commit statuses vacío no acredita CI aprobada. No se relanzan workflows ni se espera indefinidamente a Actions.
- PASS local de los comandos estáticos pertinentes de ese workflow: `node --check scripts/qa/talent-employer-e2e-bootstrap.mjs` y veinte pruebas de `talent-employer-first`, `talent-employer-evidence-billing`, `talent-employer-360`, ejecutadas directamente. Con el typecheck aprobado no se reproduce localmente el fallo remoto; no se infiere su causa ni se declara reparada Actions. No se ejecutó el bootstrap ni se provisionaron fixtures remotas.

Comandos reproducibles:

```sh
node --experimental-strip-types tests/harkat-company-page.test.mjs
HARKAT_COMPANY_PAGE_METRICS_OUT=docs/performance/block5-company-page-metrics.json node --experimental-strip-types --test --test-name-pattern='record synthetic' tests/harkat-company-page.test.mjs
node --experimental-strip-types tests/harkat-overview-page.test.mjs
HARKAT_OVERVIEW_BROWSER=1 node --experimental-strip-types --test --test-name-pattern=desktop/mobile tests/harkat-overview-page.test.mjs
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
```

El navegador usa HTML de la página real con enlaces Next y autenticación simulados, SQL local y CSS existente: escritorio/Pixel 7 emulado × preferencias claro/oscuro. No verifica hidratación Next, autenticación real, Android físico ni toda la apariencia. El build se ejecuta con placeholders Supabase CI, heap 6 GB y `--ignore-scripts`; no equivale a ejecutar el prebuild integral ni `npm test` global.

## Riesgos, pendientes y rollback

Solo Empresas usa esta paginación. Las consultas de organizaciones y servicios en otras vistas mantienen su comportamiento/límites previos. No se cambian sus KPIs ni se certifica completitud global de Harkat. OFFSET puede encarecer páginas muy profundas; medir volúmenes reales antes de plantear cursores. Las páginas de peticiones distintas pueden cambiar si se crean/eliminan empresas concurrentemente; cada RPC usa un snapshot coherente, sin prometer snapshot entre navegaciones.

El índice añade espacio y trabajo en escrituras; CREATE INDEX estándar puede bloquear escrituras durante su construcción. Validar tamaño/ventana antes de cualquier liberación aprobada. Debe aplicarse/verificarse la migración antes de activar este código; RPC ausente falla visiblemente. Ninguna migración de este bloque se aplicó a QA o producción.

Pendientes: diagnóstico/resolución del fallo CI remoto, QA autenticada multirol/multiempresa, E2E Next, Android real y objetivos INP ≤ 200 ms/LCP ≤ 2,5 s con condiciones y evidencia reales. No se declara función desplegada, terminada ni certificada.

Rollback: revertir primero el código de este bloque al padre #682 (restaura la consulta global anterior con su limitación). Después, sin consumidores, retirar `crm_company_page(bigint)` y `organizations_crm_page_idx`. No hay datos ni políticas que restaurar; retirar solo la función con el código nuevo activo rompe Empresas.

Avance del bloque: 7/8 criterios locales (87,5%) tras diagnóstico, SQL completo, servicios acotados, autorización/errores, integración, pruebas y evidencia/rollback; falta aceptación QA real. Aceptación integral de auditoría: Fase 1 0/8 (0%), programa 0/30 (0%). Mide objetivos completos verificados de extremo a extremo, no madurez del producto ni ausencia de mejoras implementadas.
