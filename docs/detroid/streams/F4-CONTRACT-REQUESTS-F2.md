# F4 → F2 · Solicitudes de contrato (especificación)

Fecha: 27 oct 2026 · Emisor: Frente 4 (inteligencia) · Receptor: Frente 2 (API/persistencia).
Estado: **especificado**. No hay SQL instalado ni endpoints creados por F4. Los bocetos SQL son ilustrativos y F2 decide nombres, migraciones y orden (expand → backfill → flag → consolidación).

Principios comunes (todos los contratos):

- Identidad siempre de `auth.uid()` en servidor; nunca `user_id` ni `organization_id` aceptados del cliente como autoridad.
- Contexto = `organization_id uuid null` (null = individual). Toda lectura y escritura filtra por contexto; un cambio de organización no arrastra datos.
- Lectura entre personas solo vía `codezero_private.organization_access (organization_id, viewer_id, target_id)`, la misma autoridad que `training_history_read`. La membresía por sí sola no concede historial.
- Membresía inactiva u organización inactiva ⇒ sin lectura ni escritura; las vistas de terceros se vuelven no disponibles, no cero.
- Idempotencia por `request_id uuid` del cliente + clave natural; reintento idéntico devuelve el mismo resultado; payload distinto con mismo `request_id` ⇒ `409 REQUEST_CONFLICT`.
- Funciones `security definer` solo con `search_path=''`, privilegios mínimos y `revoke all ... from public`; vistas con `security_invoker`.
- Ningún contrato escribe en `learning_evidence_history`, cambia niveles, crea asignaciones ni emite certificados.
- Logs y telemetría sin texto libre, justificaciones ni nombres.

---

## C1 · Controles durables de recomendaciones (G2) — prioridad P1

**Consumidor F4:** `RecommendationControl` en `lib/learning-recommendations.ts` (`controls` en `recommendLearning`); hoy se guarda solo en `localStorage` desde `competency-recommendations.tsx`.

**Modelo candidato**

```sql
create table public.learning_recommendation_controls(
  user_id uuid not null,               -- auth.uid(); nunca del cliente
  organization_id uuid null,           -- contexto; null = individual
  activity_key text not null check (length(activity_key) between 1 and 120),
  recommender_version text not null,   -- 'learning-recommender-v1'
  state text not null check (state in ('dismissed','snoozed')),
  until timestamptz null,              -- obligatorio si snoozed, <= now()+90 días
  request_id uuid not null,
  updated_at timestamptz not null default now()
);
-- Unicidad por persona + contexto + actividad (null = individual):
create unique index on public.learning_recommendation_controls
  (user_id, coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), activity_key);
```

**RLS:** `select/insert/update/delete` solo `user_id = auth.uid()`. **Sin** política para líderes ni administradores: la organización nunca ve qué sugerencias ignora una persona.

**API (servidor):** `setRecommendationControl({organizationId|null, activityKey, state, until|null, requestId})`, `clearRecommendationControl({organizationId|null, activityKey, requestId})`, `listRecommendationControls({organizationId|null})` → `RecommendationControl[]`.

**Invariantes:** `snoozed` con `until` en el pasado = inactivo (F4 ya lo trata así); `activity_key` no se valida contra el catálogo (puede retirarse), pero se limita en longitud; borrar al dejar la organización (o ignorar por contexto inactivo).

**Pruebas de aceptación:** otra persona no puede leer/escribir; el líder no ve controles; reintento idéntico idempotente; mismo `request_id` con otro estado ⇒ 409; cambio de organización no muestra controles del contexto anterior; usuario inactivo denegado.

---

## C2 · Lector autorizado de intentos terminados para el pasaporte (G6) — prioridad P1

**Consumidor F4:** `passportDetroidExperiences(proposals)` en `lib/professional-passport.ts`, que espera la salida de `proposeDecisionEvidence(attempt, scenario, mapping)`.

**Contrato de lectura**

