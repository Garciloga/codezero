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
| 4 UI individual y móvil | PROBADO: unitario, contrato y Chromium real a 320/390/768/1440 px en tema claro y oscuro (104/104). Pendiente: E2E con sesión real |
| 5 Team Leaders / admin | DESARROLLADO + PROBADO (unitario y PostgreSQL 16 real, 18/18). Pendiente: prueba E2E autenticada con Supabase |
| 6 Expansión a 36 capítulos/puesto (576) | EN CURSO: catálogo honesto (`position-catalog.ts`); piloto de 3 capítulos redactados a mano (Account Manager, mes 1). 0 revisados, 0 habilitados |
| 7 QA/E2E/seguridad | EN CURSO: QA visual en navegador y QA de BD reales automatizados; falta E2E autenticado y revisión de seguridad externa |

Avance estimado global: ~45 % (base de motor y diferenciación estructural; sin UI, persistencia dedicada, paneles ni contenido editorial revisado).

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

## Fases 6–7 (incremento 4)

**Catálogo editorial** (`lib/prisma-evolution/position-catalog.ts`). Solo cuenta lo que realmente existe:

| Estado | Capítulos |
|---|---|
| not_authored | 477 |
| structure (plantilla con perfil del puesto) | 96 |
| drafted (redactado a mano y con pruebas) | 3 |
| reviewed (revisión editorial humana) | 0 |
| enabled | 0 |
| **Objetivo** | **576** |

Un capítulo solo pasa a `reviewed` cuando se registra en `REVIEWS`, y a `enabled` cuando además su estado es `approved` o `published`.

**Piloto: Account Manager, mes 1** (`lib/prisma-evolution/longitudinal/account-manager-m01.ts`). Personajes: Elena Prado, Héctor Bravo y Rita Solís, de Metalúrgica Norte.
- Conceder el 18 % sin verificar el margen deja consecuencias para los meses 3, 6, 9 y 12 (renovación, contagio a otro cliente, presupuesto de servicio, contrato anual).
- Esa misma decisión impide contratar capacidad externa en el capítulo 3.
- Ocultar el descuento abre una ruta de recuperación en el capítulo 2.
- Hay dos rutas cuidadosas distintas y defendibles.
- Pruebas: compila para todos los roles, recorridos aleatorios sin bloqueos, consecuencias rastreadas hasta su causa y sin spoilers.
- Aún falta redactar los meses 2–12: los ganchos ya están plantados, pero no hay capítulos que los consuman.

**QA visual** (`npm run test:prisma-position:visual`, con `PRISMA_QA_CHROMIUM=/opt/pw-browsers/chromium` en este entorno): 104/104 PASS. Comprueba que no haya desbordamiento horizontal ni texto cortado, contraste del texto secundario ≥ 4,5:1, nombres accesibles, ninguna etapa bloqueada con contenido y ningún indicador con su clave interna. Corrigió un defecto real: aparecían las claves `portfolio`/`accuracy` sin traducir.

**Seguridad**: el límite de peticiones de la analítica ahora se cuenta por usuario autenticado y no por organización antes de autenticar.

## Fase 6 (incremento 5): continuidad entre meses

- `lib/prisma-evolution/longitudinal/account-manager-m02-m03.ts` añade el mes 2 (implementación, pronóstico y cláusula de precio) y el capítulo 1 del mes 3 (renovación).
- Aquí se retoma por primera vez el gancho `am-m3-renewal-base` del mes 1. Solo quien concedió el descuento sin verificar ve el nodo del precio heredado. Puede recuperarlo poniendo un precio distinto a las licencias nuevas o repetir el patrón; los ganchos de los meses 6, 9 y 12 siguen pendientes.
- Una promesa de precio hecha en el mes 1 reaparece en el mes 2 como un conflicto que se puede corregir.
- Catálogo actualizado: 474 sin escribir + 95 de estructura + 7 redactados + 0 revisados + 0 habilitados = 576. El capítulo 3 del mes 2 sustituye la plantilla que ocupaba ese lugar.
