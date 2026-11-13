# Rendimiento: lectores de Formación y expediente de desempeño

Continuación y avance vigente: [PERFORMANCE-20261111-HOME-INDEX.md](PERFORMANCE-20261111-HOME-INDEX.md).

Continuación del [PR #686](https://github.com/Garciloga/codezero/pull/686), después de REVIEW-HISTORY. Main revisado: `689c74a`; cabeza anterior de la rama: `a1ce655`. Sin migraciones, dependencias, cambios visuales, planes o pagos. No se habilitan funciones ni se modifica configuración productiva.

## Bloque 20 — Un cálculo para los dos contratos de competencias

Commit: `555d998`. Archivos funcionales: `lib/role-training-reader.ts` y `lib/detroid/competency-view.ts`.

readTrainingPerson calculaba competencyProfile para summary y la vista canónica volvía a calcularlo con los mismos datos, perfil y reloj. canonicalCompetencySnapshot aplica el mismo filtro defensivo y calcula una sola vez el resumen; el proyector privado construye la vista canónica a partir de ese resultado. El API público canonicalCompetencyView conserva firma, validación y resultado. No cambia la rúbrica, niveles, evidencia, prioridades, fechas ni versión de contrato. No se acepta un resumen precalculado desde el exterior.

El lector conserva las comprobaciones secuenciales de actor, organización y puesto/persona antes de cargar historia y catálogo en paralelo. No se fusionan ni se omiten las consultas de membresía. Se mantienen cliente de sesión/RLS, filtros de contexto/usuario, todas las columnas del contrato, orden y páginas de 500 filas. El catálogo completo sigue disponible para los selectores. Cada invocación vuelve a consultar y validar; no hay caché compartida.

Comparaciones reproducibles contra a1ce655, con lectores/proyecciones reales y transporte simulado:

| Caso | Rondas antes | Rondas después | Lecturas en ambos | Cálculos completos de competencyProfile |
| --- | ---: | ---: | ---: | --- |
| Empresa | 5 | 4 | 5 | 2→1 |
| Personal | 3 | 2 | 3 | 2→1 |
| Empresa, 501 evidencias y 501 perfiles | 7 | 5 | 7 | 2→1 |

Salidas idénticas: evidencia, summary, competencyView, catálogo, perfil y puesto. Se verifica también que el lector mantiene la identidad de su sesión original. El contador instrumenta llamadas al algoritmo real; no sustituye sus resultados por mocks. Las rondas representan dependencias del transporte simulado, no latencia SQL/TTFB ni una aceleración garantizada del producto. Snapshot describe un conjunto de valores, no una transacción de Postgres.

Pruebas focalizadas: catálogo comienza mientras historia sigue retenida, pero nunca antes de terminar los guards; contexto personal con organization_id null; ambas colecciones paginadas; selección del último perfil; repetición sin caché; revocación entre llamadas; errores sin devolver un perfil vacío; duplicados inmutables; conflicto de ID rechazado y registros futuros excluidos. Las suites existentes comprueban además evidencia autoasistida/revisada, errores críticos, versiones y tiempos inválidos.

Estado: rama/PR, sin main/producción. Riesgos: no se certifican RLS real, consistencia bajo escrituras simultáneas, latencia, memoria o tamaño de JavaScript de este bloque. Consultas ya autorizadas pueden terminar aunque otra falle. Rollback: revertir el commit funcional, sin restaurar datos ni aplicar SQL.

## Bloque 21 — Lecturas independientes del expediente de desempeño

Commit: `555d998`. Archivo funcional: `lib/enterprise-performance-dossier-server.ts`.

Después de las lecturas iniciales de ciclos y planes, se resuelven ciclo actual e IDs de planes. Revisiones, resultados de planes y brechas agregadas se inician entonces en paralelo. Feature flag, workspace, empresa, persona activa y rol se verifican antes de cualquier consulta. Se mantienen proyecciones, filtros, límites y selección de ciclo. No se activa el módulo, no se cambia el RPC agregado ni se consultan comentarios, puntuaciones individuales o identidades de revisores.

Fixture del lector y proyector reales: **4→2 rondas**, mismas cinco lecturas, mismo objeto completo. Las brechas siguen llegando por perf_skills_gap con los mismos parámetros; no se reemplaza por lecturas directas de sus fuentes. El esquema previo sigue siendo una dependencia existente, no se añade ni aplica SQL.

Pruebas: consultas dependientes retenidas demuestran el solapamiento; permisos/flag/persona/empresa rechazados sin lecturas; ausencia de ciclo evita revisiones y RPC; ausencia de planes evita resultados; fallo de ciclos devuelve null; planes/revisiones/resultados/brechas no disponibles conservan sus valores null y gapsIncomplete, sin convertirlos en ceros; rechazos de transporte se propagan. Las suites existentes comprueban aislamiento y proyección de los datos permitidos.

Estado: rama/PR, sin main/producción. Riesgos: no se ha medido capacidad de la base de datos ni validado el RPC en producción en esta continuación. La prueba del transporte no certifica su política de agregación real. Rollback: revertir el commit funcional; no hay cambios de datos/esquema.

## Evidencia y reproducción

- `tests/employee-reader-performance.test.mjs`: seis casos con lectores y proyecciones reales; agenda, sesión y transporte simulados.
- `tests/helpers/employee-reader-fixtures.mjs`: datos sintéticos, filtros/páginas, gates de concurrencia e instrumentación del algoritmo real. El flag del expediente se cambia/restaura solo dentro del proceso de prueba; ninguna configuración externa cambia.
- `scripts/compare-employee-readers.mjs`: cuatro comparaciones manuales contra una revisión anterior; no pertenece al CI automático. Las pruebas permanentes no requieren Git ni un checkout histórico.

```sh
node --experimental-strip-types tests/employee-reader-performance.test.mjs
task_baseline=$(mktemp -d /tmp/garciloga-employee-readers-before.XXXXXX)
git archive a1ce655 | tar -x -C "$task_baseline"
GARCILOGA_EMPLOYEE_READER_BASELINE_ROOT="$task_baseline" \
node --experimental-strip-types scripts/compare-employee-readers.mjs
```

Validaciones permitidas:

- PASS: seis casos focalizados y cuatro comparaciones de valores/rondas/derivaciones.
- PASS: 14 archivos con Node --experimental-strip-types --test --test-concurrency=2: employee-reader-performance, detroid-training-reader, detroid-competency-view, competency-matrix, detroid-competency-evolution, detroid-competency-catalog-reader, prisma-analytics, enterprise-performance-dossier, enterprise-person-dossier, server-page-performance, training-page-performance, p0-learning-reviewer-access, garciloga-evolution-career y garciloga-evolution-monthly.
- PASS: Semgrep estricto con seis reglas originales sobre 2.300 archivos de app/lib, cero hallazgos/errores.
- PASS: build completo de Next.js, compilación y TypeScript, 315/315 páginas estáticas, salida 0. npm exec --ignore-scripts -- next build, heap local 6 GB, dos workers y placeholders originales del CI. Código funcional estable durante el build; su duración no se interpreta como rendimiento del producto.
- PASS: escaneo focalizado de los 74 archivos del PR, incluidas altas; cero alertas pendientes con exclusiones/allowlist originales sin modificarlas. No sustituye el scanner global histórico fallido.
- PASS: git diff --check.

E2E/Playwright no ejecutados ni configurados. Se ejecutan directamente el build y las comprobaciones permitidas relevantes, sin el agregado prebuild ni requisitos de navegador. No se solicitan claves, cuentas ni servicios. La revisión global de seguridad y los fallos remotos de CI de los informes previos no se convierten en aprobados con estas comprobaciones locales.

## Entrega y avance

Rama perf/navigation-search-index, PR #686 borrador; sin merge ni despliegue de estos cambios. No se eluden controles ni se mezcla la integración dependiente de #677.

Inventario anterior: 20/34 unidades. Se añaden la unidad 35, trabajo redundante del lector de Formación, y la 36, cascada de lecturas del expediente de desempeño. Con las validaciones locales completadas, el avance es **22/36 = 61,11%**, sin E2E. Las auditorías generales de empleados/contratos y Formación siguen en curso; no se declaran alcanzados INP, LCP, CLS ni menor memoria.
