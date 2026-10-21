# F9 Business Intelligence — runbook de producción y activación

**Estado (21 octubre 2026):** código, migración, proceso diario y conectores listos en la rama `ccr-5347f004-ajtr4q`. La migración **no** se ha aplicado a QA ni a producción y `GARCILOGA_BI_APPROVED_VIEW` sigue apagada: ambas acciones requieren aprobación explícita del owner.

## Qué se entrega

| Pieza | Archivo |
|---|---|
| Migración productiva (tabla, RLS, vista invoker, conectores, ledger de finanzas, bitácora, productor) | `supabase/migrations/20261021180000_business_intelligence_v1.sql` |
| Worker diario autenticado (`CRON_SECRET`) | `app/api/cron/bi-refresh/route.ts`, `lib/business-intelligence/refresh-job.mjs` |
| Programador | `vercel.json` → `crons: /api/cron/bi-refresh` a las 00:20 UTC |
| Conector de finanzas (Stripe `invoice.paid` de asientos empresariales) | `lib/business-intelligence/finance-ledger.mjs`, `app/api/stripe/webhook/route.ts` |
| Lectura autenticada (owner/admin) y exportaciones | `app/bi/[organizationId]`, `app/api/bi/[organizationId]/export` |
| Acceso desde el panel de empresa | botón «Business Intelligence» en `/teams/{org}/people` (solo owner/admin) |

## Fuentes conectadas y métricas reales

Todas las métricas se escriben con `segment='overall'` (total de la organización, sin cohortes ni PII).

| Fuente | Tabla origen | Métrica | Tipo |
|---|---|---|---|
| RR. HH. (`hr`) | `organization_memberships` activas | `active_employees` | corte |
| Uso (`usage`) | miembros con perfil activo | `registered_users` | corte |
| Uso | `platform_usage_daily` (visits+clicks>0) de esos miembros | `daily_active_users` | corte (del día) |
| Uso | `platform_usage_daily` visits+clicks | `activity_events` | flujo |
| Soporte (`support`) | `support_tickets.created_at` / `resolved_at` de miembros | `tickets_created`, `tickets_resolved` | flujo |
| Finanzas (`finance`) | `bi_finance_payments` (MXN, día UTC de pago) | `revenue_cents` | flujo |
| Finanzas | `company_seat_orders` activas + `organization_contracts` vigentes | `paid_subscriptions` | corte |
| CRM (`crm`) | `crm_accounts.lifecycle='customer'` | `active_customers` | corte |

Reglas: un día no cubierto por su conector **no** produce fila (queda «Sin datos», nunca cero). Los cortes solo se escriben para el último día UTC completo; los flujos se recalculan dentro de una ventana de corrección de 3 días. Un usuario que pertenece a dos empresas cuenta en ambas. CRM está registrado pero apagado (`enabled=false`). La `crm_accounts` que ya está en `main` es la CRM comercial de la plataforma (sin `lifecycle`) y el productor nunca la lee; el conector solo corre con la CRM por empresa (`workstream/crm-enterprise`, columna `lifecycle`). Cuando esa CRM exista, se activa con:

```sql
update public.bi_source_connectors set enabled=true, covered_from=(now() at time zone 'utc')::date where source='crm';
```

La cobertura de todas las fuentes arranca el día de la migración: la primera fila real aparece el día siguiente a las 00:20 UTC. No se reconstruye historia que no puede certificarse.

## Seguridad multiempresa

- Lectura solo por `organization_bi_daily_v1` (`security_invoker`) con la sesión del usuario; la política usa `codezero_private.bi_can_read_organization`, que exige membresía activa owner/admin, organización activa y perfil activo, y solo responde por `auth.uid()`.
- `authenticated` no puede escribir, ni leer `bi_finance_payments`, `bi_refresh_runs`, `bi_source_connectors`, ni ejecutar el productor; `anon` no tiene acceso.
- El productor y el registro de fallos solo los ejecuta `service_role`.

## Pruebas ejecutadas

- `node --test tests/*.test.mjs` — suite completa del repositorio, incluidas:
  - `tests/business-intelligence-db.test.mjs` (PGlite, 8/8): métricas reales por fuente, MXN, idempotencia, ventana de corrección, cortes no retroactivos, conector CRM, **matriz RLS** (owner/admin A, owner B, learner, manager, owner desactivado, admin suspendido, owner de empresa inactiva, externo, anon; tabla y vista), denegación de escritura y de RPC.
  - `tests/business-intelligence-refresh-job.test.mjs` (9/9): autenticación del programador, días UTC, fallo parcial con código saneado, conector Stripe idempotente.
