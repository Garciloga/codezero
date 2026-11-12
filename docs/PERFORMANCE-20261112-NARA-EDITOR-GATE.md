# Respuesta inmediata: guardado del editor de Nara

Continúa [NARA-CAREER-GATE](PERFORMANCE-20261112-NARA-CAREER-GATE.md). Base funcional `54c4fab`. Main comprobado `689c74a`; #677 conserva `3b95b334` y no modifica el editor o su endpoint. Este bloque no depende de migraciones nuevas.

## Archivos y problema corregido

`app/components/nara-publication-editor.tsx`: el guardia de guardado dependía del estado `busy`, que todavía podía ser `false` en dos eventos antes del siguiente commit de React. Ahora una referencia local se adquiere después de validar los datos y antes de actualizar el estado o iniciar HTTP. Permanece adquirida durante el POST y durante el `await onSaved()` que refresca la vista.

Los eventos solapados no envían otro POST ni provocan otro refresco. El `finally` libera la referencia tanto tras éxito como ante errores de HTTP, red o callback. Se conservan el mensaje de error, los campos en caso de fallo, el borrado de campos de creación tras éxito y el cierre de edición después del refresco satisfactorio. No se añaden reintentos automáticos.

El servidor ya comprueba revisión/estado y contenido duplicado. No se reimplementa ni retira esa protección: este cambio evita solicitudes redundantes antes de llegar a ella. Se mantienen exactamente los payloads `draft_create`/`draft_update`, `jobId`, `expectedRevision`, `expectedStatus`, proveedor, cuenta, canal, idioma, fecha y media vacía. No se cambian reglas de aprobación o delegación, flags, permisos, rate limits, endpoint, SQL, pagos o precios. El guardado sigue sujeto a las mismas reglas existentes del servidor, incluida la posible programación interna bajo una delegación ya autorizada. Las pruebas no invocan ese servidor ni proveedores externos.

JSX, CSS, textos, colores, transparencias, animaciones, logos y feedback visual permanecen idénticos. Se conserva el botón “Guardando…” y los controles deshabilitados mientras la acción está pendiente. No se añade `aria-busy` u otro atributo que active estilos globales. No se añade caché o dependencia.

`tests/helpers/nara-editor-fixture.mjs`: ejecuta el editor y sus cierres reales con hooks, HTTP y refresco simulados. Reutiliza el recorrido de elementos y el tick del fixture anterior. Los destinos y borradores son sintéticos. Puede retener `onSaved` para probar que un POST completado no permita otro envío mientras se actualiza la vista.

`tests/nara-editor-first-action.test.mjs`: seis casos nuevos para creación, edición con revisión/estado exactos, errores HTTP/red, fallo del refresco, datos inválidos y destinos ausentes/desconocidos. Comprueba que una validación fallida no bloquee un intento posterior válido, que no haya reintentos automáticos y que los campos sobrevivan a errores.

`scripts/compare-nara-editor-actions.mjs`: compara contra el componente anterior dos envíos del mismo cierre antes de otro render. Comprueba también HTML idéntico de una única acción en los estados inicial, pendiente y completado para creación y edición, sin normalizar atributos o contenido.

## Mediciones reproducibles

| Dos envíos solapados, HTTP simulado | POST antes → después | Refrescos antes → después |
| --- | --- | --- |
| Crear borrador | 2 → 1 | 2 → 1 |
| Editar borrador | 2 → 1 | 2 → 1 |

En la edición, el callback de cierre pasa de dos invocaciones a una en ese fixture. El transporte simulado acepta ambos POST de la versión anterior; el servidor real podría rechazar el segundo por revisión/contenido. Estas cifras **no miden escrituras duplicadas en la base de datos**, cambios de aprobación o envíos a redes. La protección existente del servidor permanece necesaria.

Para una sola acción se mantiene exactamente el HTML en los tres estados, bajo las condiciones del fixture. No se midieron latencia productiva, renderizados reales de React, heap, INP, LCP o CLS; tampoco se certificó interacción táctil en Android.

```sh
git show 54c4fab:app/components/nara-publication-editor.tsx > /tmp/garciloga-nara-editor-before.tsx
node --experimental-strip-types scripts/compare-nara-editor-actions.mjs /tmp/garciloga-nara-editor-before.tsx
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec \
  tests/nara-editor-first-action.test.mjs tests/nara-draft-editor-guards.test.mjs \
  tests/nara-publication-authoring.test.mjs tests/nara-publication-approval.test.mjs \
  tests/nara-publications-first-action.test.mjs
```

## Validaciones permitidas

- **21 casos PASS, cero fallos**, en cinco archivos: seis nuevos, validaciones de authoring y aprobación, guardas del editor/endpoint/esquema y protección existente del escritorio de publicaciones. Las comprobaciones existentes de esquema son estáticas; no se ejecuta SQL remoto.
- Comparador PASS para crear y editar: menos POST/refrescos y HTML de una acción idéntico, sin normalización.
- Semgrep estricto con las seis reglas existentes sobre app/lib: **PASS, salida 0**, 2.305 archivos, cero hallazgos y cero errores.
- Detect-secrets 1.5.0 focalizado en los cuatro archivos de código/pruebas, configuración original: cero hallazgos. No se modifica el escáner, sus exclusiones o el allowlist; los controles globales anteriores no se consideran aprobados por este bloque.
- Build completo Next.js 16.4.3, TypeScript y generación de 315 páginas: **PASS, salida 0**. No hubo cambios de código funcional durante la ejecución. Comando `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes, sin prebuild agregado.
- `git diff --check`: PASS.
- Sin E2E, Playwright, cuentas nuevas, credenciales solicitadas, migraciones o servicios contratados.

## Integración, riesgos y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge ni promoción a producción; siguen pendientes controles globales. E2E no es un requisito de esta entrega.

La exclusión es local a una instancia y una operación pendiente; no coordina pestañas ni sustituye idempotencia/revisión en el servidor. Un error del refresco no implica que el guardado remoto haya fallado: se conserva el contrato existente de reintento explícito, sujeto a revisión y deduplicación del servidor. No se garantiza un snapshot productivo o una escritura exactamente una vez mediante esta referencia. Las peticiones ya iniciadas no se cancelan al desmontar.

Los ajustes de autonomía no se modifican ni se prueban mediante escrituras reales. Este bloque no completa la auditoría general de Nara o sus integraciones.

Inventario previo 36/48. Se añade y cierra localmente la tarea concreta 49: evitar POST y refrescos solapados del editor de borradores, manteniendo validaciones, condiciones de revisión y feedback. Avance local **37/49 = 75,51%**; no equivale a porcentaje de despliegue o certificación productiva. No se añaden unidades por pruebas, diagnóstico o E2E.

Rollback: revertir el commit del bloque. No hay datos, esquema o configuración de servicios que restaurar.

Continuación: [carga de Nara Sales](PERFORMANCE-20261112-NARA-SALES-LOAD.md).
