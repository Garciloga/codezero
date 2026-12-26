# Orbit X · Robustez de gráficas y accesibilidad

Fecha: 2026-10-28. PR #284 (`feat/orbit-x-integral-20261028`). Estado DRAFT, sin despliegue.

## Cambio realizado

- `lib/orbit-analytics.ts` incorpora `chartObservations`: copia cada observación permitida y transforma `null`, `NaN`, `Infinity`, `-Infinity` y valores negativos en ausencia de datos (`null`); **0 se conserva**.
- `app/components/orbit-chart.tsx` usa esa proyección **tanto para el SVG como para la tabla accesible**. Los huecos permanecen desconectados, sin interpolación ni registros inventados. `valid` solo cuenta mediciones numéricas admitidas.
- Escala segura: máximo del dato real válido y del máximo configurado positivo, o del dato válido cuando el máximo configurado es inválido. Se calcula con `reduce` para no desbordar argumentos con series extensas.
- Se traducen al inglés, portugués y francés las siete etiquetas de la gráfica (texto de ayuda, estados vacíos, nombres de columnas). El generador de sección `analytics` incluye también `orbit-chart.tsx`, dentro del alcance aprobado.
- Nuevas regresiones de proyección en `tests/orbit-x-analytics.test.mjs`; localización y escala en `tests/orbit-x-analytics-localization.test.mjs`; un escenario de render SVG + tabla con datos sintéticos en `docs/orbit-x/qa/mobile-analytics-qa.cjs`.

## Evidencia y límites

Se ejecutaron **8/8 comprobaciones aisladas de las funciones originales** `chartObservations` y `chartPath` tras retirar únicamente la firma TypeScript para ejecutarlas en un entorno JS independiente. Cubren la conservación de cero, la no mutación, datos no finitos, negativos, huecos y máximos inválidos. Se revisaron **10/10 invariantes estáticos** sobre los archivos del HEAD de GitHub. El catálogo de los cinco componentes analíticos cubre **74 claves estáticas para cada uno de los tres idiomas**, sin valores faltantes en ese alcance.

Estas verificaciones **no son** un `node --test` del checkout, un `npm run typecheck`, una compilación Next, una prueba en Chrome/Android ni una certificación de seguridad. La suite SSR/ReactDOM requiere el vendor QA; contiene **12 escenarios preparados**, aún no ejecutados aquí.

No se alteran las fuentes canónicas, la sesión, la autorización, los filtros corporativos, el BI, la asignación de roles, la evidencia, Supabase remoto, Stripe, los flags de liberación ni la APK.

**Conteo:** 29/38 implementados (76,3%), seis parciales y tres faltantes. OX-32 permanece implementado, OX-45 continúa parcial; +0,0 puntos por esta corrección. DRAFT / NO MERGE / NO DEPLOY.
