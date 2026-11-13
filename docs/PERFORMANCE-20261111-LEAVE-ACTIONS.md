# Rendimiento: primera activación de Time Off

Continuación y avance vigente: [PERFORMANCE-20261111-POCKET-PRISMA.md](PERFORMANCE-20261111-POCKET-PRISMA.md).

Continuación del [PR #686](https://github.com/Garciloga/codezero/pull/686), posterior al informe SERVER-PAGES. Base revisada: main `50d1e7f` (#688). La sincronización `ecf8737` conserva Presence Shield; no incorpora migraciones propias, dependencias, servicios ni cambios comerciales o visuales.

## Bloque 12 — Acciones de solicitudes y aprobaciones

Commit funcional: `0216047`. Archivo: `app/asistencia/ausencias/workspace.tsx`.

El estado busy se refleja en el próximo render. Dos invocaciones de un cierre de evento anterior a ese render podían enviar dos peticiones, cada una con una clave de idempotencia nueva. Se añade una referencia síncrona por instancia, compartida por simulación, envío, intención futura, conversión, cancelaciones y decisión. Se reclama antes de la petición y se libera en finally, incluyendo errores; se mantiene hasta terminar la recarga posterior. Las confirmaciones rechazadas no retienen el bloqueo. Los botones y mensajes existentes se conservan y aria-busy expone el estado al árbol de accesibilidad sin cambiar estilos.

Medición con el componente real y hooks/transporte simulados: doble activación del mismo cierre **2→1 POST**. También se comprueba que otra acción del mismo componente no se envía durante la operación. El primer evento inicia su petición sin esperar otro render. Se conservan URL, organización, motivo, decisión, fechas y generación de claves; ninguna autorización del servidor se sustituye por el bloqueo local.

Pruebas: envío, intención, conversión, ambas cancelaciones, aprobación, rechazo, simulación, entradas incompletas, prompt cancelado, error 409 y reintento, una recarga tras éxito y ausencia de recarga tras error. La vista de consulta no expone botones de mutación. Resultado local PASS.

Estado: rama/PR; no integrado en main ni producción. Riesgos: el guard es por instancia, no entre pestañas/dispositivos. Un reintento después de una respuesta de red ambigua sigue sujeto a las garantías previas del servidor; no se afirma ejecución exactamente una vez. No se verificó Android físico ni hidratación en navegador. Rollback: revertir el commit funcional, sin SQL ni restauración de datos.

## Bloque 13 — Delegaciones temporales

Commit funcional: `0216047`. Archivo: `app/asistencia/ausencias/manager-delegations.tsx`.

Crear y revocar tenían la misma ventana entre activación y render de busy. Comparten ahora un bloqueo síncrono local con liberación en finally. Se mantienen selección del delegador según rol, candidatos, límite temporal, motivo, prompt de revocación, claves de idempotencia y recarga. No se alteran permisos de aprobación, RR. HH. ni organigrama. aria-busy no introduce cambios visuales.

Medición en ambos cierres reales: **2→1 POST** por doble activación previa al render. Error libera el bloqueo para un reintento explícito; éxito produce una sola recarga. Pruebas locales PASS. Estado: rama/PR. Riesgos y rollback: mismos límites por instancia y reversión de código del bloque anterior.

## Sincronización con Presence Shield

Main incorporó #688 durante la continuación. Se resolvió el conflicto de Configuración preservando componente, navegación, props y nueva columna kind de geocercas. Las consultas de aprobaciones y Presence Shield se mantienen dentro de Promise.all, después del guard y con filtros empresariales originales. Administradores conservan **12→12 lecturas**, ahora en una sola etapa externa; supervisores conservan la mejora **9→4**. Las cuatro comparaciones contra `50d1e7f` pasan, incluido HTML idéntico en Configuración con los componentes simulados.

No se modifican captura, QR, GPS, revisión offline ni los tres archivos SQL de #688. Este informe no certifica presencia completa de su esquema en producción. Se mantiene la separación de #677 y sus dependencias pendientes documentadas anteriormente.

## Evidencia reproducible

`tests/leave-first-action.test.mjs` ejecuta los dos componentes reales con agenda de hooks y HTTP simulados; no usa navegador, SQL, claves ni cuentas nuevas. **12 casos PASS**. Contra el código de main, los diez casos que ejercitan doble activación fallan con POST duplicados y los dos de consulta pasan; contra la implementación pasan los doce.

```sh
node tests/leave-first-action.test.mjs
task_baseline=$(mktemp -d /tmp/garciloga-leave-before.XXXXXX)
git archive 50d1e7f | tar -x -C "$task_baseline"
GARCILOGA_LEAVE_BASELINE_ROOT="$task_baseline" node tests/leave-first-action.test.mjs
GARCILOGA_PAGE_BASELINE_ROOT="$task_baseline" node scripts/compare-server-pages.mjs
```

La segunda ejecución falla intencionadamente al reproducir el defecto; no forma parte del CI permanente. La prueba habitual no requiere Git ni árbol histórico. La comparación de páginas incluye recuentos y rondas, no latencia real ni Web Vitals.

Validaciones permitidas:

- PASS: 12 casos focalizados; la repetición final incluye bloqueo cruzado entre crear/revocar delegaciones.
- PASS: ocho archivos de regresión: leave-first-action, server-page-performance, leave-approval-contract, mobile-pocket-priorities, pocket-required-employee, time-tracking-engine, time-tracking-config y workforce-member-module-permissions. Ejecutados directamente con Node, --experimental-strip-types --test --test-concurrency=2.
- PASS: seis contratos adicionales: mobile-capture-contract, mobile-offline-shell, mobile-offline-sync-encrypted, leave-module-navigation-and-policy-console, leave-input-validation y leave-tenant-attendance-contract, con el mismo comando Node.
- PASS: cuatro comparaciones contra main 50d1e7f mediante scripts/compare-server-pages.mjs.
- PASS: Semgrep estricto, seis reglas originales sobre 2.300 archivos de app/lib, cero hallazgos/errores, salida 0.
- PASS: escaneo focalizado de 46 archivos del PR contra main, incluidas altas nuevas; cero alertas pendientes usando exactamente exclusiones/allowlist existentes. No certifica el escaneo global histórico fallido.
- PASS: git diff --check; sin cambios propios de SQL, package.json ni lockfile.
- PASS: build completo de Next.js, compilación y TypeScript, 315/315 páginas estáticas, salida 0. Se ejecutó npm exec --ignore-scripts -- next build, heap local de 6 GB, dos workers y los placeholders existentes del CI; no se modificó código funcional durante el build. La duración del ejecutor no mide rendimiento del producto.

 Vercel mostró el deployment de producción dpl_FjyaWk77vdAMHPeyhRZmuoMUAwY1 en READY para main 50d1e7f (#688), ajeno a estos cambios. Estos bloques continúan en rama/PR, sin merge ni despliegue; los fallos remotos de CI y el escaneo global histórico siguen sin resolverse.

No se ejecuta E2E ni Playwright, ni se lanzan workflows manuales. No se desactivan controles de seguridad ni se ocultan los fallos remotos/globales de los informes anteriores.

## Avance

Inventario anterior: 12/27 unidades. Se añaden explícitamente dos defectos verificables: unidad 28, doble activación de solicitudes/aprobaciones; unidad 29, doble activación de delegaciones. Con las validaciones locales completadas, el avance es **14/29 = 48,3%**, sin E2E. Las auditorías generales de Time Off y Pocket siguen en curso; estos arreglos no equivalen a completar los módulos. No se han medido INP, LCP, CLS ni memoria.
