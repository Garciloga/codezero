# Rendimiento: Asistencia y expediente del empleado

Continuación y avance vigente: [PERFORMANCE-20261111-LEAVE-ACTIONS.md](PERFORMANCE-20261111-LEAVE-ACTIONS.md).

Continuación del PR [#686](https://github.com/Garciloga/codezero/pull/686). Base inicial: `main` `08ea763`; durante la validación se integró #687 en `main` (`b926d3c`). Se sincronizó mediante merge `9968b0a` y se repitieron las comprobaciones contra esa base. Implementación inicial: `09ff2e6`. Este PR no introduce migraciones ni dependencias nuevas, ni modifica diseño, permisos, RLS o condiciones comerciales. Las migraciones incorporadas por #687 se conservan sin cambios.

## Bloque 9 — Consultas de Configuración según su vista

Archivo: `app/asistencia/configuracion/page.tsx`.

La vista de supervisor/gerente solo utiliza ajustes generales, sucursales, empleados y turnos. Deja de consultar proyectos, geocercas, calendarios, políticas y asignaciones que únicamente se renderizan para administradores. Estos conservan sus once lecturas y todas las secciones/formularios. Se proyectan las cinco columnas de ajustes realmente usadas, sin descargar organization_id/updated_at innecesariamente. El guard de manager y edición se ejecuta antes de cualquier consulta; no se concede ni revoca ningún permiso.

Medición local: **9→4 consultas** para el supervisor; administrador **11→11**. HTML idéntico al código anterior en ambas vistas con los mismos datos/componentes simulados. No se atribuye una mejora de latencia real o tamaño de bundle.

Pruebas: rol supervisor, administrador, denegación de edición sin lecturas, proyección y filtro por empresa. PASS; build y Semgrep finales PASS. Estado de entrega: rama/PR, sin main/producción. Riesgo pendiente: no se ha verificado una sesión real de supervisor en producción. Rollback: revertir el commit, sin SQL ni restauración de datos.

## Bloque 10 — Firmas acotadas a periodos visibles

Archivo: `app/asistencia/page.tsx`.

Antes se leían todas las firmas históricas del empleado aunque la pantalla muestra como máximo dos periodos OPEN/IN_REVIEW. Ahora la consulta usa solo los IDs de esos periodos después de aplicar el mismo límite contractual. Sin periodos visibles no hay consulta de firmas. El filtro de empleado y las políticas RLS permanecen intactos. El esquema del repositorio ya define PK `(period_id,employee_id)`; no se propone un índice duplicado ni se afirma haber medido un plan productivo.

La lectura de periodos y su continuación de firmas se solapan con tarjetas, avisos, correcciones y sesiones: las firmas dependen de los periodos, pero no esperan a las otras cuatro lecturas. Una prueba detectó esa espera innecesaria en la primera implementación; la versión final la elimina. No se promete menos latencia en cada caso: hay una dependencia real de periodos antes de acotar las firmas.

Fixture: **1.202 filas históricas→2 filas pertinentes**. Con un máximo simulado de 1.000 filas, la lectura anterior podía omitir las firmas actuales y mostrar PENDING. La nueva conserva EMPLOYEE_SIGNED y SUPERVISOR_APPROVED. Sin periodos o fuera de vigencia contractual: **1→0 consultas** de firmas. No es una medición de red/SQL productiva.

Pruebas: estados correctos, IDs visibles, filtro de empleado, ausencia de periodos, fin del contrato, truncamiento de historia y solapamiento con una lectura de tarjetas retenida mediante promesa. HTML idéntico al anterior cuando la respuesta previa estaba completa. PASS; build y Semgrep finales PASS. Estado: rama/PR. Riesgos: Android físico, RLS con sesiones reales y latencia de base de datos no se certifican. Rollback: revertir el commit, sin modificar firmas almacenadas.

## Bloque 11 — Lecturas paralelas después de autorizar el expediente

Archivo: `app/teams/[organizationId]/person/[userId]/page.tsx`.

Después de comprobar organización, persona y acceso individual, equipos, decisiones, prácticas, expedientes y formación se inician en paralelo. Las lecturas dependientes (nombres de asignaciones, unidades, guías y refuerzos) se mantienen en una segunda etapa. Conservan los predicados de feature flags, admin/owner o responsable directo, límites, filtros y fallbacks anteriores.

Comparación controlada: **8→2 rondas externas de espera** de la página, con las mismas consultas, HTML y propiedades de revisión. No cuenta las rondas SQL internas de cada loader ni representa TTFB/INP. No se leen datos antes del guard ni se introduce caché global.

Pruebas: se inician las seis lecturas independientes antes de liberar la primera etapa; revisiones completas y nombres de cursos; filtros empresa/persona; usuario rechazado sin lecturas privilegiadas; módulos apagados sin consultas; responsable directo conserva revisiones; permiso de ver equipo permite ver el expediente pero no leer respuestas privadas de formación. PASS; build y Semgrep finales PASS. Estado: rama/PR. Riesgo pendiente: paridad observada con contexto y transporte simulados, sin aceptación productiva multirol. Rollback: revertir el commit.

## Evidencia y reproducción

- `tests/server-page-performance.test.mjs`: diez casos de páginas reales con consultas/componentes simulados; sin Git, credenciales ni navegador requeridos para las pruebas permanentes.
- `tests/helpers/page-query-fixture.mjs` y `tests/helpers/server-page-fixtures.mjs`: thenables de consulta y datos sintéticos; no ejecutan SQL ni contactan proveedores. No equivalen a comprobar RLS real.
- `scripts/compare-server-pages.mjs`: cuatro comparaciones opcionales de HTML, props, filas y dependencias contra un árbol anterior suministrado por el operador; no forma parte del CI automático.

Comandos permitidos ejecutados:

```sh
node tests/server-page-performance.test.mjs
node --experimental-strip-types --test --test-concurrency=2 \
  tests/server-page-performance.test.mjs tests/workforce-member-module-permissions.test.mjs \
  tests/internal-time-tracking-navigation.test.mjs tests/employee-360-parity-contract.test.mjs \
  tests/enterprise-person-dossier.test.mjs tests/enterprise-performance-dossier.test.mjs \
  tests/draft-practice-flow.test.mjs tests/central-settings-hub.test.mjs \
  tests/garciloga-visual-2-1-responsive.test.mjs
```

Resultado final: nueve archivos PASS. También pasan cuatro archivos del motor de asistencia: time-tracking-engine, time-tracking-navigation, time-tracking-config y mx-attendance-compliance. El caso contractual y la independencia de firmas se comprobaron en la ejecución focalizada final. Dos expectativas estáticas antiguas buscaban literalmente `await createAdminSupabase()` y `const pendingPractices=...`; se adaptaron a Promise.all, conservando el predicado de autorización y reforzando que todas las lecturas administrativas ocurran después del guard. No se eliminó ningún control.

Reproducción de la comparación local:

```sh
task_baseline=$(mktemp -d /tmp/garciloga-pages-before.XXXXXX)
git archive b926d3c | tar -x -C "$task_baseline"
GARCILOGA_PAGE_BASELINE_ROOT="$task_baseline" node scripts/compare-server-pages.mjs
```

La primera comparación usó una copia aislada de `08ea763`, equivalente a `5efa36d` en los tres archivos. La comparación final usa `b926d3c` e incluye los componentes nuevos de #687; las cuatro comparaciones pasan. El primer prototipo intentó invocar Git desde Node y encontró EPERM en el sandbox; se separó la preparación externa del árbol de la prueba, sin requerir Git histórico en el CI ni ampliar permisos del test.

- Build final PASS: compilación, TypeScript y **315/315 páginas estáticas**, salida 0. `npm exec --ignore-scripts -- next build`, heap local 6 GB, dos workers y los placeholders existentes del CI. Fuente funcional sin cambios durante el build final. Se completaron dos builds antes de la sincronización; el resultado aquí indicado corresponde al build completo posterior a #687.
- Semgrep estricto final PASS: seis reglas sobre **2.289 archivos**, cero hallazgos/errores.
- Scanner focalizado sobre los **42 archivos** del PR: PASS, cero alertas pendientes con exclusiones/allowlist originales, sin modificarlas. El scanner global histórico contra `08ea763` dio FAIL: 4.277 alertas en esa base y tres adicionales en catálogos públicos generados de la rama; no es un recuento de la nueva base `b926d3c`; no se declara saneado ese conjunto ni se repite una auditoría global sin cambios relevantes.
- `git diff --check`: PASS.
- Workflow de seguridad y comprobaciones automáticas permitidas intactos. La revisión YAML del conjunto de rutas modificadas no encontró pasos de navegador que se ejecuten automáticamente para este PR. No se ejecutó Playwright ni E2E y no se despacharon workflows manuales.

Se revisó también la carga existente: Next ya optimiza lucide-react por defecto; el recorrido del simulador ya usa dynamic import y los motores de código ya se montan al ejecutar. Los PNG públicos más grandes son iconos PWA de unos 14 KB. No se duplican esas optimizaciones ni se cambia el formato de iconos/logotipos sin una mejora justificada. **No se afirma reducción nueva de JavaScript, INP, LCP o CLS.**

## Compatibilidad con #687

Se conservan el formulario de solicitud de horas extra y el editor de aprobadores. La lectura administrativa nueva de tt_approval_settings se ejecuta dentro de Promise.all, después del guard y con el mismo filtro de organización; una prueba retiene esa consulta y comprueba que las otras diez ya comenzaron. Administradores mantienen 11 consultas, ahora sin esa espera secuencial inicial.

Consulta de catálogos de producción, sin leer registros empresariales ni ejecutar DDL: existen la tabla y las tres funciones principales de horas extra; los cuerpos de las funciones coinciden con la última migración del repositorio. Las tres versiones esperadas no figuran con esos identificadores en el historial. Esto requiere reconciliación de historial/esquema antes de reaplicar SQL; no certifica todas las columnas, triggers ni el comportamiento productivo. No se aplicaron migraciones. Vercel mostró un deployment de producción READY de `b926d3c`, procedente de #687, no de este trabajo.

## Estado y avance

Los tres bloques tienen pruebas locales y build aprobados y se publican en el PR #686 como borrador. No están fusionados ni desplegados. Persisten los límites remotos documentados en el informe anterior; no se convierten en PASS ni se eluden controles. #677 conserva su dependencia de las cuatro migraciones Harkat pendientes en producción; no se extrae su cola offline ni se modifica la captura. El cambio de lectura en `app/asistencia/page.tsx` comparte archivo con #677, pero no altera su hunk pendiente de props de Checada: deberá revalidarse al combinar ambos PR.

El inventario pasa explícitamente de 24 a **27 unidades** por tres defectos concretos nuevos: 25, lecturas administrativas no usadas; 26, firmas históricas no acotadas; 27, cascada de carga del expediente. No se cuentan E2E. Tras las validaciones, **12/27 = 44,4% de desarrollo confirmado**. Las auditorías generales de empleados/contratos y Time Tracking siguen en curso; estos bloques no declaran completos los módulos ni la plataforma, y el avance no mide madurez productiva.
