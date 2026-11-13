# Rendimiento: Formación y JavaScript opcional de Pocket

Continuación y avance vigente: [PERFORMANCE-20261111-REVIEW-HISTORY.md](PERFORMANCE-20261111-REVIEW-HISTORY.md).

Continuación del [PR #686](https://github.com/Garciloga/codezero/pull/686), después de POCKET-PRISMA. Base de main revisada: `689c74a` (#690); cabeza anterior de la rama: `775f54d`. No hay migraciones, dependencias nuevas, cambios de permisos, RLS, contratos, planes o pagos. Se conservan estilos, temas, cámaras y cifrado; no se añade caché de datos privados.

## Bloque 16 — Carga de Formación después de autorizar

Commit: `8bf1d79`. Archivo funcional: `app/role-training/page.tsx`.

Se conservan flag, sesión, membresía, bloqueo por puesto asignado y autorización de trainingPerson antes de las lecturas de la página. Después de validar ruta/actividad se cargan en paralelo diploma condicional, refuerzos condicionales, entregas propias y las dos colecciones paginadas de revisión. No cambian proyecciones, filtros, límites, orden, errores de datos/revisión, fallback de refuerzos ni formularios y sus claves. Una actividad inválida se rechaza antes de consultar un diploma innecesario.

Medición con la página real y transporte/hijos simulados, incluyendo las rondas de autorización:

| Contexto | Rondas antes | Rondas después | Consultas en ambos |
| --- | ---: | ---: | ---: |
| Empresa y diploma | 6 | 3 | 6 |
| Empresa, sin diploma | 5 | 3 | 5 |
| Personal, sin diploma | 3 | 2 | 3 |

Las tres comparaciones conservan HTML y props idénticos en fixtures. No son mediciones de TTFB o latencia SQL; no disminuye el número de lecturas en estos casos. Las consultas de revisión mantienen páginas de 500 y orden estable; se comprobaron 501 filas por colección sin truncamiento.

Cuatro casos focalizados PASS: las cinco consultas independientes empiezan aunque el diploma esté retenido; no leen datos antes de autorizar a la persona; flag/anónimo/membresía/persona ausentes; redirección por puesto asignado y denegación del learner sin asignación; contexto personal sin consultas empresariales; rutas/actividades inválidas; errores fatales de diploma, entregas y revisiones; fallback opcional de refuerzos. Los módulos de autorización se simulan aquí; su contrato de puesto asignado y los lectores previos se comprueban además en las suites existentes.

Estado: rama/PR, sin main/producción. Riesgos: no se certifica RLS con sesiones productivas ni el coste de concurrencia en datos reales. Las lecturas ya autorizadas pueden terminar aunque otra rama falle. Rollback: revertir el commit funcional, sin SQL ni restauración de datos.

## Bloque 17 — Carga diferida de avisos y soporte de Pocket

Commit: `b7dd13a`. Archivo funcional: `app/mobile/mobile-toolkit.tsx`.

Avisos y soporte ya se montaban únicamente al abrir su sección, pero sus imports estáticos incorporaban el código al paquete inicial. Ahora se usan React.lazy/Suspense e imports dinámicos estáticos y analizables dentro del Client Component, conservando el mismo guard updatesOpen y las mismas props. La apertura mantiene el feedback nativo de details y añade el estado accesible Cargando… mientras llega cada componente. No cambian el HTML cargado de los componentes ni CSS, temas, permisos o APIs.

Las notas cifradas y el grabador permanecen en imports estáticos: deben seguir disponibles tras perder la conexión una vez cargado Pocket. No se difiere su código ni se altera su ciclo de captura/limpieza. No se modifica el almacenamiento cifrado. Si falla la descarga de uno de los dos módulos opcionales, su import resuelve un panel de error local: no rompe las notas ni el resto de Pocket. Ese fallback permanece hasta recargar la página; no se promete recuperación automática tras volver a tener conexión.

La propuesta next/dynamic pasó build, pero su medición produjo 246.289 bytes originales / 80.757 gzip, frente a 247.241 / 80.639 previos: 118 bytes gzip más. Se descartó por no justificar mejora de transferencia. Dos builds intermedios se interrumpieron voluntariamente al preservar notas offline y añadir el fallback; no se cuentan como PASS de la versión final. La medición final corresponde a React.lazy/Suspense con el manejo de fallo.

Tres pruebas focalizadas PASS, usando React.lazy/Suspense reales, agenda de hooks e imports simulados: con la sección cerrada no se solicitan módulos diferidos; al abrir se solicitan exactamente dos y se muestra el feedback; al resolver se conservan accountId y requestId; cerrar desmonta los tres componentes opcionales como antes; reabrir reutiliza los dos módulos cargados; el grabador sigue montado; el fallo simulado de ambas descargas conserva notas y video. No equivalen a observar peticiones reales, hidratación ni permisos de hardware.

Medición final del build real (Node 24.22.1, Next 16.4.3):

| Chunks declarados para MobileToolkit | Antes, 775f54d | Después, React.lazy con fallback |
| --- | ---: | ---: |
| Bytes originales | 247.241 | 241.962 |
| Bytes gzip local | 80.639 | 79.319 |
| Cantidad de chunks | 6 | 7 |

Reducción del corpus medido: **5.279 bytes originales y 1.320 bytes gzip**. Incluye código compartido y runtime; no es el total de la página ni el tráfico efectivo del navegador. Hay un chunk declarado adicional y dos módulos descargables al abrir la sección; se difiere código y disminuyen bytes, pero no se garantiza menos latencia ni menos solicitudes. La compresión/caché de producción y el coste de abrir la sección requieren medición real. No se afirma una aceleración proporcional ni menor memoria.

Estado: rama/PR, sin main/producción. Riesgos: abrir por primera vez avisos/soporte requiere descargar sus chunks; no se certifica la recuperación de fallos de descarga en Android. Las notas permanecen estáticas para conservar su disponibilidad offline previa. Rollback: restaurar imports estáticos; no hay datos que restaurar.

## Evidencia reproducible

- `tests/training-page-performance.test.mjs` y `tests/helpers/training-page-fixture.mjs`: página real y consultas/control de dependencias simulados, sin SQL ni credenciales.
- `tests/pocket-lazy-tools.test.mjs`: cierres y render reales del toolkit, con hooks/imports simulados; sin navegador.
- `scripts/compare-training-page.mjs`: comparación manual contra un árbol anterior; no está en el CI automático.
- `scripts/measure-pocket-client-chunks.mjs`: lee el manifiesto generado por Next y suma los chunks JS únicos declarados para MobileToolkit, tanto bytes originales como gzip local. No inicia Next ni contacta producción. Los chunks comunes se cuentan una vez por medición; la transferencia real depende de caché/compresión y otros componentes.

```sh
node tests/training-page-performance.test.mjs
node tests/pocket-lazy-tools.test.mjs
task_baseline=$(mktemp -d /tmp/garciloga-training-before.XXXXXX)
git archive 775f54d | tar -x -C "$task_baseline"
GARCILOGA_TRAINING_BASELINE_ROOT="$task_baseline" node scripts/compare-training-page.mjs
node scripts/measure-pocket-client-chunks.mjs .next
```

Para reproducir el antes/después de chunks, compilar cada revisión en un directorio independiente con las mismas dependencias, versión de Node/Next y placeholders del CI, y pasar su directorio .next al script. La lectura inicial se tomó del build completo validado anterior antes de editar los imports. El script no necesita secretos ni una sesión real.

Validaciones permitidas:

- PASS: siete casos focalizados y tres comparaciones de Formación.
- PASS: 14 archivos con Node --experimental-strip-types --test --test-concurrency=2: training-page-performance, pocket-lazy-tools, p0-assigned-position-access, training-plans, detroid-training-reader, competency-matrix, mobile-pocket-priorities, mobile-toolkit-contract, mobile-support-evidence, mobile-notice-links, mobile-offline-crypto, mobile-native-security, mobile-capture-contract y pocket-prisma-loader-performance.
- PASS: Semgrep estricto original, seis reglas sobre 2.300 archivos de app/lib, cero hallazgos/errores.
- PASS: build definitivo con React.lazy y fallback, compilación, TypeScript y 315/315 páginas estáticas, salida 0. npm exec --ignore-scripts -- next build, heap local 6 GB, dos workers y placeholders existentes del CI. El código funcional permaneció estable durante el build. El tiempo del ejecutor no mide el rendimiento del producto.
- PASS: escaneo focalizado de los 62 archivos del PR, incluidas altas; cero alertas pendientes usando las exclusiones/allowlist originales sin modificaciones. No sustituye el scanner global histórico fallido.
- PASS: git diff --check.

E2E/Playwright no ejecutados ni configurados. Se usa el comando directo de build con scripts automáticos deshabilitados y las pruebas permitidas relevantes por separado; no se declara ejecutado el prebuild agregado. No se modifican controles de seguridad. Los fallos remotos de CI y el scanner global histórico siguen pendientes, según los informes anteriores.

## Entrega y avance

Rama perf/navigation-search-index, PR #686 borrador. No se fusiona ni despliega con validaciones críticas pendientes; las dependencias de #677 siguen separadas. No hay servicios nuevos ni compras.

Inventario anterior: 16/31 unidades. La cascada de Formación añade la unidad concreta 32, completada localmente. La unidad 17 original, medir JavaScript y reducir cargas justificadas, se cuenta completada localmente por la medición reproducible y reducción de los chunks de Pocket; no equivale a auditar el JavaScript de todas las rutas. Con las validaciones locales aprobadas, **18/32 = 56,25%** de desarrollo confirmado, sin contar E2E. Las auditorías generales de Formación y Pocket continúan; no se declaran alcanzados INP, LCP o CLS ni menor memoria.
