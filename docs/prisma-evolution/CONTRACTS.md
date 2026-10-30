# Prisma Evolution · Contratos entre frentes

Fuente única de interfaces compartidas. Cada frente añade su sección; los cambios a
una sección ajena se proponen por PR, no se editan directamente.

## Frente 1 · Motor causal persistente (`lib/detroid/causal-campaign.ts`)

Estado: **v1 (borrador de revisión)**. Sin despliegue.

### Entradas confiables
| Contrato | Origen | Regla |
|---|---|---|
| `CampaignDefinition` (`id`,`version`) | Registro inmutable del servidor | Nunca del JSON del cliente. Una versión publicada no se modifica; cambios = nueva `version`. |
| `Command` | Cliente, pasado por `sanitizeCommand` | Solo `requestId,node,choice,reason,confidence,assistance`. Mismo tipo que `engine.ts`. |
| `RunActor` (`id`,`organizationId`,`active`) | Sesión verificada + membresía viva | Nunca del cuerpo de la petición. |

### Salidas
| Función | Consumidor | Garantía |
|---|---|---|
| `campaignView` | UI de aprendiz | Solo situación actual: capítulo, mes, contexto, dilema, opciones disponibles con dificultad. Sin efectos pendientes ni nodos futuros. |
| `causalHistory` / `explain` | Revisión, analítica, tutor | Ledger auditable: cada consecuencia con la decisión (`sequence,chapter,node,choice`) que la causó, estado `applied/cancelled/condition_false/accumulated` e `irreversible`. Base `scenario_rule_replay` (reglas del escenario, no inferencia causal real). |
| `validateCampaign` | Autoría / CI | Lista de `{code,at}`; vacía = publicable. |
| `stateDigest` | Persistencia | SHA-256 del estado canónico derivado. |

### Dimensiones del estado
`resources.*`, `risks.*`, `relationships.*` (números) · `flags` (compromisos y hechos
narrativos) · `accumulators` (efectos acumulativos). **No** es una matriz de
competencias: las métricas describen a la empresa ficticia, no al aprendiz. La evidencia
de competencias sigue en los contratos existentes (`evidence-candidates.ts`).

### Persistencia
RPC `public.prisma_campaign_run_store(actor, org, action, id, expected, run)` (solo
`service_role`), PK `(organization_id,id)`, append-only con CAS por `revision`.
Migración: `supabase/migrations/20261030200000_prisma_campaign_runs.sql` — **no aplicada**.

### HTTP (detrás de `CODEZERO_PRISMA_CAUSAL=1`)
`GET /api/detroid/causal?org=<uuid>&id=<run>&view=state|history` · `GET ?org&view=board` (progreso del equipo, todos los miembros) · `GET ?org&view=inspect&owner=<uuid>&id=<run>` (solo lectura; admin/owner o cadena de reporte) · `POST /api/detroid/causal?org=<uuid>` con `{action:"start",id,campaignId,campaignVersion}` | `{action:"decide",id,command}` | `{action:"recover",id}`. Errores: 404 no encontrado/sin membresía, 409 `STALE_DECISION|IDEMPOTENCY_CONFLICT|CHOICE_UNAVAILABLE|REVISION_CONFLICT`.

### Compatibilidad
`engine.ts` (`Scenario`, `replay`, intentos históricos) no cambia. Las campañas
multicapítulo son un tipo nuevo, paralelo.
