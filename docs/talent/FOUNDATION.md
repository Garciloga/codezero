# Talent — Frente 01: arquitectura compartida, RBAC, RLS y datos

Contrato integrado: `TALENT_CONTRACT_VERSION = 1.1.0` (`lib/talent/core/types.ts`).
Este frente es **propietario exclusivo** de `lib/talent/core/**`, `lib/talent/server/authz.ts`,
`supabase/migrations/*_talent_*.sql` y sus pruebas. Los frentes 2–11 consumen; no editan.

La integración 12 adopta el rechazo de versiones/request IDs inválidos, el kill switch core transitivo y el gate compartido de inteligencia. El baseline original de los PR sigue siendo 1.0.0; las extensiones SQL permanecen propuestas hasta validación del baseline QA real. No se aplicaron migraciones remotas.

## 1. Cómo se modeló (y qué se reutiliza)

| Pieza existente | Uso en talent |
|---|---|
| `public.organizations` | Tenant. Toda fila talent lleva `organization_id`. |
| `public.organization_memberships` | Requisito: un rol talent exige membresía (FK compuesta). Desactivar la membresía desactiva el rol (trigger `talent_membership_sync`). |
| `public.profiles.status` | `role_in()` exige `status='active'`; suspender un perfil corta el acceso. |
| Patrón `codezero_private.organization_access` | Replicado como `talent_private.member_roles` y `talent_private.candidate_links`: esquema no expuesto por PostgREST, cada usuario solo ve su fila. |

Roles talent (`talent_private.member_roles.role`): `owner`, `recruiter`, `hiring_manager`.
`candidate` **no** es rol de staff: se deriva de `talent_private.candidate_links`, escrito solo por el
servidor tras validar el correo confirmado (`claimCandidate`). Nada lee `user_metadata`.

## 2. Entidades

`talent_clients → talent_vacancies (+ talent_vacancy_members) → talent_applications ← talent_candidates`
`talent_applications → pipeline_events | interviews → assessments → evidence | shortlist_items | offers → placements → warranties, outcomes`
`talent_subscriptions` (1 por org), `talent_billing_events` (ledger idempotente por `provider_event_id`),
`talent_consents` (ledger append-only) + vista `talent_consent_state` (último registro gana),
`talent_feature_flags`.

**Aislamiento estructural:** todas las referencias internas son FKs compuestas `(organization_id, id)`.
Aunque un cliente envíe ids de otro tenant, la FK lo rechaza (probado).

## 3. Matriz de acceso (RLS = enforcement; `permissions.ts` = contrato de UI/servidor)

| | owner | recruiter | hiring_manager | candidate |
|---|---|---|---|---|
| clients | RW | RW | R | – |
| vacancies / candidates / applications / pipeline | RW | RW | R solo vacantes asignadas | R propias (sin vacante ni pipeline) |
| mover etapa (`talent_move_application_v1`) | ✔ | ✔ | – | – |
| interviews | RW | RW | R asignadas | R propias |
| assessments | RW | RW | R/insert asignadas | **nunca** |
| evidence | RW | RW | R/insert asignadas | solo `candidate_visible` propia |
| shortlists | RW | RW | R asignadas | – |
| offers | R (+write server) | R (+write server) | R asignadas | R propias no-draft |
| placements / warranties / outcomes | R (+write server) | R | – | – |
| subscriptions / billing | R (+write server) | – | – | – |

`anon`: nada. Escrituras de dinero, links de candidato, roles y eventos de pipeline: solo `service_role`
en código servidor, después de `requireTalent()`.

## 4. Concurrencia y ownership (race conditions resueltas)

- **Doble movimiento de etapa:** `talent_move_application_v1` hace `select … for update`, compara `version`
  (→ `TALENT_VERSION_CONFLICT`) y guarda `last_request_id` (reintento con mismo request = `replay:true`;
  mismo request con otra etapa = `TALENT_IDEMPOTENCY_CONFLICT`).
