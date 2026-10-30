# F1 · Arquitectura del motor causal persistente

## Auditoría previa
- `engine.ts`: DAG de un capítulo; efectos `later` ligados a un nodo destino; replay por comandos; idempotencia por `requestId`. Sin estado entre capítulos, sin flags, sin condiciones.
- `causal-analysis.ts`: proyección inmediata/diferida post-intento, reconstruida desde `requestId` "seq-idx".
- `attempt-service.ts` + `supabase-attempt-repository.ts`: CAS por `revision`, revalidación de acceso tras cada `await`, store append-only. Solo contexto personal.

Decisión: no se modifica `engine.ts` (protege replay histórico). Se añade un motor paralelo
que reutiliza `Command` y los mismos principios (replay, CAS, append-only).

## Modelo
- **Campaña** = capítulos ordenados con `month` estrictamente creciente. Las transiciones solo avanzan dentro del capítulo o al `start` del siguiente.
- **Estado de campaña** (independiente del capítulo): métricas multidimensionales, flags/compromisos, acumuladores, decisiones, efectos pendientes y ledger.
- **Condiciones**: `all/any/not/flag/metric/decided`. Controlan disponibilidad (`requires`), dificultad (`difficulty.modifiers`), contexto narrativo (`context`) y eventos (`onEnter`).
- **Efectos**: `immediate`, `conditional` (evaluado al resolverse), `cumulative` (umbral sobre acumulador, se aplica una vez), `deferred` y `cross` (programados a un capítulo futuro; `cross` re-evalúa su condición al disparar).
- **Reversibilidad**: un efecto pendiente con `cancelledBy` se cancela si el flag se activa antes; `irreversible` no admite cancelación (validado).
- **Eventos de nodo** (`onEnter`) se atribuyen a la última decisión que activó un flag referenciado.

## Validador (`validateCampaign`)
Estático: IDs, métricas/flags desconocidos, `CYCLE`, `UNREACHABLE_NODE`, `INVALID_CHAPTER_TRANSITION`, `NON_MONOTONIC_TIMELINE`, `DEFERRED_INTO_PAST`, `IMPOSSIBLE_DEPENDENCY` (`decided` sobre un nodo que no puede precederlo), `CONTRADICTORY_CONDITION` (flag y su negación; rangos vacíos), `IRREVERSIBLE_CANCELLABLE`, `FLAG_NEVER_SET`.
Dinámico (exploración exhaustiva acotada): `SOFT_LOCK` (nodo sin opciones disponibles), `INACCESSIBLE_CHOICE`.

## Seguridad
Estado derivado solo por replay; `sanitizeCommand` descarta campos extra; vistas sin pendientes; acceso por `(organization, owner)` con respuesta `NOT_FOUND` indistinguible; RPC solo `service_role` con membresía bloqueada `for share`.

## Historia entregable (`scenarios/prisma-supplier-campaign.ts`)
| Ruta | Cap. 1 (mes 1) | Cap. 2 (mes 4) | Cap. 3 (mes 9) |
|---|---|---|---|
| Dependencia | `exclusive` | `accept_renewal` | Evento `supplier_ultimatum` + `price_hike` (−40); opciones `accept_terms`/`emergency_switch`; `invest_quality` dificultad 55 |
| Alternativa | `diversify` | solo `expand_suppliers` | Sin evento; opciones `steady_sourcing`/`invest_quality` (dificultad 30) |
| Recuperación | `exclusive` | `negotiate_exit` | `price_hike` **cancelado**; sin evento |

## Integración
- Adaptador: `lib/detroid/supabase-campaign-run-repository.ts` (RPC `prisma_campaign_run_store`, solo `service_role`).
- Sesión: `lib/detroid/causal-campaign-server.ts`. Flag **`CODEZERO_PRISMA_CAUSAL=1`** además del gate Detroid; apagado por defecto. La organización del query se acepta solo con membresía activa (y la RPC la revalida con `for share`).
- HTTP: `app/api/detroid/causal/route.ts` — `GET ?org&id&view=state|history`, `POST ?org` `{action:start|decide|recover}`. Mutaciones con origen confiable, rate limit y cuerpo acotado.

- UI: `/detroid/campana-causal` (`app/components/detroid/causal-campaign-player.tsx`): selector de organización, línea de tiempo de capítulos/meses, eventos, contexto, dilema, métricas, opciones con dificultad, justificación y confianza, e historial causal bajo demanda. `requestId` se reutiliza en reintentos (idempotente); ante `STALE_DECISION` recarga el estado. Nunca envía estado, solo el comando.

## Visibilidad por rol (decisión del owner, 2026-10-30)
| Rol (`organization_memberships.role`) | Su campaña | Progreso de compañeros | Campañas de otros |
|---|---|---|---|
| `learner` | Completa | Sí: capítulo, mes, nº de decisiones, terminada | **No** |
| `manager` / `supervisor` (líder de equipo) | Completa | Sí | Solo lectura, únicamente su cadena `reports_to` (transitiva) |
| `admin` / `owner` | Completa | Sí | Solo lectura, toda la organización |

Nadie puede decidir en la campaña de otra persona. La regla vive en `public.prisma_campaign_oversight` (SQL, `for share` sobre la membresía) y se replica en `mayOversee` (TS) para pruebas. El tablero (`progressBoard`) nunca incluye comandos, métricas, digest ni historial; el `runId` ajeno solo se entrega a líderes/admins y aun así cada lectura vuelve a autorizarse en la base de datos.

## Verificación
- `npm run test:prisma-f1` — 24 pruebas unitarias/servicio/adaptador/ruta.
- `npm run test:prisma-f1:db` — 29 comprobaciones contra PostgreSQL real **local y desechable** (requiere `PRISMA_F1_DISPOSABLE_CONFIRM=1` y una URL `127.0.0.1/garciloga_prisma_disposable_*`): migración, guardia de re-aplicación, CAS, append-only, aislamiento por organización, membresía inactiva, suplantación, permisos de roles cliente, sin DELETE, 20 CAS paralelos sin pérdida, digest = replay, reparación de digest.
- Nota: el stub replica `service_role` de Supabase con `BYPASSRLS` (la tabla tiene RLS sin políticas).

## Pendiente
Smoke E2E autenticado de la UI (requiere sesión Supabase de QA); aplicación en QA de Supabase por el owner.