```ts
listOwnFinishedAttemptsForPassport(input: {organizationId: string|null; cursor?: string; limit?: number /* ≤50 */})
  : Promise<{items: Array<{attempt: Attempt; scenarioVersion: number}>; nextCursor: string|null}>
```

- Solo intentos **propios** (`ownerId = auth.uid()`), del contexto pedido, **terminados** y con escenario/mapping versionados disponibles (`DETROID_EVIDENCE_MAPPINGS`).
- Reautorización en cada llamada (sesión, membresía activa si hay organización); sin caché compartida.
- Paginación estable por `(created_at, id)`, como el índice privado ya validado en el bloque 19 de #262.
- No incluir narrativa de ramas futuras ni alternativas exploradas (exploración temporal).

**Fuera de alcance:** lectura de intentos de otras personas (líder) — requiere C5/C4 y política explícita.

**Pruebas:** intento ajeno, de otra organización, sin terminar o de versión sin mapping ⇒ excluido; usuario inactivo ⇒ vacío/denegado; repetición de la misma familia de caso ⇒ F4 agrega en una experiencia (ya probado en F4).

---

## C3 · Exportación privada y revocable del pasaporte (G6) — prioridad P2

**Consumidor F4:** `passportTimeline`, `passportEvolution`, `passportCases`, `passportClaim`, vista canónica. F4 produce el contenido; F2 la emisión, el acceso y la revocación.

**Modelo candidato**

```sql
create table public.passport_exports(
  id uuid primary key,
  user_id uuid not null,                   -- titular = auth.uid()
  organization_id uuid null,               -- contexto del contenido
  scope jsonb not null,                    -- {competencies: CompetencyKey[], from, to, include: ['levels','cases','timeline']}
  format text not null check (format in ('pdf','json')),
  token_hash bytea not null unique,        -- sha-256 de un token opaco ≥128 bits; el token nunca se guarda
  expires_at timestamptz not null,         -- ≤ created_at + 30 días
  revoked_at timestamptz null,
  created_at timestamptz not null default now(),
  request_id uuid not null unique
);
create table public.passport_export_access(
  export_id uuid not null references public.passport_exports(id) on delete cascade,
  accessed_at timestamptz not null default now(),
  outcome text not null check (outcome in ('served','expired','revoked','context_inactive'))
);
```

**Reglas:**

- Emisión solo por la persona titular, con alcance explícito; nunca por defecto historial corporativo a terceros. En contexto de organización, F2 debe confirmar la política contractual de la organización antes de habilitarlo.
- El contenido se **genera al servir** (no instantánea congelada) usando la vista canónica a `readAt` del acceso, o se fija `as_of` al emitir — decisión de F2, debe declararse en el documento exportado.
- Revocación inmediata por la persona; revocación automática al perder membresía, desactivarse la organización o borrarse la cuenta.
- La URL no es indexable (`noindex`, sin enumeración, rate limit, sin el id en la ruta sin token).
- El documento declara: contexto, fecha de lectura, versión de definiciones (`competency-definitions-v1`), versión de perfil, distinción práctica/provisional/revisada y la frase "no es un certificado ni un diploma".
- Firma criptográfica **solo** tras modelo de amenaza aprobado; hasta entonces, verificación únicamente en servidor.

**Pruebas:** token de otra persona, expirado o revocado ⇒ denegado sin filtrar existencia; organización anterior ⇒ `context_inactive`; enumeración de ids imposible; contenido sin evidencia de otros usuarios ni de otro contexto; sin referencias a certificados por simulaciones.

---

## C4 · Persistencia del laboratorio corporativo (G17) — prioridad P2

**Consumidor F4:** `LAB_CASE_TEMPLATES`, `validateLabTemplate`, `proposeLabAssignments`, `participantEvaluationPlan`, `coachingSuggestions` en `lib/corporate-lab.ts`.

