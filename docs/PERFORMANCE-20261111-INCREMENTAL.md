# Rendimiento: entrega incremental del 11 de noviembre de 2026

Informe inicial. La continuación y el avance vigente se documentan en [PERFORMANCE-20261111-CONTINUATION.md](PERFORMANCE-20261111-CONTINUATION.md).

Base revisada: `main` `08ea763b4e044098caf14c4b2fce5e99dc32f96b`.
Rama de trabajo: `perf/navigation-search-index`. Esta entrega no certifica producción.

Estado de entrega: [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador; no está en main ni en producción. Commits funcionales `aa1aaea` (búsqueda), `ab44636` (contexto) y `6116793` (automatización). Build y pruebas locales corresponden a esos archivos funcionales.

## Inventario y dependencias

- Revisados #677, #678, #680 y los bloques #681–#684 consolidados en #677.
- #678 ya aporta feedback de navegación, selección sin devolver el foco prematuramente, coalescencia de notificaciones y actualización programada del tema. Se conservan.
- #677 sigue abierto como borrador, cabeza `3b95b334ed9af8894e76e8bfe024271ba9f048a8`; ya incluye Harkat paginado, protecciones Workforce y cambios Inicio/Login. No se duplican ni se fusionan en este bloque.
- Cuatro migraciones de #677 requieren coordinación antes del código dependiente: `20261111101237`, `20261111101245`, `20261111101252`, `20261111101301`. Su informe registra aplicación solo en QA. No se ejecutó SQL remoto en esta sesión ni se da por demostrada su instalación productiva.
- Los archivos funcionales de esta rama no difieren entre main y #677: integración independiente, sin dependencia SQL nueva.
- Vercel informa producción `READY`, deployment `dpl_C4GqYWgVGjkJriUVL8jnERcbfnQx`, commit `08ea763b4`. Es el despliegue anterior a esta entrega, no una publicación de estos cambios.

## Bloque 1: búsqueda de navegación

Archivos: `app/components/navigation-search.tsx`, `lib/navigation-search.mjs`, declaración `.d.mts`, pruebas `navigation-search*` y `scripts/benchmark-navigation-search.mjs`.

Antes, cada consulta normalizaba todos los nombres/categorías y creaba todos los resultados antes de recortarlos a diez. Ahora se normaliza al crear el índice del menú autorizado, solo al abrir el diálogo; las consultas se detienen al reunir diez coincidencias. Al cerrar no se conserva el índice. No hay caché global, red adicional, cambios de permisos, estilos o navegación.

Pruebas funcionales: paridad con el algoritmo anterior para acentos, mayúsculas, espacios, categorías, vacío y ausencia de resultados; orden, duplicados y límite; separación de menús; corte temprano. Regresiones existentes de accesibilidad, idiomas, foco, notificaciones y tema. Se actualizan dos expectativas estáticas obsoletas: el shell ya pasa `searchGroups` en main, no `groups`.

Benchmark reproducible: `node scripts/benchmark-navigation-search.mjs`, Node 24.22.1, calentamiento, siete muestras de 400 consultas con mezcla de coincidencias amplias, últimas y ausentes. Medianas de CPU por consulta:

| Destinos sintéticos | Antes (ms) | Después (ms) |
| --- | ---: | ---: |
| 100 | 0,272164 | 0,004035 |
| 1.000 | 2,763167 | 0,017992 |
| 10.000 | 38,010781 | 0,758397 |

Entorno compartido con compilación/tipos concurrentes; no son métricas aisladas ni de campo. Excluye construcción del índice, render React y red. No demuestra INP/LCP/CLS ni un tamaño real de menú de 10.000 destinos. El índice añade texto normalizado mientras el diálogo está abierto; no se afirma menor memoria total ni menor bundle.

## Bloque 2: contexto de Asistencia y Time Off

Archivos: `lib/time-tracking/page-context.ts`, `tests/time-tracking-context-parallel.test.mjs`.

Se elimina una dependencia secuencial: después de verificar usuario, membresías, licencia y rol, las dos lecturas de permisos y las dos consultas de nombre/zona horaria comienzan en una sola ola. Antes comenzaban en dos olas. Se conserva el mismo número de consultas, columnas, filtros y resultados; no se cambian RLS, roles, permisos ni límites de empresa. No hay caché nueva.

Cinco casos con mocks ejecutan la función real: concurrencia controlada mediante promesas pendientes; resultados de permisos restringidos; filtros de empresa; licencia rechazada; empresa solicitada ajena; rol ausente; redirección anónima. Los tres rechazos se parametrizan por separado. No se atribuye una mejora de milisegundos sin medir una base real; la reducción comprobada es de dos olas dependientes a una.

## Bloque 3: entrega sin E2E automáticas

Archivos: `.github/workflows/ci.yml`, `.github/workflows/release-certification.yml` y workflows Talent 05, 09, candidate, commercial 11 e integration 12.

El job de navegadores del CI queda condicionado a ejecución manual con opción explícita desactivada por defecto. El colector mixto de certificación queda manual, pues incluye navegador. El job automático de build/unitarias/base local y el workflow de seguridad permanecen intactos. No se modifica la lógica de certificación para convertir evidencia omitida en aprobada. No se ejecuta ni configura Playwright, no se instalan navegadores, no se crean cuentas ni claves.

Validación: lectura YAML con PyYAML 6.0.3; comprobación de eventos y condiciones; pruebas existentes de certificación. No se han despachado workflows manuales. Las comprobaciones específicas de otros módulos conservan su configuración; esta rama no cambia sus rutas de activación.

Las correcciones de parseo TSX descritas abajo también activan cinco workflows Talent. Se condicionaron exclusivamente sus trece pasos de herramientas/navegador a ejecución manual, conservando automáticamente sus pruebas unitarias, SQL, RLS, tipos y build. Talent 09 obtiene el evento manual que antes no tenía. No se ejecutó ninguno de esos pasos de navegador.

## Bloque 4: completar el escaneo estático sin cambiar la aplicación

Archivos: `app/components/client-demo-suite-showcase.tsx`, `app/talent/inteligencia/page.tsx`, `app/talent/on-demand/page.tsx`.

Cuatro ampersands literales provocaban `PartialParsing` en Semgrep. Se codifican como entidades JSX equivalentes. Se comprobó igualdad exacta de la salida JavaScript de `typescript.transpileModule` antes/después en cada archivo: mismos textos, href y comportamiento. No hay mejora de velocidad atribuida a este ajuste; permite completar el control estático sin excluir archivos ni relajar reglas. Pasaron cinco archivos de regresión de Talent/demo ejecutados directamente, sin navegador.

Revisión React aplicada: hooks incondicionales y dependencias completas en búsqueda, sin efectos nuevos, índice por props sin estado global compartido, identidad/orden de resultados y accesibilidad conservados. Las otras tres ediciones TSX tienen JavaScript emitido idéntico; no agregan componentes, renders o efectos.

## Validación transversal

- PASS: seis archivos de pruebas focalizadas ejecutados con `node --test`, sin E2E.
- PASS: TypeScript con `NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck`. El primer intento agotó el heap predeterminado de unos 2 GB; no fue un error de tipos.
- PASS: `git diff --check`.
- PASS con observaciones: `npm ls --depth=0`; dependencias declaradas presentes, dos paquetes auxiliares opcionales reportados como extraneous por npm (`@emnapi/runtime`, `@img/sharp-wasm32`). No se alteraron manifiesto ni lockfile.
- PASS: `npm audit --json`, cero vulnerabilidades en todas las severidades reportadas.
- Scanner de secretos inicial no disponible: `scripts/security-secrets.py` requiere `detect-secrets`, ausente en ese intento. No se declara aprobado ese intento.
- Primera compilación falló por ausencia de catálogos generados de traducción; se ejecutó `node --experimental-strip-types scripts/localization-sections.mjs`. El cambio derivado en el informe de tamaños se descartó; los catálogos son artefactos ignorados.
- PASS: build completo posterior, compilación Turbopack, comprobación de tipos y 315/315 páginas estáticas generadas, salida 0. Ejecutado directamente con `npm exec --ignore-scripts -- next build`, heap local de 6 GB, dos workers y los valores ficticios ya usados por CI. No ejecuta el prebuild agregado; las pruebas focalizadas se invocan por separado. No se solicitan secretos. Los archivos funcionales permanecieron sin cambios durante este build; después se editaron workflows/documentación y las cuatro entidades JSX con igualdad exacta de JavaScript emitido, comprobada por archivo. No se atribuye un segundo build completo a esos ajustes posteriores.
- E2E/Playwright: NO EJECUTADOS, fuera del alcance de aceptación de esta entrega.
- PASS: Semgrep 1.179.0 estricto sobre los tres archivos funcionales modificados, cero hallazgos y cero errores, salida 0. El primer arranque falló porque intentó escribir ajustes en el home de solo lectura; se repitió dirigiendo sus ajustes/log a `/tmp`, sin cambiar HOME ni las reglas.
- PASS FINAL: Semgrep estricto global sobre app/lib, seis reglas y 2.281 archivos, cero hallazgos y cero errores, salida 0. La pasada anterior devolvió salida 3 por los ampersands de los tres archivos descritos arriba; se conservó `--strict` y se corrigió el parseo sin cambios de JS emitido.
- FAIL: scanner global de secretos terminado con 4.280 alertas potenciales no aceptadas por la lista existente; los valores no se imprimieron ni se contactaron proveedores. No son 4.280 credenciales confirmadas: hay documentación, hashes y fixtures, pero el conjunto no se ha clasificado. No se amplió la allowlist, no se modificó el scanner y no se declara aprobado.
- PASS focalizado: escaneo de los 19 archivos de la rama, usando exactamente la exclusión de placeholders y la allowlist existentes del repositorio, cero alertas no revisadas. El resultado focalizado no convierte el FAIL global en PASS.
- CI remoto sobre `2f29a26`: [build run 43017214039](https://github.com/Garciloga/codezero/actions/runs/43017214039) y [security run 43017215104](https://github.com/Garciloga/codezero/actions/runs/43017215104) FAIL con pasos ausentes. Job de navegadores SKIPPED. La descarga del log de seguridad devolvió `404 BlobNotFound`; causa actual no determinada. No se relanzaron workflows ni se modificó facturación. Los reportes anteriores de #677 mencionan límites de gasto, pero no se presume que expliquen estos fallos actuales.

## Plan concreto y avance

El avance se calcula sobre estas veinte unidades de desarrollo, sin E2E; no equivale al porcentaje de madurez de Garciloga ni atribuye trabajo previo a esta sesión.

1. Inventariar main, PR de rendimiento y dependencias SQL: completado.
2. Optimizar búsqueda global y verificar paridad/CPU: completado localmente.
3. Paralelizar contexto de Asistencia/Time Off y probar límites de acceso: completado localmente.
4. Separar automatización E2E de la entrega automática, conservando seguridad: completado localmente.
5. Revisar integración segura de las cuatro migraciones y Harkat de #677: pendiente.
6. Revisar integración de protecciones de Clock In/Out y cola offline de #677: pendiente.
7. Revisar Inicio/Login de #677 y sus regresiones permitidas: pendiente.
8. Auditar cargas y payloads de empleados/perfiles/contratos: pendiente.
9. Auditar paginación y cargas de Time Tracking: pendiente.
10. Auditar paginación y cargas de Time Off: pendiente.
11. Auditar Pocket e interacciones táctiles restantes: pendiente.
12. Auditar Prisma y componentes pesados: pendiente.
13. Auditar Formación y listas extensas: pendiente.
14. Auditar Nara/IA y solicitudes a integraciones: pendiente.
15. Revisar skeletons, rollback optimista y estabilidad de carga: pendiente.
16. Revisar imágenes/fuentes y recursos estáticos sin caché privada compartida: pendiente.
17. Medir tamaño de JS y reducir cargas pesadas justificadas: pendiente.
18. Medir INP/LCP/CLS con un método permitido y documentar límites: pendiente; no se inventan valores ni se usa navegador E2E.
19. Completar validaciones permitidas y PR de bloques nuevos: en curso.
20. Integrar bloques aprobados, verificar Vercel y documentar reversión: pendiente.

**Desarrollo local: 4/20 = 20%.** Las cuatro unidades están implementadas/verificadas localmente; todavía no se cuentan como entregadas en main/producción. Otros hallazgos pueden ampliar este inventario; cualquier cambio del denominador debe documentarse.

## Riesgos y reversión

No se certifica interacción real en Android físico, sesiones productivas, latencia de Supabase ni los objetivos Web Vitals. No se realizaron cambios comerciales, de seguridad o de diseño. Las pruebas locales con mocks no sustituyen aceptación productiva.

El merge y el despliegue de esta rama permanecen pendientes por comprobaciones críticas remotas fallidas sin diagnóstico completo y por las alertas globales del scanner de secretos, no por omisión de E2E. No se deshabilitan controles ni se presenta un fallo como resultado satisfactorio. No se encontró un despliegue Vercel para la rama al revisar después del push; producción conserva el deployment anterior registrado arriba.

Reversión de los bloques nuevos: revertir sus commits de aplicación/automatización. No requieren restaurar datos, ejecutar SQL ni cambiar servicios. No retirar RPC de #677 ni aplicar sus migraciones como parte de esta rama.
