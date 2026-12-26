# Orbit X · OX-06 · Evidencia de segunda consolidación CSS

**Fecha:** 28/10/2026 · **Rama:** `feat/orbit-x-f1-design-system` · **PR:** #285 DRAFT.

## Cambios de código

`app/globals.css` importa `app/vivo.css` antes de `app/custom-appearance.css`. Se retiraron **tres colores antiguos que la capa posterior reescribe con soporte para preferencias del usuario**. Se conservaron íntegros los fondos de origen y las reglas de color personalizable posteriores:

| Selector | Declaración anterior retirada | Color que permanece en Custom Appearance |
|---|---|---|
| `html[data-design="vivo"] .btn.accent` | `color:var(--vivo-sidebar)` | `var(--vivo-selected-text,var(--vivo-sidebar))` |
| `html[data-design="vivo"] .vivo-kpis .accent` | `color:var(--vivo-sidebar)` | `var(--vivo-selected-text,var(--vivo-sidebar))` |
| `html[data-design="vivo"] .public-dark` | `color:#fff` | `var(--vivo-sidebar-text,#fff)` |

Se agregó una prueba de regresión a `tests/orbit-x-design-system.test.mjs` que verifica el orden real de importación, la desaparición de las tres declaraciones antiguas, la preservación de los tres fondos y la persistencia de los tres colores configurables, utilizando el analizador del propio repo.

## Mejoras del auditor

`scripts/orbit-x-style-audit.mjs` agrega en `hotspots[]` y `repeatedValueHotspots[]` las siguientes evidencias por aparición: `filename`, `line`, `value`, `important`, con un máximo de 16 localizaciones y `locationsTruncated` para evitar respuestas desmesuradas. **No elimina CSS ni supone que dos estilos computados son iguales.** Se añadió otra prueba de regresión de localizaciones, valores, prioridad y límite del muestreo.

**Verificaciones aisladas con contenido real de GitHub:** dos nuevos cuerpos de prueba 2/2 PASS. Auditoría de una muestra de **8 hojas CSS**: 605 declaraciones; **2 conflictos de valores** y **1 repetición de valor**. Antes de esta eliminación la misma muestra tenía 608 declaraciones y 5 conflictos. Son cifras de muestra, no de todas las hojas.

## Conflictos que no deben eliminarse automáticamente

- `html[data-design="vivo"] .vivo-logo` — `font-family` diferente entre `vivo.css` y `executive-structure-20261022.css`. **Conservar logotipo original**.
- `html[data-design="vivo"] .vivo-sidebar nav a[aria-current="page"]` — color de menú activo distinto entre Executive Structure y Custom Appearance. Unified también define el color pero solo dentro de media de escritorio. **No eliminar sin comprobar móvil, tema personalizado y colores de accesibilidad**.

La hoja `app/design-system-20261022.css` repite `font-family:var(--fuente-cuerpo)` sobre el body. Se conserva porque puede actuar como fallback frente a reglas intermedias; idéntico valor no garantiza equivalencia de cascada al eliminarlo.

**Límite:** no se ha ejecutado `node --test` en checkout completo, `next build`, CSS computado real ni Android WebView. El PR #285 sigue en borrador; OX-06 permanece **partial**. Sin merge, despliegue ni cambios en Stripe/Supabase/GitHub Actions.
