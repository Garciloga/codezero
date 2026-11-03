# Talent 02 · CRM de selección, Vacancy Architect y RPO

Rama de trabajo: `feature/talent-02-crm-vacancies` (entregada en la rama de sesión asignada).

## Qué incluye

| Capa | Archivo |
| --- | --- |
| Contrato `talent` v1 (tipos, estados, niveles de servicio, tablas) | `lib/talent/crm/contract.ts` |
| Dominio puro: permisos, validación, máquinas de estado, Vacancy Architect, SLA, reportes, filtros | `lib/talent/crm/domain.ts` |
| Servicio de aplicación + puerto de persistencia + store en memoria | `lib/talent/crm/service.ts` |
| Persistencia Postgres (service_role) | `lib/talent/crm/supabase-store.ts` |
| Adaptador de solo lectura al CRM comercial existente | `lib/talent/crm/adapters/existing-crm.ts` |
| Despachador de formularios | `lib/talent/crm/actions.ts` |
| Sesión/actor y bandera | `lib/talent/crm/server.ts`, `lib/talent/crm/feature.ts` |
| Migración | `supabase/migrations/20261105120000_talent_crm_vacancies.sql` |
| UI owner | `app/admin/talent/**` |
| Endpoint | `app/api/admin/talent/route.ts` |

## Reglas

* **Aislamiento por cliente.** Cada fila tiene `account_id`. Los hijos referencian a su padre por FK compuesta
  `(account_id, id)`, así que Postgres rechaza vínculos cruzados. El servicio exige `account_id` en cada lectura/escritura
  y los reclutadores solo operan cuentas asignadas en `talent_account_members`.
* **Permisos.** owner: todo. admin: operar y aprobar, sin contratos de servicio ni archivado. recruiter: diagnóstico,
  vacantes, pipeline y tiempos solo en cuentas asignadas; sin aprobar, archivar, contratar ni ver reportes globales.
* **Estados de vacante.** `draft → intake_review → approved → sourcing → interviewing → offer → filled`, con `on_hold`
  y `cancelled` (requiere motivo). `archived` solo desde `filled`/`cancelled`, es terminal e inmutable (trigger
  `ARCHIVED_IMMUTABLE`). Las filas no se borran (trigger `TALENT_NO_DELETE`).
* **Aprobación.** Requiere perfil, scorecard válido (3–10 competencias, pesos enteros que suman 100), presupuesto máximo
  y al menos una skill indispensable.
* **Servicios.** Essential: 1 vacante activa, sin exclusividad. Professional: 3, exclusividad opcional. Executive: 2,
  siempre exclusiva. RPO: capacidad contratada 1–50. Una vacante exclusiva requiere un servicio exclusivo.
* **Timeline auditable.** Trigger `talent_audit_row` escribe en `talent_timeline` en la misma transacción
  (append-only, también para el dueño de la tabla). Versionado optimista (`version`) en todas las tablas.
* **CRM existente.** No se altera ninguna entidad global; `talent_accounts.crm_ref` es una referencia blanda
  (índice único) y el adaptador solo lee `crm_accounts`.

## Activación

1. Aplicar la migración en QA y certificar: `npm run test:talent:db`.
2. `GARCILOGA_TALENT_ENABLED=1` en el entorno.

## Pruebas

* `npm run test:talent` — unitarias de dominio + integración (servicio, store, despachador, aislamiento).
* `npm run test:talent:db` — certificación PGlite de la migración (RLS, FKs compuestas, estados, timeline).
* `npm run test:talent:e2e` — 2 recorridos Playwright contra Next dev con el fixture en memoria
  (`TALENT_E2E_FIXTURE=1`, rechazado si `NODE_ENV=production` o en Vercel).
