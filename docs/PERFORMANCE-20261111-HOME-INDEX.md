# Rendimiento: proyección de personas en Inicio

Continuación del [PR #686](https://github.com/Garciloga/codezero/pull/686), posterior a EMPLOYEE-READERS. Main revisado: `689c74a`; cabeza anterior de la rama: `e5dcf5c`. Se comprobó que #677 conserva la misma revisión y no modifica esta función. No hay migraciones, dependencias nuevas, cambios visuales, de permisos o de reglas empresariales.

## Bloque 22 — Índice local para las personas del dashboard

Commit: `15fb597`. Archivos funcionales: `app/inicio/page.tsx` y `lib/home-team-people.ts`.

toTeamPeople usaba some y find sobre todas las filas de analítica por cada persona. Se extrae la proyección a un helper puro y se construye una vez por invocación un Map por user_id. Se conserva explícitamente la primera fila encontrada, como hacía find; un Map construido con sobrescritura de duplicados habría cambiado ese comportamiento.

Los puntos de llamada permanecen después de los mismos controles de sesión/vista/organización. No se cambian consultas, orden de personas, exclusiones, alertas, progreso desconocido, tratamiento de errores, vencidos ni criterio de evidencia suficiente. Los campos y fórmulas del objeto devuelto son los anteriores. El helper no modifica entradas ni comparte datos entre solicitudes. La página conserva su JSX, estilos, componentes y navegación.

Comparación contra la función real anterior, extraída del AST TypeScript de e5dcf5c: con 1.000 personas y 1.000 filas, inspecciones instrumentadas de user_id **1.001.000→1.000**, con la misma proyección completa. No es una medición de latencia, INP, CPU del navegador o aceleración total del dashboard. No disminuye consultas ni cambia el tamaño del DOM. El Map añade referencias locales; no se afirma menor memoria.

Tres casos focalizados PASS: orden de miembros y primera coincidencia entre duplicados; personas sin fila de analítica excluidas; alertas/cargos, progreso null, error de asignaciones, fortalezas, brechas y evidencia suficiente; listas vacías sin acceder a filas; arrays de entrada congelados; trabajo lineal en 1.000 filas y lectura posterior sin caché anterior.

Estado: rama/PR, sin main/producción. Riesgos: la prueba compara datos proyectados, no aceptación visual del sitio ni fluidez de un DOM extenso. El cálculo de analítica y sus accesos siguen siendo trabajo independiente; no se da por optimizado todo Inicio. Rollback: revertir el commit funcional, sin SQL ni datos que restaurar.

## Evidencia y reproducción

- `tests/home-team-people-performance.test.mjs` y `tests/helpers/home-team-people-fixture.mjs`: función real con filas sintéticas e inspecciones de propiedades; no ejecutan SQL ni requieren navegador.
- `scripts/compare-home-team-people.mjs`: extrae y ejecuta la función anterior usando el AST y el helper de transpilación existentes. No copia el algoritmo en el test ni inicia la página autenticada. Su módulo temporal se elimina al finalizar. Es una comparación manual, fuera del CI automático.

```sh
node --experimental-strip-types tests/home-team-people-performance.test.mjs
task_baseline=$(mktemp -d /tmp/garciloga-home-before.XXXXXX)
git archive e5dcf5c | tar -x -C "$task_baseline"
GARCILOGA_HOME_BASELINE_ROOT="$task_baseline" \
node --experimental-strip-types scripts/compare-home-team-people.mjs
```

Validaciones permitidas:

- PASS: tres casos focalizados y comparación completa contra la función de la revisión anterior.
- PASS: once archivos con Node --experimental-strip-types --test --test-concurrency=2: home-team-people-performance, home-dashboard, home-insights, leadership-progress, orbit-leadership-outline, orbit-x-3-integral-home, home-personalizer, desktop-home-workspaces-contrast-20261101, time-off-independent-home, pocket-required-employee e inicio-time-clock-widget.
- La primera suite tuvo 10/11 archivos PASS. Se reprodujo en el checkout anterior la expectativa obsoleta de una tupla literal de Inicio en vivo-shell. La prueba ahora verifica la función real de navegación por workspace y su destino personal; conserva los checks de privacidad, robots, clasificación de uso y destino tras login. No se modificó la navegación del producto. Suite final: 11/11 PASS.
- PASS: build completo con compilación, TypeScript y 315/315 páginas estáticas, salida 0; comando directo de Next con scripts automáticos deshabilitados, heap local 6 GB, dos workers y placeholders existentes del CI. Código funcional estable durante el build; su duración no mide rendimiento del producto.
- PASS: Semgrep estricto con las seis reglas originales, 2.301 archivos de app/lib, incluido el helper nuevo; cero hallazgos/errores.
- PASS: scanner focalizado de los 81 archivos del PR, incluidas altas; cero alertas pendientes con las exclusiones/allowlist originales sin modificarlas. No sustituye el resultado del scanner global.
- PASS: git diff --check.

Se revisaron recursos existentes sin duplicar desarrollo: las fuentes ya son locales mediante next/font/local, con swap y fuentes secundarias sin preload; hay cuatro SVG y ocho PNG públicos, con un máximo de 16.125 bytes en la marca y 14.041 en iconos PNG. No se convierten logos/iconos PWA ni se alteran estilos sin una ganancia justificada. La configuración existente mantiene respuestas privadas y APIs sin almacenamiento compartido; no se modificaron encabezados ni cachés. Esto no certifica todas las imágenes remotas ni Web Vitals.

E2E/Playwright no ejecutados ni configurados. Las verificaciones remotas y globales continúan pendientes; su diagnóstico se comunica al propietario fuera de este informe técnico. No se modifican controles, exclusiones, allowlist, configuración de cuenta o dependencias para transformar esos resultados en aprobados. Las comprobaciones locales no certifican producción.

## Entrega y avance

Rama perf/navigation-search-index, PR #686 borrador; sin merge ni despliegue de estos cambios. El bloque independiente no mezcla el trabajo de captura/offline de #677.

Inventario anterior: 22/36 unidades. Se añade la unidad 37, barridos repetidos de filas al proyectar personas en Inicio. Con las validaciones locales completadas, el avance es **23/37 = 62,16%**, sin E2E. El diagnóstico de integración y la revisión de recursos existentes no se contabilizan como nuevas optimizaciones completadas. Las auditorías generales y la integración siguen pendientes; INP/LCP/CLS y memoria no se midieron.
