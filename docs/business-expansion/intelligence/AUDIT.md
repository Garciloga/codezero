# I1 — Auditoría del repositorio (Frente 2)

Base: `b6011eb` (rama de desarrollo `ccr-ff417e4b-6p6e53`; nombre propuesto `feat/business-intelligence-parallel`).

## Estructura real
- Next.js App Router en `app/` (no hay `src/`). Por eso el código vive en `lib/features/business-intelligence/` (equivalente a `src/features/...`).
- `params`/`searchParams` son `Promise` (convención de esta versión de Next.js, ya usada en `app/bi/[organizationId]`).
- Supabase: `lib/supabase-server.ts` (sesión con cookies), `lib/admin.ts` (service role), `lib/workspace-server.ts` (`workspaceUser`).
- Membresías: `organization_memberships(organization_id,user_id,role,active)` con roles `owner|admin|manager|supervisor|learner`.
- Patrón de seguridad existente: lectura por RLS, escrituras por API validada (`trustedWorkspaceMutation`, `boundedForm`, `consumeRateLimit`), ver migraciones `growth_suite_*`.
- Competencias: `lib/competency-matrix.ts` (`COMPETENCIES`, niveles 0-4 `LEVEL_LABELS`) — reutilizado en Talent Match.
- Pruebas: `node --test`, PGlite (`@electric-sql/pglite`) para RLS, Playwright para navegador.

## Reutilización
| Capacidad existente | Uso en Frente 2 |
|---|---|
| `workspaceUser` + `organization_memberships` | Resolución de contexto y capacidades del lado del servidor |
| `trustedWorkspaceMutation`, `boundedForm`, `consumeRateLimit` | API de acciones |
| `createAdminSupabase` | Escrituras tras verificación de capacidad |
| `COMPETENCIES`/`LEVEL_LABELS` | Requisitos de puestos y perfiles |
| Patrón PGlite de `scripts/*-db-check.mjs` | Verificación RLS |

## Colisiones evitadas
- `lib/business-intelligence/` y `/bi/` ya existen (BI de aprendizaje): no se tocan.
- No se modificó navegación global, layouts, auth, `package.json`, Stripe ni rutas de Operations (Frente 1).
- Sistema de tickets: no existe una tabla de tickets genérica reutilizable; Quality y Voice guardan referencias (`subject_ref`, `ticket_ref`) a tickets autorizados.