**Entidades candidatas** (solo si el inventario B0 no encuentra equivalentes):

| Entidad | Campos clave | Estados |
| --- | --- | --- |
| `lab_assignment_proposals` | organization_id, proposed_for (user), template_key, template_version, competencies[], proposed_by, request_id | `proposed → accepted_by_leader \| discarded` |
| `lab_runs` | organization_id, template_key, template_version, scenario_version, created_by | `open → closed` |
| `lab_participants` | run_id, user_id, attempt_id | — |
| `lab_criterion_reviews` | run_id, user_id, criterion_key, reviewer_id, decision, feedback, revision | `awaiting_human_review → reviewed → corrected` (historial conservado) |
| `lab_shared_outcomes` | run_id, summary, reviewed_by | nunca atribuible a individuos |

**Reglas:**

- Una propuesta **no** es asignación: solo un líder con permiso la acepta y entonces F2 crea la asignación existente (`learning_assignments`) con auditoría.
- Revisor distinto del participante; `reviewerRole` de la plantilla (`manager|admin`) verificado en servidor.
- La revisión por criterio es la única vía hacia evidencia; F2 la reconcilia con `learning_evidence_history` siguiendo B2 (fuente, `independent_key` por familia de caso, rúbrica versionada). El resultado compartido nunca genera evidencia individual.
- Versión de plantilla y escenario congeladas en `lab_runs`; editar la plantilla crea versión nueva.
- Corrección de revisión conserva historial y dispara recomputación de vistas (sin borrar).

**Pruebas:** empleado no publica ni acepta propuestas; tenant cruzado denegado; reintento no duplica revisión ni evidencia; repetición de familia de caso no suma independencia; participante inactivo excluido.

---

## C5 · Lectura agregada de cobertura por equipo (G13) — prioridad P2

**Consumidor F4:** `readTeamCoverage(session, org, authorizedUserIds, filters)` en `lib/competency-coverage-reader.ts` → `teamCoverage`.

**Lo que F4 necesita confirmado:**

1. Fuente única de `authorizedUserIds`: `select target_id from codezero_private.organization_access where organization_id = $org and viewer_id = auth.uid()` expuesta mediante una función `security definer` de solo lectura (o vista `security_invoker`), para que el conjunto coincida **exactamente** con lo que `training_history_read` deja leer.
2. `organization_team_members` legible por el líder bajo RLS para su organización.
3. Si la lectura completa de `learning_evidence_history` por organización es costosa: RPC agregada `team_competency_coverage(p_org, p_team, p_position, p_as_of)` que devuelva **solo conteos** por competencia (mismos campos que `CoverageCell`), con supresión `< 5` aplicada en servidor y la regla canónica reproducida o, preferible, que devuelva la evidencia autorizada y F4 calcule (evita una segunda implementación de la regla).

**Reglas:** sin filas por persona en la respuesta agregada; supresión mínima 5 no configurable por el cliente; exclusión de inactivos; invalidar caché al cambiar membresía o `organization_access`.

**Pruebas:** líder sin `organization_access` sobre alguien ⇒ esa persona excluida (no cero); otra organización denegada; grupo filtrado < 5 suprimido; paridad: mismos conteos que `teamCoverage` sobre la evidencia autorizada.

---

## Orden sugerido y desbloqueo

| Orden | Contrato | Desbloquea en F4 |
| --- | --- | --- |
| 1 | C1 | Controles de recomendación sincronizados entre dispositivos (cambio de una línea en el lector) |
| 2 | C2 | Experiencias Detroid reales en `/pasaporte` |
| 3 | C5 (punto 1) | Cableado de cobertura en página empresarial |
| 4 | C4 | Ciclo completo del laboratorio |
| 5 | C3 | Exportación del pasaporte |

F4 se compromete a: adaptar sus lectores a las firmas finales que F2 publique, mantener los módulos puros sin escrituras, y añadir pruebas de paridad contra cada contrato cuando exista.
