# Rendimiento: datos y render del historial de Formación

Continuación y avance vigente: [PERFORMANCE-20261111-EMPLOYEE-READERS.md](PERFORMANCE-20261111-EMPLOYEE-READERS.md).

Continuación del [PR #686](https://github.com/Garciloga/codezero/pull/686), posterior a TRAINING-JS. Main comprobado: `689c74a`; cabeza anterior de la rama: `141384a`. Sin migraciones, dependencias, servicios nuevos, cambios visuales ni modificaciones de permisos, RLS o condiciones comerciales.

## Bloque 18 — Proyección mínima de entregas propias

Commit: `a5567a0`. Archivo funcional: `app/role-training/page.tsx`.

El resultado de learning_practice_submissions se utiliza solamente para mostrar su longitud. Se selecciona id en lugar de id,activity_id,created_at. Permanecen el filtro por usuario, cliente de sesión/RLS, orden por created_at, límite de 1.000 filas, comprobación de errores y autorización previa. No se sustituye por COUNT exacto de toda la historia, que podría añadir un coste de escaneo no medido. El orden puede usar created_at sin devolver esa columna.

Fixture de 1.200 entregas propias y una ajena, con proyección simulada de las columnas solicitadas: ambos resultados conservan 1.000 filas y el mismo HTML/props. JSON del resultado base de datos→servidor: **103.001→46.001 bytes** (57.000 menos). No es el payload servidor→navegador, que conserva el mismo contador. No mide SQL ni red productiva. El límite anterior de visualización se conserva; no se afirma mostrar el total histórico si excede 1.000 o si el Data API aplica otro cap.

Pruebas: proyección de IDs, aislamiento del usuario y cap de 1.000; además siguen pasando los casos previos de sesión/membresía/persona/puesto asignado, diploma/refuerzos, paginación de revisiones y errores. Estado: rama/PR, sin main/producción. Riesgo: medición con transporte simulado, no plan productivo ni RLS de sesiones reales. Rollback: revertir el commit funcional, sin SQL ni datos que restaurar.

## Bloque 19 — Votos agrupados una vez por entrega y etapa

Commit: `f8c199b`. Archivo funcional: `app/components/enterprise/project-review-progress.tsx`.

Antes, cada etapa de cada entrega filtraba el array completo de votos. Se construye un índice local con Maps anidados por submission_id y stage_index y se usa el grupo correspondiente al renderizar. Se preserva el orden de llegada mediante push; no se deduplica, ordena ni modifica ningún voto. Nombres, estados, feedback, fechas, etapas, aprobaciones y JSX permanecen iguales. Los datos de entregas/etapas no visibles continúan sin renderizarse. Sin entregas se retorna antes de construir el índice. No hay caché entre solicitudes ni cambio del control de aprobación.

Fixture del componente SSR real, con 200 entregas, tres etapas y 6.000 votos: inspecciones instrumentadas de submission_id **3.600.000→6.000**, HTML idéntico. La cuenta excluye traducción, otras propiedades, serialización y procesamiento del navegador; no es un tiempo de respuesta ni una mejora de 600 veces del producto. El índice añade estructuras locales y referencias; no se afirma menor memoria.

Tres pruebas focalizadas PASS: orden, múltiples acciones con feedback repetido, estados, revisores, decisiones y escape de texto; votos de otra entrega/etapa fuera del rango no se muestran; arrays de entrada congelados; entregas vacías sin inspeccionar votos; votos vacíos/omitidos; historia de 6.000 acciones sin pérdida. Estado: rama/PR. Riesgos: sigue renderizándose la historia completa; no se virtualiza el DOM ni se certifica fluidez de listas extensas en Android. Rollback: revertir el commit funcional; datos almacenados intactos.

## Evidencia y reproducción

- `tests/training-page-performance.test.mjs`: cinco casos de la página real con transporte/guard/hijos simulados. Su helper `tests/helpers/training-page-fixture.mjs` incorpora historial sintético y proyección opcional para esta comparación. No modifica el helper de consultas compartido ni ejecuta SQL.
- `tests/review-progress-performance.test.mjs` y `tests/helpers/review-progress-fixture.mjs`: componente SSR real, localización simulada e inspecciones de propiedades instrumentadas; sin navegador.
- `scripts/compare-training-history.mjs`: comparación manual de HTML/props, bytes y operaciones contra una revisión anterior. No forma parte del CI automático; las pruebas permanentes no necesitan Git ni checkout histórico.

```sh
node tests/training-page-performance.test.mjs
node tests/review-progress-performance.test.mjs
task_baseline=$(mktemp -d /tmp/garciloga-review-history-before.XXXXXX)
git archive 141384a | tar -x -C "$task_baseline"
GARCILOGA_TRAINING_BASELINE_ROOT="$task_baseline" \
GARCILOGA_REVIEW_BASELINE_ROOT="$task_baseline" \
node scripts/compare-training-history.mjs
```

Validaciones permitidas:

- PASS: ocho casos focalizados y las dos comparaciones de historial.
- PASS: diez archivos con Node --experimental-strip-types --test --test-concurrency=2: training-page-performance, review-progress-performance, training-plans, detroid-training-reader, competency-matrix, p0-assigned-position-access, p0-learning-reviewer-access, p0-review-route-guards, learning-ecosystem y enterprise-weighted-learning.
- PASS: Semgrep estricto con las seis reglas originales sobre 2.300 archivos de app/lib, cero hallazgos/errores.
- PASS: build completo de Next.js con compilación, TypeScript y 315/315 páginas estáticas, salida 0; npm exec --ignore-scripts -- next build, heap local 6 GB, dos workers y placeholders originales del CI. Código funcional sin cambios durante el build; su duración no se usa como métrica del producto.
- PASS: escaneo focalizado de los 67 archivos del PR, incluidas altas; cero alertas pendientes usando las exclusiones/allowlist originales sin modificarlas. No sustituye el scanner global histórico fallido.
- PASS: git diff --check.

E2E/Playwright no ejecutados ni configurados. El build se ejecuta directamente con scripts automáticos deshabilitados y las pruebas permitidas relevantes por separado; no se declara ejecutado el agregado prebuild. No se solicitan claves ni cuentas y no se ejecutan operaciones productivas. Los bloqueos remotos de CI y la revisión global de seguridad de los informes anteriores siguen sin resolverse; el escaneo focalizado no los sustituye.

## Entrega y avance

Rama perf/navigation-search-index, PR #686 borrador. Sin merge ni despliegue de estos cambios; no se eluden controles para publicar. El trabajo dependiente de #677 continúa separado.

Inventario anterior: 18/32 unidades. Se añaden dos defectos concretos: unidad 33, columnas no utilizadas del historial; unidad 34, barrido de votos por cada etapa. Con las validaciones locales completadas, el avance es **20/34 = 58,82%**, sin contar E2E. Las auditorías generales de Formación/listas siguen en curso; no se declaran alcanzados INP, LCP, CLS ni menor memoria.
