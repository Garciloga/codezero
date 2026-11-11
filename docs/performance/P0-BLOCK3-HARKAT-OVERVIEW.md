# P0 · Bloque 3 · Harkat resumen, pipeline y actividad

> Informe histórico. Estado consolidado y nombres vigentes de migraciones: [aceptación del #677](P0-CONSOLIDATED-ACCEPTANCE.md).

Fecha: 2026-11-11. Sin despliegue, merge, DDL remoto, envío comercial ni servicios nuevos.

## Diagnóstico y alcance

Se analizó `main` c2f8647 (incluye PR #678 de navegación/tema; sin solapamiento con estos archivos). Este bloque parte de #677, commit 4e9257b, y depende de su migración de cuentas. Es independiente del bloque de registro offline #679. Antes de integrar deberá reconciliarse la pila con el main vigente.

Después de #677, Resumen, Pipeline y Actividad todavía descargaban cuentas y archivos en lotes secuenciales de 250 y calculaban agregados en Node. La vista Empresas conserva ese camino y su límite explícito de 20.000; queda pendiente. El tablero solo mostraba 12 tarjetas por etapa aunque descargaba todas. Actividad renderizaba todas las tareas.

## Implementación

- `supabase/migrations/20261111025405_harkat_workspace_overview.sql`: RPC de lectura `crm_workspace_overview`, SECURITY INVOKER, ejecución exclusiva service_role, sin cambios de RLS o permisos de tablas. Agregados de toda la cartera activa; resumen con seis tareas; pipeline con hasta doce tarjetas por etapa; actividad paginada de cincuenta en cincuenta sin límite total artificial. Índice parcial para seguimientos. Fechas UTC, desempate a milisegundos y redondeo IEEE conservan los resultados de las funciones JS existentes, incluidos sus bordes.
- `lib/crm-overview.ts`: carga sin caché compartida, validación del resultado y error explícito si falta la RPC. Nombres de cuentas referenciadas por alertas/actividad mediante consulta acotada, incluidos archivados.
- `app/admin/crm/page.tsx`: conserva autorización previa a crear el cliente privilegiado, exclusión de sesiones de soporte, estilos y rutas. Las tres vistas dejan de leer toda la cartera; Pipeline también elimina la consulta de organizaciones. Actividad incorpora navegación accesible, rango mostrado y total global de vencidas.
- Pruebas SQL, render de la página real y fixture de navegador en `tests/harkat-workspace-overview.test.mjs`, `tests/harkat-overview-page.test.mjs`, `tests/helpers/harkat-overview-fixture.mjs`. Dos regresiones existentes adaptan sus expectativas al nuevo origen de datos.

## Evidencia de rendimiento

Datos reproducibles en [block3-overview-metrics.json](block3-overview-metrics.json): PGlite local, 2.362 cuentas sintéticas sin contactos, una ejecución de calentamiento y cinco muestras, reloj fijo, sin red ni throttling. Comparación contra el camino de lotes del padre #677, no contra producción ni contra la carga original con contactos.

| Cartera de Resumen | Antes | Después |
| --- | ---: | ---: |
| Consultas de cartera | 12 | 1 |
| JSON de cartera | 906.962 bytes | 1.901 bytes |
| Mediana local | 298,4 ms | 27,4 ms |

Pipeline: mediana 38,0 ms, una RPC, máximo 132 tarjetas. Actividad: mediana 29,6 ms, una RPC, cincuenta tareas por página. Estas cifras excluyen autenticación, otras consultas, transporte e hidratación. No demuestran TTFB, LCP, INP ni CLS reales.

[block3-task-plan.json](block3-task-plan.json) registra EXPLAIN ANALYZE de la selección representativa de seis seguimientos: utiliza el índice nuevo y el índice de archivos; 0,626 ms en esta fixture. No es el tiempo completo de la RPC ni una garantía del plan de producción.

## Verificación y límites

- PASS: SQL real en PGlite contra las funciones JS existentes; cartera superior a 20.000, todas las páginas, archivos, UTC, fechas infinitas, empates submilisegundo, fracciones monetarias y permisos de ejecución anon/authenticated denegados. Dos pruebas funcionales; benchmark opcional ejecutado por separado y evidencia guardada.
- PASS: render de la página real con SQL real y autenticación simulada; consultas acotadas, referencias archivadas, autorización antes del cliente privilegiado, fallo de RPC sin fabricar indicadores en cero.
- PASS: Chromium, escritorio y Pixel 7 emulado, preferencias claro/oscuro: Resumen → Pipeline → Actividad → segunda página con totales conservados. Se sirve HTML de la página con enlaces Next simulados; no verifica hidratación Next, autenticación real, Android físico ni toda la apariencia. Un primer intento falló por charset ausente en el servidor de la fixture; se corrigió UTF-8 y pasó, sin cambio de CSS del producto.
- PASS: build Next completo con `npm run build --ignore-scripts`, 6 GB de heap y variables CI ficticias. Incluye compilación y comprobación TypeScript. No equivale a ejecutar el prebuild integral ni toda la suite del repositorio.
- PASS: typecheck independiente sobre la fuente final y seis archivos de regresión ejecutados directamente con Node (workspace, owner premium, archivo/exportación, paginación de cartera, ciclo de prospectos y prospectos unificados). No se cuenta el wrapper de archivos como sustituto de sus pruebas internas.
- Pendiente: aplicación autorizada de migraciones en QA, credenciales QA y E2E autenticado completo. No se aplicó esta migración ni se declara operativa en producción. Sin esta RPC el código falla de forma visible; coordinar migración antes de liberar código.
- Pendiente: CI remoto; no se infiere éxito de ausencia de checks o READY de Vercel. Objetivos INP ≤ 200 ms y LCP ≤ 2,5 s siguen sin evidencia de campo/laboratorio autenticado.

Comandos principales: `node --experimental-strip-types tests/harkat-workspace-overview.test.mjs`; añadir `HARKAT_OVERVIEW_METRICS_OUT=docs/performance/block3-overview-metrics.json` para medir; `node --experimental-strip-types tests/harkat-overview-page.test.mjs`; navegador con `HARKAT_OVERVIEW_BROWSER=1 node --experimental-strip-types --test --test-name-pattern=desktop/mobile tests/harkat-overview-page.test.mjs`; `NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck`.

## Riesgos, rollback y avance

Las fuentes auxiliares mantienen sus límites previos (alertas 100, actividad reciente 40, límites de las consultas de organizaciones/contratos); no se afirma optimización de todo Harkat. Los agregados siguen recorriendo la cartera activa en la base; medir con volúmenes y planes reales antes de extrapolar. No se alteran accesos Pocket, módulos workforce, consentimiento ni automatizaciones.

Rollback: revertir primero este commit de aplicación al padre #677; después, si se desea y no hay consumidores, eliminar `crm_workspace_overview(text,timestamptz,bigint)` y `crm_accounts_followup_page_idx`. No hay modificación de datos ni políticas que restaurar. Revertir únicamente la migración con el código nuevo activo rompería las tres vistas.

Avance del bloque: 7/8 criterios locales (87,5%): diagnóstico, SQL/paridad, límites/paginación, integración autorizada, errores recuperables del padre, pruebas locales, evidencia/rollback; falta aceptación en QA real. Este porcentaje no representa toda la fase. Con el criterio estricto de aceptación integral usado en los bloques anteriores, siguen cerrados 0/8 objetivos completos de Fase 1 (0%) y 0/30 del programa (0%) en esta auditoría; describe objetivos verificados de extremo a extremo, no madurez del producto ni ausencia de mejoras implementadas.
