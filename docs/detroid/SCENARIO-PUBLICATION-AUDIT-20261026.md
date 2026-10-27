# Detroid · Auditoría editorial previa a publicación (candidato aislado)

Corte: 26 octubre 2026. Base: PR #262, commit fd8be3ca651be71040e143ce688a525cc404cf45. **No integrado ni desplegado.**

## Objetivo y frontera de trabajo

Esta rama contiene solo un nuevo analizador puro, pruebas y esta guía. Es trabajo independiente para ayudar a Codex con el futuro laboratorio corporativo (G17/E5, D10); no modifica el motor, API, UI, SQL, autenticación, Stripe, producción, flags ni APK. Su integración con la consola de autor, revisión de rúbricas y políticas de publicación sigue pendiente. No editar estos tres archivos desde otro frente mientras se incorpora.

Archivos:
- `lib/detroid/scenario-publication-audit.ts`
- `tests/detroid-scenario-publication-audit.test.mjs`
- `docs/detroid/SCENARIO-PUBLICATION-AUDIT-20261026.md`

## Contrato

`auditScenarioForPublication(scenario)` reutiliza `validateScenario` del motor y devuelve hallazgos con IDs, sin narrativas, métricas, texto privado, resultados de personas ni puntuaciones.

- `DEAD_DELAYED_EFFECT` (**blocker**): una consecuencia diferida referencia un nodo al que ya no se puede llegar después de elegir la opción que la programó; jamás se aplicará.
- `CONDITIONAL_DELAYED_EFFECT` (**warning**): la consecuencia solo se activaría en algunas rutas posteriores; requiere confirmación editorial, no bloqueo automático.
- `DUPLICATE_CHOICE_LABEL` (**warning**): dos opciones de un mismo nodo tienen el mismo texto normalizado; se pueden confundir.
- Resumen: número de nodos, opciones, cierres, mínimo/máximo de decisiones por ruta y cantidad de recorridos terminados. El conteo usa programación dinámica y se limita a 1,000,000; un valor null significa más rutas, no cero.
- `hasBlockingIssues=false` **no significa publicado, aprobado, seguro, ni QA completo**. Un revisor y la autorización real siguen siendo obligatorios.

No toca fuentes de verdad académicas, no declara competencias, no otorga certificados, no escribe actividad ni hace seguimiento laboral. El editor futuro debe invocarlo solo sobre borradores de escenarios cargados desde una fuente confiable y tras validación de permisos, versión y organización en servidor. Nunca aceptar del cliente el resultado del auditor como prueba de publicación.

## Validación

Se ejecutaron **6/6 pruebas locales PASS** con Node 22 (`--experimental-strip-types`), usando una copia de la función `validateScenario` y del primer capítulo consultadas del repositorio; la prueba con el capítulo actual reporta 24 rutas y cero hallazgos. Esta validación aislada **no equivale** a CI, typecheck, build, Auth/RLS, navegador o pruebas del repositorio integrado.

Codex debe ejecutar sobre la rama ya integrada en un entorno de repositorio real:

```bash
node --test --test-isolation=none tests/detroid-scenario-publication-audit.test.mjs
npm run typecheck
node --test --test-isolation=none tests/detroid-*.test.mjs tests/competency-matrix.test.mjs
npm run build
```

Antes de incorporar, comparar el HEAD del PR #262 y rebasear/cambiar solo este conjunto de archivos. No fusionar automáticamente. Mantener #262 OPEN/DRAFT, sin cambios de producción. El **27% de alcance base D1–D14 se conserva** y el ampliado sigue N/D hasta reconciliación e integración validadas.

## Siguiente conexión de Codex

Integrar en flujo **servidor** del editor: cargar borrador por tenant, exigir permiso de autor/revisor, ejecutar validador, guardar resultado como diagnóstico (no decisión de publicación), bloquear transición a revisión mientras haya blockers, dar opción de corregir warnings y exigir revisión humana diferenciada. Añadir QA de estado concurrente, versión inmutable publicada y aislamiento multiempresa. Evitar otro motor de árboles.
