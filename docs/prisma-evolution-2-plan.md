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
| 2 Niveles + causal diferido | PROBADO (local): perfiles, sombra larga 3/6/9/12, relaciones por personaje que abren o cierran opciones desde el nivel 4 |
| 3 Persistencia/versionado | PROBADO (local, repositorio en memoria): `position-history.ts` reutiliza el almacén existente `prisma_season_attempts` (RLS, solo propietario, revisión optimista) sin migración nueva; ids por puesto, resolutor de versiones retiradas, huellas por capítulo, libro de consecuencias. Pendiente: prueba contra Postgres real (`test:prisma-f4:db`) |
| 4 UI individual y móvil | DESARROLLADO + PROBADO (unitario y contrato estático). Pendiente: verificación visual en navegador real (móvil y PC) |
| 5 Team Leaders / admin | DESARROLLADO + PROBADO (unitario y PostgreSQL 16 real, 18/18). Pendiente: prueba E2E autenticada con Supabase |
| 6 Expansión a 36 capítulos/puesto (576) | PENDIENTE: 96 estructuras plantilla existentes, 0 capítulos redactados y revisados editorialmente |
| 7 QA/E2E/seguridad | PENDIENTE |

Avance estimado global: ~40 % (base de motor y diferenciación estructural; sin UI, persistencia dedicada, paneles ni contenido editorial revisado).

## Riesgos

- El contenido sigue siendo generado por plantilla + perfil; requiere redacción y revisión humana antes de habilitar.
- Sin CI operativo no hay evidencia remota.
- Las métricas son ficticias de simulación; no son evidencia laboral ni de competencia.

## Fases 2–3 (incremento 2)

- Relaciones: cada decisión mueve la confianza con el responsable, el colega o la contraparte (`<puesto>_lead|peer|counterpart`). En el nivel 4 o superior, la confianza acumulada abre `ally-support` y una relación dañada exige `mend-relationship`.
- `lib/prisma-evolution/position-history.ts`: `createPositionService` (no acepta intentos de otro puesto y no permite jugar capítulos en borrador), `replayPosition`, `positionVersionResolver`, `positionFingerprints` y `consequenceLedger`. Este último separa efectos inmediatos, diferidos, recuperados y de relación; vincula cada uno con la decisión guardada y oculta los meses futuros.
- Pruebas: `tests/prisma-position-history.test.mjs`.
- Antes de aprobar la primera versión hay que congelar sus huellas en una lista de bloqueo. Cualquier cambio posterior exige subir `contentVersion` y añadir la versión anterior a `RETIRED_POSITION_VERSIONS`.

## Fases 4–5 (incremento 3)

Todo detrás de `CODEZERO_PRISMA_POSITION_TREES=1` (además de los flags de temporadas y Detroid). Como todos los capítulos siguen en `draft`, la puerta de publicación (`releasedPositionArc`) devuelve un arco vacío y la API responde 404.

**Fase 4 (individual)**
- `lib/prisma-evolution/position-view.ts`: proyección que solo ve la propia persona. Incluye etapas, decisiones observadas, consecuencias, conexiones históricas, indicadores simulados y áreas por practicar. Una etapa bloqueada solo muestra `{order, level, status}`, y el mes se limita al alcanzado (etapa n = mes 2n), así que no se adelantan consecuencias.
- `app/components/prisma-evolution/position-tree-panel.tsx` y su `.module.css`: usan los tokens de Prisma con transparencia; barra de progreso accesible, `overflow-wrap:anywhere`, cuadrícula `minmax(min(100%,16rem),1fr)` sin anchos fijos y `prefers-reduced-motion`.
- Página: `app/mi-evolucion/puesto/page.tsx`. API: `app/api/prisma-evolution/position/route.ts` (GET con la vista; POST con `start` y `decide`; parámetros estrictos y límite de peticiones).

**Fase 5 (Team Leaders y administradores)**
- Migración aditiva `supabase/migrations/20261104130000_prisma_position_progress_scope.sql` y su rollback. Autoriza con `prisma_analytics_scope`, que ya existe (cadena `organization_access`; owner/admin para el nivel organización). Solo devuelve intentos de puesto (`pt-%`) que la persona compartió con esa organización y que no se han revocado. Las razones se eliminan en SQL. Solo `service_role` puede ejecutarla.
- `lib/prisma-evolution/position-team.ts`:
  - `teamPositionView`: progreso de cada persona que compartió su intento, orden alfabético (no es ranking) y enfoque de acompañamiento según la rúbrica.
  - `organizationPositionAnalytics`: agregados por puesto, equipo o periodo; suprime los grupos de menos de 5 personas; no incluye nombres.
  - Los intentos manipulados o de otra organización se descartan o se rechazan.
- `lib/prisma-evolution/position-server.ts` y `app/api/prisma-evolution/position/analytics/route.ts`: un 403 se responde como 404 para no revelar qué organizaciones existen.

**Evidencia**
- `npm run test:prisma-position`: unitarias y de contrato.
- `npm run test:prisma-position:db`: PostgreSQL 16 real y desechable, 18/18 PASS. Cubre aislamiento entre empresas, permisos de responsable y de administrador, comparticiones revocadas, eliminación de razones, que `anon`/`authenticated` no pueden ejecutarla, la protección contra reaplicar la migración y el rollback.
- Suite completa (`node --test tests/*.test.mjs`): 4375 pruebas, 25 fallos, **los mismos 25 que ya fallan en la base `ddc1687`**, en 17 archivos de navegación, localización y contrato de datos ajenos a Prisma.
