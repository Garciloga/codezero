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

## Pendiente (fuera de v1)
Adaptador Supabase para `CampaignRunRepository`, rutas HTTP/UI, prueba de la migración contra Postgres real (`test:p0:concurrency`-style), contexto de equipos.
