# Orbit X · Internacionalización real de Analítica

**Fecha:** 28/10/2026 · **PR:** #284 · **rama:** `feat/orbit-x-integral-20261028` · **DRAFT, sin fusionar ni desplegar**.

## Qué quedó implementado

1. Cuatro componentes de Analítica con `useLanguage().t`:
   - `app/components/orbit-heatmap.tsx`: vista tabular, tarjetas y modal de evidencia.
   - `app/components/orbit-mobility.tsx`: objetivos editoriales y brechas personales, conservando los campos desconocidos.
   - `app/components/orbit-activity-charts.tsx`: distribución, barras, estados y leyenda; las divisiones de cero se muestran como anchura 0, no `NaN%`.
   - `app/components/orbit-business-trends.tsx`: filtros de tendencia, títulos y advertencias de lectura BI.

2. **67 claves estáticas de interfaz**, completas en **EN/PT/FR**: 201 traducciones de esas claves. Se añadieron además las etiquetas canónicas de distribución y medidas de BI (por ejemplo, personas, eventos y estados), por lo que el catálogo incorpora **75 entradas nuevas por idioma** sin tocar valores privados ni atribuciones laborales.

3. `lib/localization/section.ts`: `/analytics` y sus rutas hijas usan el paquete `analytics`, no el paquete público.
   `app/api/localization/section/route.ts` permite ese valor dentro de su allowlist existente.
   `scripts/localization-sections.mjs` genera el paquete por idioma desde **cuatro fuentes interactivas explícitas** y las 9 etiquetas de DTO; conserva el límite de 230.000 bytes y añade las claves breves `t('...')` que el escáner genérico de español podría omitir.

4. `tests/orbit-x-analytics-localization.test.mjs` exige la cobertura de las cuatro fuentes, las tres lenguas y las etiquetas BI.
   `tests/localization-section-budget.test.mjs` comprueba la ruta, los componentes raíz y el endpoint.
   `docs/orbit-x/qa/mobile-analytics-qa.cjs` contiene **11 escenarios** de SSR/ReactDOM con datos sintéticos, incluyendo cambio de lengua, ausencia de evidencia, revocación de un filtro y barras sin actividades.

## Controles y límites

- Los nombres de competencias procedentes de los registros personales **no se traducen como si fueran texto editorial**; las cifras, los campos desconocidos, los objetivos asignados, las evidencias y los permisos tampoco se recalculan. No hay nuevas APIs de datos, acceso multiempresa ni consultas a Supabase.
- El paquete `analytics` se genera por `prebuild` (no se versionan sus JSON derivados). La carga de idioma se efectúa mediante el `SectionLanguage` existente; para la primera hidratación puede usarse el paquete recibido desde el servidor y luego cambiar al de la ruta.
- Hay más contenido estático por traducir en otras pantallas, incluyendo componentes de presentación del servidor. Esto **no resuelve** los miles de faltantes históricos del proyecto ni acredita el cierre global de internacionalización.
- **Verificación realizada aquí:** 18/18 invariantes de código y diccionario; 16/16 invariantes de conexión de sección; 9/9 rutas evaluadas con la función de `messageSection` y extracción real del patrón 67/67. Son verificaciones aisladas con contenido leído de GitHub, **no** una ejecución de Node, TypeScript, Next, Chrome ni Android.

## Ejecución pendiente en checkout aislado

```bash
node --test tests/orbit-x-analytics-localization.test.mjs tests/localization-section-budget.test.mjs
node scripts/localization-sections.mjs
node docs/orbit-x/qa/mobile-analytics-qa.cjs
npm run typecheck
npm run build
```

El runner visual de `mobile-analytics-qa.cjs` requiere los proveedores aislados `ORBIT_QA_BABEL` y `ORBIT_QA_VENDOR_DIR` configurados según `docs/orbit-x/qa/README.md`; el comando por sí solo no los instala.

**Conteos conservados:** **29/38 (76,3%)** por código y **19/50 (38%)** de checkpoints históricos. `OX-45` sigue parcial. PR DRAFT / NO MERGE / NO DEPLOY, sin producción, Stripe, RLS, flags ni APK pública.

## Gráfica compartida (continuación)

Se agregó `app/components/orbit-chart.tsx` como quinta fuente explícita del catálogo `analytics`, con siete etiquetas adicionales en EN/PT/FR. El alcance interactivo suma **74 claves** por idioma. La gráfica y su tabla solo representan observaciones finitas no negativas; los huecos y la evidencia ausente no se convierten en cero. Hay un nuevo caso SSR preparado para el QA aislado; no se afirma ejecución completa ni se cambia el 76,3% del inventario. Detalles: `docs/orbit-x/CHART-ROBUSTNESS-20261028.md`.
