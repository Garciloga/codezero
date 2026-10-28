# Orbit X · Analítica personal en móvil · 28/10/2026

PR #284 · rama `feat/orbit-x-integral-20261028` · **DRAFT / NO MERGE / NO DEPLOY**.

## Entrega de código

- `app/components/orbit-heatmap.tsx`: presentación personal en tarjetas para móviles y tabla semántica en escritorio. Ambas superficies leen exclusivamente los mismos `cells` ya autorizados; ninguna agrega datos de compañeros ni consultas nuevas.
- El inspector de competencias guarda una **clave** y resuelve sus valores contra el `cells` **actual**. Si el filtro elimina la competencia, el diálogo se cierra y no retiene un snapshot obsoleto. Conserva retorno de foco cuando el botón todavía existe.
- `app/components/orbit-mobility.tsx`: tabla para escritorio y tarjetas descriptivas para móviles; reutiliza `personalMobility`/`destinationMobility` sin recalcular competencias y sin inventar niveles ante ausencia de evidencia.
- `app/components/orbit-surface.module.css`: breakpoint de 640 px para tarjetas, selección de tabla por tamaño, controles táctiles y disposición adaptativa de filtros/tabs; debajo de 380 px los KPI pasan a una columna.
- `docs/orbit-x/qa/mobile-analytics-qa.cjs`: ocho escenarios de SSR/ReactDOM con DTO sintéticos; incluye apertura táctil, actualización de selección tras cambio de datos, cierre tras revocación y selector de destino.

## Validación y límites honestos

Las comprobaciones del nuevo archivo están **preparadas, no ejecutadas aquí**: la ejecución integrada depende de dependencias y del vendor QA documentado en `qa/README.md`. Para ejecutar en un entorno con dichas dependencias:

```bash
node docs/orbit-x/qa/mobile-analytics-qa.cjs
node --test tests/orbit-x-analytics.test.mjs
```

No se atribuye un PASS a estas suites, a TypeScript, Next build, tests autenticados, medición del layout en Chrome/Android o captura visual. La visibilidad real entre empresas, RLS y la edición de perfiles se mantienen en los lectores/guards existentes; esta entrega no introduce nuevas funciones de acceso a datos.

**Avance por conteo sin cambios: 29/38 (76,3%)**. OX-45 sigue parcial: las demás superficies móviles, contraste y las validaciones Android siguen pendientes. Los checkpoints históricos también permanecen en 19/50 (38%). No confundir cobertura de código con aceptación.

No hay cambios en `main`, publicación Android, flags, pagos, Stripe, Supabase remoto, endpoints ni RLS.
