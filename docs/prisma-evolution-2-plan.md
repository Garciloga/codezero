# Prisma Evolution 2.0 — Auditoría Fase 1 y plan

Base: PR #432 (`feat/position-specific-causal-trees-20261102`, `ddc1687`). Todo sigue en **draft / OFF**: no se enruta a usuarios.

## Diagnóstico

| Área | Estado real |
|---|---|
| Motor Detroid (`lib/detroid/engine.ts`) | Operativo, idempotente por `requestId`, determinista. Sin cambios. |
| Compilador / runtime anual (`narrative/`) | Operativo; 12 temporadas, hooks por mes, replay determinista. |
| `position-trees.ts` (PR #432) | 16 × 6 = 96 capítulos **plantilla**: solo variaban tema, acciones y métrica; los textos de nodos eran idénticos entre puestos. Hooks solo a +2 etapas. |
| Analítica agregada | Función pura con supresión `<5`; **sin** endpoint, auth ni RLS. |
| UI de árbol por puesto | **No existe** (solo docs de UX). |
| CI de GitHub | Los 3 workflows del SHA `ddc1687` fallaron en ~3 s: los jobs terminaron sin ejecutar pasos. El runner no arrancó (límite/facturación de Actions de la cuenta); **no es un fallo del código**. BLOQUEADO hasta que el propietario lo revise en Settings → Billing. |

## Incremento implementado (Fase 1→2)

- `lib/prisma-evolution/position-profiles.ts`: por puesto, empresa, 3 personajes, 3 KPI, dilema ético, dependencias, rúbrica de 3 criterios y una "sombra larga" (atajo del mes 1 con ecos en meses 3/6/9/12). Seis niveles de dificultad con nombre.
- `position-trees.ts`: los nodos usan el perfil (personajes, KPI, ética desde la etapa 2); la etapa 1 planta `<puesto>_long_shadow` con 4 hooks; `traceLongShadow()` rastrea el eco hasta el evento exacto que lo provocó, solo muestra meses alcanzados (antispoiler) y no inventa vínculos si el flag no se plantó.
- Pruebas: `tests/prisma-position-profiles.test.mjs` (diferenciación, niveles, consecuencias diferidas, determinismo, antispoiler, compilación).

## Resultados (local)

- `tsc --noEmit`: PASS
- `node --test tests/prisma-*.test.mjs tests/detroid-*.test.mjs`: 1586/1586 PASS
- CI GitHub: BLOQUEADO (runner no inicia)

## Estados

| Fase | Estado |
|---|---|
| 1 Auditoría y base | PROBADO (local) |
| 2 Niveles + causal diferido | DESARROLLADO parcialmente: perfiles y sombra larga; falta grafo de prioridades/relaciones por personaje |
| 3 Persistencia/versionado | PENDIENTE: tabla de intentos por puesto + RLS, migración versionada `POSITION_TREE_VERSION` |
| 4 UI individual y móvil | PENDIENTE |
| 5 Team Leaders / admin | PENDIENTE: endpoint server con Supabase Auth + RLS sobre `aggregatePositionProgress` |
| 6 Expansión a 36 capítulos/puesto (576) | PENDIENTE: 96 estructuras plantilla existentes, 0 capítulos redactados y revisados editorialmente |
| 7 QA/E2E/seguridad | PENDIENTE |

Avance estimado global: ~15 % (base de motor y diferenciación estructural; sin UI, persistencia dedicada, paneles ni contenido editorial revisado).

## Riesgos

- El contenido sigue siendo generado por plantilla + perfil; requiere redacción y revisión humana antes de habilitar.
- Sin CI operativo no hay evidencia remota.
- Las métricas son ficticias de simulación; no son evidencia laboral ni de competencia.
