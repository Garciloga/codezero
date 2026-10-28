# Orbit X · Analítica personal en móvil · 28/10/2026

PR #284 · rama `feat/orbit-x-integral-20261028` · **DRAFT / NO MERGE / NO DEPLOY**.

## Entrega de código

- `app/components/orbit-heatmap.tsx`: presentación personal en tarjetas para móviles y tabla semántica en escritorio. Ambas superficies leen exclusivamente los mismos `cells` ya autorizados; ninguna agrega datos de compañeros ni consultas nuevas.
- El inspector de competencias guarda una **clave** y resuelve sus valores contra el `cells` **actual**. Si el filtro elimina la competencia, el diálogo se cierra y no retiene un snapshot obsoleto. Conserva retorno de foco cuando el botón todavía existe.
- `app/components/orbit-mobility.tsx`: tabla para escritorio y tarjetas descriptivas para móviles; reutiliza `personalMobility`/`destinationMobility` sin recalcular competencias y sin inventar niveles ante ausencia de evidencia.
- `app/components/orbit-surface.module.css`: breakpoint de 640 px para tarjetas, selección de tabla por tamaño, controles táctiles y disposición adaptativa de filtros/tabs; debajo de 380 px los KPI pasan a una columna.
- `docs/orbit-x/qa/mobile-analytics-qa.cjs`: doce escenarios de SSR/ReactDOM con DTO sintéticos; incluye apertura táctil, actualización de selección tras cambio de datos, cierre tras revocación y selector de destino.

## Validación y límites honestos

Las comprobaciones del nuevo archivo están **preparadas, no ejecutadas aquí**: la ejecución integrada depende de dependencias y del vendor QA documentado en `qa/README.md`. Para ejecutar en un entorno con dichas dependencias:

```bash
node docs/orbit-x/qa/mobile-analytics-qa.cjs
node --test tests/orbit-x-analytics.test.mjs
```

No se atribuye un PASS a estas suites, a TypeScript, Next build, tests autenticados, medición del layout en Chrome/Android o captura visual. La visibilidad real entre empresas, RLS y la edición de perfiles se mantienen en los lectores/guards existentes; esta entrega no introduce nuevas funciones de acceso a datos.

**Avance por conteo sin cambios: 29/38 (76,3%)**. OX-45 sigue parcial: las demás superficies móviles, contraste y las validaciones Android siguen pendientes. Los checkpoints históricos también permanecen en 19/50 (38%). No confundir cobertura de código con aceptación.

No hay cambios en `main`, publicación Android, flags, pagos, Stripe, Supabase remoto, endpoints ni RLS.

## Actualización de idioma y distribuciones (28/10)

Se conectaron los cuatro componentes interactivos de Analítica al `useLanguage` real. Las etiquetas de mapa de calor, movilidad, actividades y tendencias BI cuentan con 67 claves estáticas traducidas en EN/PT/FR, además de sus medidas y estados canónicos. Se creó un paquete de traducciones `analytics` limitado a esos componentes (generado en `prebuild`) y se añadió el guard contra `NaN%` para grupos sin actividades. Ver `docs/orbit-x/I18N-ANALYTICS-20261028.md`.

Las 12 comprobaciones de SSR/ReactDOM siguen sin ejecutarse aquí; se añadieron pruebas Node del catálogo y contrato de rutas. El indicador de entregables sigue en 29/38 (76,3%), con OX-45 parcial.

## Gráficas verificables (continuación)

Se añadió `chartObservations` para filtrar mediciones no finitas o negativas como datos ausentes, conservando valores cero reales. El SVG y la tabla del componente comparten observaciones depuradas; la escala deja de recortar resultados cuando el máximo recibido sea incorrecto. El caso sintético adicional de QA cubre NaN, infinito, negativos y cero. Ver `docs/orbit-x/CHART-ROBUSTNESS-20261028.md`.