- **Máquina de estados en BD:** trigger `guard_application` (espejo exacto de `lib/talent/core/pipeline.ts`, verificado por test). `hired` exige oferta `accepted`; etapas terminales son finales.
- **Doble postulación:** índice único parcial (1 aplicación viva por candidato+vacante).
- **Doble aceptación de oferta:** índice único parcial `status='accepted'`; 1 placement por aplicación; 1 garantía por placement; 1 outcome por checkpoint.
- **Webhooks duplicados:** `talent_billing_events.provider_event_id unique`; `talent_subscriptions.provider_subscription_id unique`.
- **Robo de candidato:** PK `(organization_id, candidate_id)` en `candidate_links`; `claimCandidate` verifica que el link final sea del usuario.
- **Cambio de tenant / ownership:** triggers `TALENT_IMMUTABLE_OWNERSHIP`; `created_by`/`author_id`/`recorded_by`/`submitted_by` deben ser `auth.uid()`.
- **Auditoría no falsificable:** `talent_pipeline_events` sin privilegio de escritura para clientes; lo llena el único `SECURITY DEFINER` (trigger, `search_path=''`).

## 5. Plan seguro de migración

`supabase/config.toml` tiene `[db.migrations] enabled = false` porque falta el baseline MVP. Por eso:

1. **Nunca** `supabase db push` ni `db reset` contra un proyecto enlazado. No se aplicó nada a producción.
2. **QA desechable local (hecho en CI):** `npm run test:talent:db` levanta PGlite (Postgres 17 en memoria), crea
   un stub mínimo del baseline (auth.uid, organizations, memberships, profiles), aplica la migración, corre
   13 bloques de pruebas, aplica el rollback y re-aplica.
3. **QA con esquema validado:** en un branch de Supabase o un contenedor `postgres:17` restaurado desde
   el baseline de producción (`supabase/baselines/20261008-production-manifest.json` + dump de esquema):
   - `psql -v ON_ERROR_STOP=1 -1 -f supabase/migrations/20261105090000_talent_foundation.sql`
   - El bloque *preflight* aborta si faltan `organizations`, `organization_memberships`, `profiles` o `auth.uid()`, o si talent ya existe.
   - Ejecutar `get_advisors` (security) del branch: no debe reportar tablas talent sin RLS.
   - Prueba de carrera real con dos sesiones `psql`: ambas llaman `talent_move_application_v1` con la misma `expected_version`; una obtiene `TALENT_VERSION_CONFLICT`.
4. **Producción:** solo con backup verificado, aprobación explícita del owner y aplicando el mismo archivo
   byte a byte (registrar md5 en el manifiesto). Rollback: `supabase/rollbacks/20261105090000_talent_foundation.down.sql` (destruye datos talent).
5. Exponer `talent_private` en la API **no** es necesario: el servidor lo lee con `service_role` filtrando por el id verificado.

## 6. Guía para los frentes 2–11

```ts
import { requireTalent, moveApplication } from "@/lib/talent/server/authz";   // server-only
import { canTransition, TALENT_TABLES, type TalentApplication } from "@/lib/talent/core";

const ctx = await requireTalent(orgId, "applications.read", "talent.pipeline");
const supabase = await createServerSupabase();          // RLS del usuario, NUNCA admin para leer
const { data } = await supabase.from(TALENT_TABLES.applications).select("*").eq("organization_id", ctx.organizationId);
await moveApplication(orgId, { applicationId, expectedVersion: app.version, toStage: "screening", requestId: crypto.randomUUID() });
```

Reglas:
- Lecturas y escrituras de usuario: `createServerSupabase()` (RLS). `createAdminSupabase()` solo para
  las operaciones server-only listadas en §3, siempre después de `requireTalent`.
- Gating: `TALENT_ENABLED=1` global + flag `talent.core` y el flag del frente en `talent_feature_flags`.
  Kill switch: `TALENT_FLAGS_DISABLED="talent.billing,…"`.
- Errores: usar `talentErrorFromDb()`; nunca devolver SQL crudo al cliente.
- Cambios de esquema: abrir PR contra el frente 01 (nueva migración + bump de contrato + prueba).
- **No fusionar 2–11 hasta que este contrato (1.0.0) esté validado en QA con esquema real (paso 3).**

## 7. Verificación

```
npm run test:talent      # contrato TS ↔ SQL (9 pruebas)
npm run test:talent:db   # RLS, cross-tenant, candidato, carreras, rollback (13 bloques)
```
