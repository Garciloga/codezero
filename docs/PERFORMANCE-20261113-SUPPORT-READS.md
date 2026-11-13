# Rendimiento: carga de casos de soporte

Continúa [NARA-ROSTERS](PERFORMANCE-20261113-NARA-ROSTERS.md). Base funcional `689b89b`. Main comprobado `689c74a`; #677 conserva `3b95b334` y no modifica estas páginas. No hay dependencia de migraciones nuevas.

## Archivos y problema corregido

`app/help/tickets/page.tsx`: perfil e historial de tickets se leían uno después del otro pese a depender únicamente del usuario ya autenticado. Ahora se esperan conjuntamente, después de `auth.getUser()` y de la redirección si no hay usuario. Se mantienen los filtros por ID de perfil/usuario, las columnas, el orden y el límite de 50 casos.

`app/help/tickets/[id]/page.tsx`: se mantienen primero la validación del ID, la autenticación y la consulta del ticket con **ambos** filtros `id` y `user_id`. Si no existe o pertenece a otra cuenta no se inicia ninguna lectura secundaria. Solo después de esa comprobación se solapan perfil, snapshot opcional de etiqueta de plan, mensajes, contexto de idioma e historial opcional de eventos.

Se conservan las condiciones que limitan controles e historiales a sandbox, todos los filtros, proyecciones, límites, orden y fallbacks. Las etiquetas de plan siguen usando el helper de presentación existente; no se cambia ningún plan, suscripción, pago, precio o dato persistido. Tampoco cambian mutaciones, formularios, nonce aleatorio de solicitud, clasificación de tickets, permisos, RLS o aislamiento. No se añade caché compartida.

JSX, CSS, textos, colores, transparencias, logos, animaciones, enlaces y campos de formularios permanecen intactos. Los tickets cerrados siguen sin formulario de respuesta. La revisión aplicó la guía React/Next de lecturas independientes y comprobó que la concurrencia no atraviese los guardas de autorización; no se añade memoización o dependencia.

`tests/helpers/support-ticket-load-fixture.mjs`: ejecuta páginas y SDK reales con HTTP, autenticación, contexto de idioma y componentes de traducción simulados. Retiene una consulta de ticket para comprobar el orden de autorización. Usa barreras de scheduling para contar rondas y un UUID fijo solo en el fixture para comparar el HTML. Los flags de sandbox se simulan temporalmente en el proceso de prueba y se restauran; no se cambia configuración del despliegue.

`tests/support-ticket-load-performance.test.mjs`: siete casos nuevos sobre carga conjunta, guardas, flags/scopes opcionales, fallbacks, tickets cerrados y rechazo del lector de idioma. Se comprueban IDs inválidos, sesión ausente, ticket de otra cuenta, errores de la consulta inicial y ausencia de consultas secundarias en esos casos. También se mantienen props del formulario de Nara y consumo del UUID.

`scripts/compare-support-ticket-load.mjs`: compara diez escenarios contra las dos páginas anteriores. Comprueba HTML exacto, URLs completas de consultas, props del componente secundario, número de autenticaciones y UUID. No normaliza el HTML; la aleatoriedad y los componentes externos a las páginas están simulados de igual forma en ambos lados.

## Mediciones locales reproducibles

| Escenario | Consultas directas de la página antes/después | Lectores de idioma | Rondas antes → después |
| --- | --- | --- | --- |
| Listado, incluido fallback de perfil/historial | 2 / 2 | 0 | 2 → 1 |
| Detalle normal o cerrado | 3 / 3 | 1 | 4 → 2 |
| Detalle sandbox con ambos historiales | 5 / 5 | 1 | 5 → 2 |

Las rondas modelan las consultas directas y una espera del helper de idioma; excluyen la autenticación inicial común y el trabajo interno real de traducción/locale. El fixture no mide las consultas internas del helper o los componentes simulados. No son milisegundos ni el total de viajes reales de producción. No se reducen consultas, filas, tamaño de JS o payload en este bloque. No se midieron INP, LCP, CLS, heap o velocidad en Android.

Los diez escenarios conservan HTML y consultas idénticos, incluidos fallbacks de errores, flags sandbox y el formulario ausente para tickets cerrados. El caso con fallo del idioma sigue rechazando la página, sin elegir otro idioma por inferencia.

```sh
git show 689b89b:app/help/tickets/page.tsx > /tmp/support-list-before.tsx
git show '689b89b:app/help/tickets/[id]/page.tsx' > /tmp/support-detail-before.tsx
node --experimental-strip-types scripts/compare-support-ticket-load.mjs /tmp/support-list-before.tsx /tmp/support-detail-before.tsx
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec \
  tests/support-ticket-load-performance.test.mjs tests/p0-support-ticket-history.test.mjs \
  tests/nara-support-rls.test.mjs tests/nara-02-ticket.test.mjs tests/support-operator-lifecycle.test.mjs
```

## Validaciones permitidas

- **21 casos PASS, cero fallos**, en cinco archivos: siete nuevos y las pruebas existentes de etiquetas históricas, borradores Nara, guardas del flujo de operadores y aislamiento de soporte.
- La prueba RLS existente ejecuta las migraciones de tickets/mensajes/FAQ en PGlite local con identidades sintéticas; comprueba aislamiento entre dos actores y bloqueo anónimo/escrituras directas. No crea cuentas reales, no aplica SQL remoto y no certifica todas las tablas/borradores de producción.
- Comparador final: diez escenarios PASS, mismo HTML/consultas/props y mismos recuentos de autenticaciones/UUID.
- Semgrep estricto con las seis reglas existentes, app/lib: **PASS, salida 0**, 2.306 archivos, cero hallazgos y cero errores.
- Detect-secrets 1.5.0 focalizado en los cinco archivos de código/pruebas, configuración original: cero hallazgos. No se cambia escáner, reglas, exclusiones o allowlist, ni se da por aprobado el control global pendiente.
- Build completo Next.js 16.4.3, TypeScript y generación de 315 páginas: **PASS, salida 0**. No hubo cambios de código funcional durante la ejecución. Comando `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y placeholders existentes, sin prebuild agregado.
- `git diff --check`: PASS.
- Sin E2E, Playwright, credenciales solicitadas, SQL de producción, migraciones, dependencias o servicios añadidos.

## Integración, riesgos y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge o promoción a producción. Los controles globales pendientes siguen abiertos; E2E no es requisito de entrega.

La concurrencia aumenta después de los guardas; no se midió saturación. Ante un rechazo de transporte/helper, otras lecturas independientes pueden haberse iniciado y no se cancelan. Los errores devueltos como resultado de consulta mantienen sus fallbacks existentes. Las consultas no son una instantánea transaccional y pueden observar cambios concurrentes, como antes.

No se verificó producción, navegación táctil o traducción completa en navegador. Los historiales opcionales de sandbox solo se ejercitan con mocks y revisión estática; no se aplican sus borradores SQL ni se habilitan en producción. Los límites existentes de mensajes/historial no se rediseñan en este bloque. La auditoría general de soporte sigue abierta.

Inventario previo 41/53. Se añade y cierra localmente la tarea concreta 54: eliminar esperas seriales de lecturas independientes en listado y detalle de soporte sin adelantar datos antes de autorización. Avance local **42/54 = 77,78%**; no equivale a porcentaje de despliegue o certificación productiva. No se cuentan pruebas, diagnóstico o E2E como unidades adicionales.

Rollback: revertir el commit funcional. No hay datos, esquema o configuración de servicios que restaurar.

Continuación: [lecturas del Centro de ayuda](PERFORMANCE-20261113-HELP-READS.md).
