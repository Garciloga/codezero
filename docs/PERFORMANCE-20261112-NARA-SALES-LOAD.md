# Rendimiento: carga de Nara Sales

Continúa [NARA-EDITOR-GATE](PERFORMANCE-20261112-NARA-EDITOR-GATE.md). Base funcional `e8c5619`. Main comprobado `689c74a`; #677 conserva `3b95b334` y no modifica esta página. No se copian las RPC o migraciones de paginación de cuentas de ese PR.

## Archivos y problema corregido

`app/admin/nara-sales/page.tsx`: antes se esperaban todas las páginas de empresas, después todas las de archivo y por último todos los lotes de evidencias. Ahora hay dos cadenas independientes: empresas seguidas de sus evidencias, y archivo. Se esperan conjuntamente. Las evidencias siguen comenzando únicamente después de conocer todos los IDs de empresas.

Cada cadena mantiene lecturas secuenciales: páginas de 200 para empresas/archivo y lotes de 100 IDs para evidencias. No se lanzan todas las páginas/lotes a la vez. El máximo normal pasa de una a dos lecturas simultáneas por petición; se conserva el total de consultas. Los filtros, proyecciones, orden, límites y códigos de error son idénticos.

Los guardas de personal, rol propietario y sesión de soporte se ejecutan antes de crear el cliente administrativo o iniciar datos. La selección de empresas conserva `source=outbound`; el archivo mantiene su alcance administrativo original. No se amplían permisos ni se añaden lecturas para otros roles. No hay caché compartida.

Una marca local detiene páginas o lotes futuros de la otra cadena después de observar un error. Las peticiones ya iniciadas pueden terminar; el resultado conjunto se rechaza y no se presenta un panel parcial como satisfactorio.

El procesamiento de contactos, prioridad, sugerencias, fuentes, métricas, vistas activas/archivadas, filtros y paginación visible de 30 empresas permanece intacto. JSX, CSS, colores, transparencias, animaciones, logos y formularios no cambian. Tampoco cambian importación, exportación, archivo, integraciones, envío de comunicaciones, permisos, planes o pagos. No se ejecutan Apollo, proveedores de correo ni acciones sobre prospectos.

`tests/helpers/nara-sales-page-fixture.mjs`: ejecuta la página real, los clasificadores reales de contactos y la renderización estática de React. Simula guardas y base de datos con filas sintéticas. Reutiliza el transporte en memoria existente, con barreras de espera para contar rondas, y registra las consultas. No usa navegador o datos privados de clientes.

`tests/nara-sales-page-performance.test.mjs`: seis casos nuevos sobre dependencias y simultaneidad; denegación antes del cliente admin; datos vacíos, filtros y navegación; errores por fuente; detención de lecturas futuras tras fallos con una petición retenida; y techos conservadores de 10.000 filas.

`scripts/compare-nara-sales-page.mjs`: compara HTML completo y el conjunto exacto de consultas contra la página anterior, incluyendo proyecciones, filtros, orden y límites. El orden global de ejecución cambia intencionadamente; se conserva el orden dentro de cada cadena.

## Mediciones locales reproducibles

| Fixture sintético | Consultas antes/después | Rondas antes → después |
| --- | --- | --- |
| Una empresa, una entrada de archivo | 3 / 3 | 3 → 2 |
| Sin empresas, 401 entradas de archivo | 4 / 4 | 4 → 3 |
| 201 empresas y 401 entradas de archivo, varias vistas/filtros/páginas | 8 / 8 | 8 → 5 |

El comparador cubre **16 escenarios**, todos con HTML y consultas idénticos. Incluye vistas activas/archivadas, seis filtros de investigación y navegación a la segunda/última página. El fixture de 201 empresas tiene dos páginas de empresas, tres de archivo y tres lotes de evidencia; el camino dependiente más largo ahora suma cinco rondas.

Las rondas son barreras discretas del transporte simulado, no milisegundos. No disminuyen las filas descargadas o el total de consultas; no se midieron latencia SQL, heap, INP, LCP, CLS o velocidad productiva/Android. No se garantiza una aceleración porcentual a partir de estas cifras.

```sh
git show e8c5619:app/admin/nara-sales/page.tsx > /tmp/garciloga-nara-sales-before.tsx
node --experimental-strip-types scripts/compare-nara-sales-page.mjs /tmp/garciloga-nara-sales-before.tsx
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec \
  tests/nara-sales-page-performance.test.mjs tests/nara-sales-contact-role-suggestions.test.mjs \
  tests/nara-sales-review-queue.test.mjs tests/crm-request-archive-export.test.mjs \
  tests/nara-apollo-harkat-connectors.test.mjs
```

## Validaciones permitidas

- **30 casos PASS, cero fallos**, en cinco archivos: seis nuevos y los existentes de sugerencias, revisión, archivo/exportación y conectores. No se ejecutan peticiones reales a Apollo o proveedores ni SQL remoto.
- Comparador: 16 escenarios PASS, mismo HTML y consultas en todos.
- Semgrep estricto con las seis reglas existentes sobre app/lib: **PASS, salida 0**, 2.305 archivos, cero hallazgos y cero errores.
- Detect-secrets 1.5.0 focalizado en los cuatro archivos de código/pruebas, configuración original: cero hallazgos. No se cambia el escáner, sus reglas, exclusiones o allowlist, ni se da por aprobado un control global pendiente.
- Build completo Next.js 16.4.3, TypeScript y generación de 315 páginas: **PASS, salida 0**. No hubo cambios de código funcional durante la ejecución. Comando `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes, sin prebuild agregado.
- `git diff --check`: PASS.
- Sin E2E, Playwright, cuentas nuevas, credenciales solicitadas, dependencias añadidas, migraciones o servicios contratados.

Se consultó la documentación actual de rangos de Supabase. No se introducen métodos o versiones nuevos del SDK; el comparador verifica el contrato de consultas existente mediante mocks.

## Riesgos, integración y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge o promoción a producción. Los controles globales pendientes continúan abiertos; E2E no es requisito de esta entrega.

No se midió saturación con dos lecturas simultáneas ni consistencia bajo escrituras concurrentes. Las consultas no forman una instantánea transaccional, como ya ocurría antes; la igualdad de salida se comprueba con datasets estáticos. En rutas de error, la otra cadena puede haber realizado lecturas que la versión serial aún no habría iniciado; se impiden páginas/lotes futuros una vez observado el fallo. Las peticiones ya iniciadas y sus retries no se cancelan.

Se mantienen los errores al alcanzar exactamente 10.000 empresas o entradas de archivo. La integridad con límites del Data API inferiores a 200, la posible truncación de las evidencias limitadas a 5.000 por lote y la navegación/paginación general siguen pendientes. Este bloque no certifica que todos los registros productivos se recuperen ni completa la auditoría de Harkat/Nara Sales.

Inventario previo 37/49. Se añade y cierra localmente la tarea concreta 50: eliminar la espera serial entre archivo y la cadena de empresas/evidencias de Nara Sales, con detención de lecturas futuras tras errores. Avance local **38/50 = 76%**; no equivale a porcentaje de despliegue o certificación productiva. No se cuentan pruebas, diagnóstico o E2E como unidades adicionales.

Rollback: revertir el commit funcional. No hay datos o esquema que restaurar.

Continuación: [paginación de evidencias de Nara Sales](PERFORMANCE-20261112-NARA-EVIDENCE-PAGES.md).