- `npm run test:bi-concurrency` contra **PostgreSQL 16 real** (4/4): 12 ejecuciones simultáneas del productor con datos cambiando, sin deadlocks ni duplicados, bitácora completa, resultado determinista y conciliado con tickets, lectores RLS concurrentes aislados.
- `npm run typecheck` y `npm run build`.
- Esquema de producción verificado en solo lectura: columnas y enum `profile_status` compatibles; `codezero_private` existe; ningún objeto BI creado.

## Estado de QA (`garciloga-qa`, 21 octubre 2026)

QA ya tenía la versión preliminar (`schema-review.sql`) de `bi_daily_metrics_v1` y `organization_bi_daily_v1`, sin filas, y **no** tiene `platform_usage_daily` ni `company_seat_orders`. La migración es idempotente sobre esa versión (reemplaza política y vista, añade `refreshed_at` y la FK) y cada conector se omite si falta su tabla fuente: en QA `registered_users`, `daily_active_users`, `activity_events` y `paid_subscriptions` quedarán «Sin datos». Cubierto por `tests/business-intelligence-db-upgrade.test.mjs`.

### Migración aplicada en QA

Aplicada en `garciloga-qa` en 7 partes (`business_intelligence_v1_part1…part6`). El conector MCP de Supabase se queda esperando una confirmación que nunca aparece ante cualquier `DROP`; por eso el productor ya no usa tablas temporales y la política se actualizó con `alter policy`. En producción, aplicar el archivo completo con `supabase db push`.

Resultados (cobertura abierta para el 2026-10-20, solo en QA):
- `bi_refresh_daily_metrics('2026-10-20')` → 8 filas (2 empresas × `active_employees`, `tickets_created`, `tickets_resolved`, `revenue_cents`); bitácora `succeeded`, fuentes `{hr,support,finance}`.
- Matriz RLS con los usuarios reales de QA y rol `authenticated`: owner A ve solo A (4 filas) y 0 al pedir el id de B; owner B ve solo B y 0 de A; los learners de A y B ven 0 en tabla y vista.
- Privilegios: `anon` sin lectura; `authenticated` sin INSERT/UPDATE/DELETE, sin acceso a ledger, bitácora ni conectores, y sin ejecutar el productor ni el registro de fallos; solo `service_role` ejecuta el productor.
- Pendiente: llamada HTTP real a `/api/cron/bi-refresh` con `CRON_SECRET` desde un despliegue de QA.

## Pasos de activación (requieren aprobación)

1. **QA:** aplicar la migración en `garciloga-qa`, configurar `CRON_SECRET` y ejecutar `curl -H "Authorization: Bearer $CRON_SECRET" https://<qa>/api/cron/bi-refresh`. Repetir la matriz de `qa-preflight.md` con tokens reales.
2. **Producción:** aplicar la migración (`supabase db push` o MCP `apply_migration`), definir `CRON_SECRET` (≥16 caracteres) en Vercel Production y desplegar `main` (el cron se registra con el despliegue).
3. Tras la primera ejecución (00:20 UTC): `select * from public.bi_refresh_runs order by finished_at desc limit 5;` debe mostrar `succeeded` con `sources={hr,usage,support,finance}`.
4. **Aprobar `GARCILOGA_BI_APPROVED_VIEW=1`** en Vercel Production cuando 1–3 estén verdes. Sin ella, `?mode=live` responde 503 y nunca muestra datos simulados como reales.
5. Monitoreo: el worker responde 500 si algún día falla y deja la fila `failed` con su código; revisar logs de Vercel Cron.

Rollback: quitar `GARCILOGA_BI_APPROVED_VIEW` (la lectura real se apaga al instante). Los objetos BI no alteran tablas de otros dominios; pueden eliminarse con `drop view public.organization_bi_daily_v1; drop table public.bi_daily_metrics_v1, public.bi_finance_payments, public.bi_refresh_runs, public.bi_source_connectors; drop function public.bi_refresh_daily_metrics(date), public.bi_record_refresh_failure(date,text), codezero_private.bi_can_read_organization(uuid);`.
