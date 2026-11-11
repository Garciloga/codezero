# Rendimiento: cargas de Pocket y ensamblado de Prisma

Continuación y avance vigente: [PERFORMANCE-20261111-TRAINING-JS.md](PERFORMANCE-20261111-TRAINING-JS.md).

Continuación del [PR #686](https://github.com/Garciloga/codezero/pull/686), después de LEAVE-ACTIONS. Base inicial: main `50d1e7f` (#688); después se sincronizó main `689c74a` (#690) mediante merge `003dc43`, sin conflictos. Commit funcional: `ae76e82`. No hay cambios de diseño, permisos, RLS, planes, pagos, dependencias o migraciones. No se contratan servicios ni se añade caché compartida. Se revisó la lista de archivos de #677: estos dos loaders no duplican su implementación de Inicio/Login, Harkat, captura u offline.

## Bloque 14 — Cargas independientes de Pocket

Archivo funcional: `app/mobile/page.tsx`.

Después de comprobar pausa, usuario y cuenta activa, permisos de Workforce, recomendaciones propias y entregas propias empiezan en paralelo. Cada rama conserva los clientes de sesión/RLS, proyecciones, límites, filtros por usuario, banderas y fallbacks anteriores. Revisiones y adjuntos siguen dependiendo de obtener primero los IDs de las entregas. El JSX y las props de todas las secciones se conservan.

Fixture local con acceso, progreso, dos entregas, revisiones y adjuntos: **4→2 rondas externas de espera**, mismas cuatro consultas de datos y misma salida HTML/props con hijos simulados. No cuenta las consultas internas del lector de acceso ni mide red, hidratación o TTFB. No disminuye el número de lecturas de este caso.

Pruebas: las consultas opcionales empiezan aunque la carga de acceso esté retenida; nada se inicia antes de los guards; pausa/anónimo/inactivo redirigen sin lecturas opcionales; evidencia apagada no consulta sus tablas; sin entregas no hay consultas hijas; progreso fallido conserva guías y evidencia independiente; fallo de entregas/revisiones/adjuntos conserva el panel de error. Se comprueban filtros de usuario, títulos de relación objeto/array, estados de revisión y exclusión de adjuntos retirados.

Estado: rama/PR; validaciones focalizadas PASS. Riesgos: no se certifican sesiones reales, RLS productivo, Android físico ni respuesta visual bajo red lenta. Las lecturas autorizadas se solapan y pueden seguir terminando aunque otra rama falle; no se amplía su alcance. Rollback: revertir el commit funcional; sin datos ni SQL que restaurar.

## Bloque 15 — Ensamblado y lecturas de equipos en Prisma

Archivo funcional: `lib/detroid/prisma-analytics-server.ts`.

El lector conserva primero sesión, flag y autorización mediante prisma_analytics_scope. Solo entonces solapa historia, perfiles y planes. Se mantiene el cliente de sesión para datos, el RPC privilegiado exclusivamente para el scope, los lotes de 200 personas, páginas de 500 filas, orden estable y los mismos filtros/columnas/errores. No se añade una RPC, índice ni consulta nueva.

Antes, cada persona recorría toda la historia y todos los planes mediante filter. Ahora se agrupan una vez en Maps locales a la invocación; se preservan orden, selección de versión de perfil, asignación individual y filtros defensivos de organización/usuario. No hay reutilización entre solicitudes. La misma función alimenta equipo, organización y exportación, conservando los proyectores y controles de salida existentes.

Comparaciones controladas:

- Equipo de 20 personas: **4→2 rondas externas**, incluida la autorización inicial; mismas cuatro consultas de datos, mismo input de los proyectores.
- 200 personas y 10.000 evidencias: **2.010.000→10.000 lecturas instrumentadas de user_id** durante el ensamblado posterior al transporte simulado. Mismo contenido/orden y número de consultas. Esto mide inspecciones de propiedad, no tiempo SQL, CPU del navegador, memoria ni aceleración total del dashboard. El nuevo mapa añade estructuras auxiliares locales; no se afirma menor memoria.

Pruebas: ningún dato antes de resolver scope; rechazo/anónimo/flag apagado sin lecturas; ausencia de personas sin leer historia/perfiles/planes; fallos de cada colección conservan ANALYTICS_UNAVAILABLE; 205 personas usan lotes/páginas originales; perfil más reciente y orden de historia; datos corruptos del transporte para otra empresa/persona se descartan; repetición vuelve a consultar; organización conserva su nivel de autorización. Los proyectores reales y reglas de supresión se cubren con la suite previa de Prisma, sin modificar sus algoritmos.

Estado: rama/PR; validaciones focalizadas PASS. Riesgos: no se ha medido el coste SQL ni el efecto de la concurrencia sobre volumen productivo. El conteo excluye las proyecciones de dominio posteriores; estas pueden dominar el tiempo total. Rollback: revertir el commit funcional, sin cambios de esquema.

## Pruebas y reproducción

`tests/pocket-prisma-loader-performance.test.mjs`: siete casos de loaders reales, con sesión, consultas y componentes simulados. Helpers: `tests/helpers/loader-query-fixture.mjs` y `tests/helpers/pocket-prisma-fixtures.mjs`; aplican filtros/rangos/orden, permiten retener consultas y contar inspecciones. No ejecutan SQL ni contactan proveedores. El flag de Prisma se cambia/restaura únicamente dentro del proceso de prueba; no se activa el módulo en producción.

`scripts/compare-pocket-prisma-loaders.mjs`: comparación manual contra un árbol anterior; no forma parte del CI automático. La ejecución habitual de las pruebas no necesita Git ni árbol histórico.

```sh
node tests/pocket-prisma-loader-performance.test.mjs
task_baseline=$(mktemp -d /tmp/garciloga-loaders-before.XXXXXX)
git archive 50d1e7f | tar -x -C "$task_baseline"
GARCILOGA_LOADER_BASELINE_ROOT="$task_baseline" node scripts/compare-pocket-prisma-loaders.mjs
```

Validaciones permitidas:

- PASS: siete casos nuevos y tres comparaciones de salida/rondas/inspecciones contra main.
- PASS: 14 archivos con Node --experimental-strip-types --test --test-concurrency=2: pocket-prisma-loader-performance, prisma-analytics, prisma-team-member-profile, prisma-evolution-f4-integration, mobile-prisma-progress, mobile-workforce-core, mobile-pocket-priorities, mobile-toolkit-contract, mobile-server-integrations, mobile-support-evidence, mobile-evidence-support, academic-microlearning, competency-matrix y detroid-competency-view.
- La primera ejecución tuvo 13/14 archivos PASS. mobile-toolkit-contract esperaba equipo en el workspace personal, fallo reproducido en la copia aislada de main. Se actualizó únicamente esa expectativa para verificar workspace personal, workspace de equipo con permiso y denegación sin permiso; MobileTabs no cambió. Repetición final: 14/14 PASS.
- PASS: Semgrep estricto original sobre app/lib, seis reglas y 2.300 archivos; cero hallazgos/errores.
- PASS: escaneo focalizado de 54 archivos contra main, incluidas altas; cero alertas pendientes con exclusiones/allowlist originales sin cambios. No sustituye el scanner global histórico fallido.
- PASS: primer build completo sobre base 50d1e7f, compilación, TypeScript y 315/315 páginas estáticas, salida 0; npm exec --ignore-scripts -- next build, heap 6 GB, dos workers y placeholders originales del CI.
- PASS: tras sincronizar #690, cinco archivos: presence-shield-timecard-guard, time-tracking-engine, mx-attendance-compliance, leave-first-action y pocket-prisma-loader-performance.
- PASS: Semgrep estricto repetido después de #690 sobre los mismos 2.300 archivos, cero hallazgos/errores, salida 0. Build final posterior a sincronizar #690 PASS: compilación, TypeScript y 315/315 páginas estáticas, salida 0, mismo comando/configuración local. El código funcional permaneció estable durante cada build. La duración de los builds no se usa como métrica del producto.
- PASS: git diff --check.

E2E y Playwright no ejecutados ni configurados. No se usa un comando agregado que los dispare. Los fallos remotos de CI y el escaneo global histórico conservan los límites de los informes anteriores; el escaneo focalizado no los sustituye.

## Compatibilidad con #690

Main incorporó la conservación del estado provisional de presencia durante recálculos. Sus dos archivos funcionales y prueba se conservaron sin cambios. package.json solo añade esa prueba al prebuild existente; dependencias y lockfile permanecen iguales. El prebuild agregado no se ejecutó: incluye comprobaciones de archivos E2E/Playwright ajenas a esta entrega; se ejecutaron directamente las comprobaciones permitidas relevantes enumeradas arriba, sin cambiar scripts ni controles de seguridad. No se declara completado todo el agregado.

Se comprobó con Git que los dos loaders medidos son idénticos en las bases 50d1e7f y 689c74a. Las métricas mantienen esa base equivalente; la reproducción puede usar git archive 689c74a. No se propone una migración por esta sincronización.

## Entrega y avance

Los bloques se entregan en la rama perf/navigation-search-index, PR #686 borrador; no están en main ni producción. No se eluden controles para fusionar/desplegar. Vercel mostró dpl_FXrEUtMyh647PgF3cRF5YPnTmt8q en READY para main 689c74a (#690); ese despliegue es ajeno a este PR. Las dependencias SQL de #677 y el historial discrepante observado en #687 siguen siendo revisiones separadas; aquí no se aplica ninguna migración.

Inventario anterior: 14/29 unidades. Se añaden dos defectos concretos: unidad 30, cascada de las tres cargas independientes de Pocket; unidad 31, barridos repetidos y cascada del ensamblado de Prisma. Con las validaciones locales completadas, el avance es **16/31 = 51,6%**, sin contar E2E. Las auditorías generales de Pocket, Prisma y Formación no se dan por completas por estos dos arreglos. No se midieron INP, LCP ni CLS.
