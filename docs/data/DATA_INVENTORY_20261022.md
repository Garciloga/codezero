# DAT-01 · Inventario de datos de la plataforma

Foto de **codezero (production)** del 2026-10-22. 144 relaciones clasificadas por dominio, responsable, nivel de datos personales, rol y retención. Método: pg_class + has_table_privilege; anon_visible_rows counted as role anon inside a rolled-back transaction (no row content read); client_write_scope from pg_policies: PERMISSIVE write policies are own-row (user_id = auth.uid()), service_role-only or qual false; RESTRICTIVE-only tables deny client writes. Lote 4 (23 oct): se agregaron public.activity_attempts y public.activity_progress_v1 tras aplicar la migración. Lote 6 (23 oct): se agregó public.onboarding_milestone_confirmations..

Se regenera con `node scripts/data-inventory-report.mjs`. `tests/data-contract.test.mjs` falla si aparece una tabla sin clasificar, sin RLS, expuesta sin sesión o escribible por clientes donde no corresponde.

## Resumen

| Dominio | Relaciones | Personales/sensibles/financieros | Responsable |
|---|---|---|---|
| analytics | 8 | 3 | Ingeniería |
| assessment | 13 | 11 | Calidad académica |
| billing | 9 | 7 | Finanzas |
| community | 6 | 6 | Calidad académica |
| companies | 19 | 19 | Customer Success |
| crm | 7 | 7 | Ventas |
| finance | 14 | 12 | Finanzas |
| identity | 16 | 16 | Owner · Seguridad |
| learning | 35 | 22 | Calidad académica |
| operations | 12 | 2 | Ingeniería |
| support | 5 | 5 | Soporte |

## Hallazgos

- **Críticos: 0.** No hay tablas sin clasificar, sin RLS, expuestas sin sesión ni escribibles por clientes en catálogos, bitácoras o finanzas.
- **Advertencias: 9.** `anon` tiene permiso de lectura sobre tablas con datos personales y RLS lo bloquea (0 filas visibles medidas como `anon`). Es una sola capa de defensa; se recomienda revocar el permiso:
  - `account_addons`
  - `certificates`
  - `exam_attempts`
  - `exercise_attempts`
  - `lesson_progress`
  - `project_submissions`
  - `support_suggestions`
  - `support_ticket_messages`
  - `support_tickets`
- **Informativos: 11.** `authenticated` conserva permiso de escritura, pero sus políticas de escritura son solo restrictivas, así que la escritura efectiva está denegada: `certificates`, `courses`, `exam_questions`, `exercises`, `lessons`, `level_exams`, `level_projects`, `levels`, `plans`, `profiles`, `usage_monthly`.
- Escritura de clientes permitida solo sobre filas propias (`user_id = auth.uid()`): `addon_waitlist`, `private_practice_progress`, `support_faq_feedback`, `support_suggestions`, `user_preferences`.

## Fuentes del centro de mando

| Indicador | Fuentes | Frescura esperada |
|---|---|---|
| Ingresos del mes | `finance_entries` | registro manual |
| Egresos del mes | `finance_entries` | registro manual |
| Margen del mes | `finance_entries` | registro manual |
| Compromisos mensuales | `finops_contracts` | registro manual |
| Cuentas por pagar abiertas | `finance_obligations` | registro manual |
| Cuentas por cobrar abiertas | `finance_obligations` | registro manual |
| Stripe neto 30 días (MXN) | `finance_stripe_balance_transactions`, `finance_stripe_sync_runs` | ≤ 30 h |
| Comisiones Stripe 30 días | `finance_stripe_balance_transactions` | ≤ 30 h |
| Alertas de Finanzas abiertas | `finance_alerts` | ≤ 30 h |
| Cuentas activas | `profiles` | registro manual |
| Cuentas nuevas 30 días | `profiles` | registro manual |
| Cuentas de pago | `profiles` | registro manual |
| Compañías activas | `organizations` | registro manual |
| Miembros de compañía activos | `organization_memberships` | registro manual |
| Usuarios activos ayer | `platform_usage_daily` | ≤ 48 h |
| Usuarios activos 7 días | `platform_usage_daily` | ≤ 48 h |
| Lecciones completadas 30 días | `lesson_progress` | registro manual |
| Certificados y diplomas 30 días | `certificates`, `issued_block_diplomas` | registro manual |
| Intentos de laboratorio 30 días | `activity_attempts` | registro manual |
| Dominio en laboratorios 30 días | `activity_attempts` | registro manual |
| Hitos de onboarding confirmados 30 días | `onboarding_milestone_confirmations` | registro manual |
| Tickets abiertos | `support_tickets` | registro manual |
| Tickets nuevos 7 días | `support_tickets` | registro manual |
| Trabajos sin completar | `ops_jobs` | ≤ 1 h |
| Fallo de trabajos 7 días | `ops_job_attempts` | ≤ 1 h |
| Correos entregados 7 días | `notification_outbox`, `notification_delivery_events` | registro manual |
| Horas desde el último BI | `bi_refresh_runs` | ≤ 30 h |

## Diccionario

| Relación | Dominio | Datos | Rol | Retención | RLS (políticas) | Lectura anon / auth | Escritura de cliente |
|---|---|---|---|---|---|---|---|
| `bi_daily_metrics_v1` | analytics | Sin datos personales | Derivada | Mientras el contrato esté vigente + 1 año | sí (2) | no / sí | denegada |
| `bi_refresh_runs` | analytics | Sin datos personales | Bitácora | 90 días salvo auditoría | sí (0) | no / no | denegada |
| `bi_source_connectors` | analytics | Sin datos personales | Bitácora | 90 días salvo auditoría | sí (0) | no / no | denegada |
| `organization_bi_daily_v1` | analytics | Sin datos personales | Derivada | Mientras el contrato esté vigente + 1 año | vista | no / sí | denegada |
| `platform_usage_daily` | analytics | Personales | Derivada | 400 días | sí (1) | no / sí | denegada |
| `platform_usage_receipts` | analytics | Personales | Derivada | 400 días | sí (0) | no / no | denegada |
| `platform_usage_start` | analytics | Personales | Derivada | 400 días | sí (0) | no / no | denegada |
| `site_daily_metrics` | analytics | Sin datos personales | Derivada | Permanente (agregado) | sí (4) | no / no | denegada |
| `codezero_private.position_assessments` | assessment | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (0) | no / no | denegada |
| `certificate_publications` | assessment | Personales | Fuente de verdad | Permanente (auditoría) | sí (5) | no / sí | denegada |
| `certificates` | assessment | Personales | Fuente de verdad | Permanente (auditoría) | sí (5) | sí (0 visibles) / sí | denegada |
| `cs_course_attempts` | assessment | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | no / sí | denegada |
| `cs_course_projects` | assessment | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | no / sí | denegada |
| `exam_attempts` | assessment | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | sí (0 visibles) / sí | denegada |
| `exam_sittings` | assessment | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (4) | no / no | denegada |
| `exam_solutions` | assessment | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | no / no | denegada |
| `exercise_attempts` | assessment | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | sí (0 visibles) / sí | denegada |
| `exercise_solutions` | assessment | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | no / no | denegada |
| `issued_block_diplomas` | assessment | Personales | Fuente de verdad | Permanente (auditoría) | sí (5) | no / sí | denegada |
| `project_submissions` | assessment | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | sí (0 visibles) / sí | denegada |
| `public_portfolios` | assessment | Personales | Fuente de verdad | Permanente (auditoría) | sí (4) | no / no | denegada |
| `account_addons` | billing | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (5) | sí (0 visibles) / sí | denegada |
| `account_cancellation_history` | billing | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (5) | no / sí | denegada |
| `account_entitlements` | billing | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | vista | no / sí | denegada |
| `addon_billing_operations` | billing | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (5) | no / sí | denegada |
| `addon_waitlist` | billing | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (7) | no / sí | solo filas propias |
| `addons` | billing | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | no / sí | denegada |
| `plans` | billing | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | no / sí | denegada |
| `stripe_webhook_events` | billing | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (5) | no / no | denegada |
| `usage_monthly` | billing | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (5) | no / sí | denegada |
| `community_members` | community | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (4) | no / no | denegada |
| `community_posts` | community | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (4) | no / no | denegada |
| `community_reports` | community | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (4) | no / no | denegada |
| `mentoring_profiles` | community | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (4) | no / no | denegada |
| `mentoring_requests` | community | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (4) | no / no | denegada |
| `mentoring_slots` | community | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (4) | no / no | denegada |
| `company_continuity_processes` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (0) | no / no | denegada |
| `company_departures` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / no | denegada |
| `company_import_batches` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / no | denegada |
| `company_import_rows` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / no | denegada |
| `company_import_staging` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / no | denegada |
| `company_renewal_jobs` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / no | denegada |
| `company_reserved_seats` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / no | denegada |
| `company_seat_events` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / no | denegada |
| `company_seat_orders` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (6) | no / sí | denegada |
| `onboarding_milestone_confirmations` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / sí | denegada |
| `organization_contracts` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (6) | no / no | denegada |
| `organization_invitations` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (6) | no / no | denegada |
| `organization_memberships` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (6) | no / sí | denegada |
| `organization_messages` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (6) | no / sí | denegada |
| `organization_setup_drafts` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (5) | no / no | denegada |
| `organization_team_grants` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (6) | no / sí | denegada |
| `organization_team_members` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (6) | no / sí | denegada |
| `organization_teams` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (6) | no / sí | denegada |
| `organizations` | companies | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (6) | no / sí | denegada |
| `beta_feedback` | crm | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (0) | no / no | denegada |
| `beta_participants` | crm | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (0) | no / no | denegada |
| `client_data_requests` | crm | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (0) | no / no | denegada |
| `crm_accounts` | crm | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / no | denegada |
| `crm_activities` | crm | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (0) | no / no | denegada |
| `crm_contacts` | crm | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (0) | no / no | denegada |
| `retention_alerts` | crm | Personales | Fuente de verdad | Mientras el contrato esté vigente + 1 año | sí (1) | no / no | denegada |
| `bi_finance_payments` | finance | Financieros | Derivada | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (1) | no / no | denegada |
| `finance_alerts` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finance_cfdi` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finance_documents` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finance_entries` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finance_mutations_v2` | finance | Sin datos personales | Bitácora | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finance_obligation_payments` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finance_obligations` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finance_stripe_balance_transactions` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finance_stripe_payouts` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finance_stripe_sync_runs` | finance | Sin datos personales | Bitácora | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finops_contracts` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finops_invoices` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `finops_payments` | finance | Financieros | Fuente de verdad | 5 años (obligación fiscal MX); nunca se borra, se anula | sí (0) | no / no | denegada |
| `codezero_private.organization_access` | identity | Personales | Fuente de verdad | Permanente (auditoría) | sí (2) | no / sí | denegada |
| `codezero_private.platform_owner` | identity | Personales | Fuente de verdad | Permanente (auditoría) | sí (0) | no / no | denegada |
| `activation_events` | identity | Personales | Bitácora | Permanente (auditoría) | sí (4) | no / no | denegada |
| `admin_audit_log` | identity | Personales | Bitácora | Permanente (auditoría) | sí (5) | no / no | denegada |
| `client_core_audit` | identity | Personales | Bitácora | Permanente (auditoría) | sí (0) | no / no | denegada |
| `notice_preferences` | identity | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (1) | no / sí | denegada |
| `notice_read_states` | identity | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (1) | no / sí | denegada |
| `organization_audit_log` | identity | Personales | Bitácora | Permanente (auditoría) | sí (6) | no / no | denegada |
| `owner_support_sessions` | identity | Personales | Fuente de verdad | Permanente (auditoría) | sí (4) | no / no | denegada |
| `platform_permission_overrides` | identity | Personales | Fuente de verdad | Permanente (auditoría) | sí (0) | no / no | denegada |
| `platform_staff` | identity | Personales | Fuente de verdad | Permanente (auditoría) | sí (0) | no / no | denegada |
| `platform_staff_role_grants` | identity | Personales | Fuente de verdad | Permanente (auditoría) | sí (0) | no / no | denegada |
| `profiles` | identity | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | no / sí | denegada |
| `social_workflow_audit` | identity | Personales | Bitácora | Permanente (auditoría) | sí (4) | no / no | denegada |
| `user_inbox_notifications` | identity | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (1) | no / sí | denegada |
| `user_preferences` | identity | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (7) | no / sí | solo filas propias |
| `codezero_private.learning_resets` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (0) | no / no | denegada |
| `codezero_private.owner_self_learning_resets` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (0) | no / no | denegada |
| `codezero_private.position_programs` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (0) | no / no | denegada |
| `academic_lesson_checkpoints` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (2) | no / sí | denegada |
| `activity_attempts` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (1) | no / sí | denegada |
| `activity_progress_v1` | learning | Personales | Derivada | Mientras la cuenta exista; baja según solicitud LIF-01 | vista | no / sí | denegada |
| `courses` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | sí (0 visibles) / sí | denegada |
| `cs_course_units` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | no / sí | denegada |
| `exam_questions` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | sí (0 visibles) / sí | denegada |
| `exercises` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | sí (0 visibles) / sí | denegada |
| `learning_activity_catalog` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | no / sí | denegada |
| `learning_assignments` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | no / sí | denegada |
| `learning_development_plans` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (2) | no / sí | denegada |
| `learning_errors` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | no / sí | denegada |
| `learning_evidence` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | no / sí | denegada |
| `learning_evidence_history` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | no / sí | denegada |
| `learning_job_profiles` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | no / sí | denegada |
| `learning_mixed_release` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (4) | no / no | denegada |
| `learning_mixed_steps` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (4) | no / no | denegada |
| `learning_mixed_submission_steps` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | no / sí | denegada |
| `learning_practice_submissions` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (7) | no / sí | denegada |
| `learning_project_review_flows` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | no / sí | denegada |
| `learning_project_review_participants` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | no / sí | denegada |
| `learning_project_review_runs` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | no / sí | denegada |
| `learning_project_review_votes` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | no / sí | denegada |
| `lesson_progress` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | sí (0 visibles) / sí | denegada |
| `lessons` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | sí (0 visibles) / sí | denegada |
| `level_exams` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | sí (0 visibles) / sí | denegada |
| `level_projects` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | sí (0 visibles) / sí | denegada |
| `levels` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | sí (0 visibles) / sí | denegada |
| `owner_lesson_editorial_reviews` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (0) | no / no | denegada |
| `private_practice_progress` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (7) | no / sí | solo filas propias |
| `progress` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | no / sí | denegada |
| `support_faqs` | learning | Sin datos personales | Catálogo | Versionado; sin datos personales | sí (5) | sí (35 visibles) / sí | denegada |
| `tutor_requests` | learning | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (4) | no / no | denegada |
| `api_rate_limits` | operations | Sin datos personales | Bitácora | 30 días | sí (5) | no / no | denegada |
| `notification_delivery_events` | operations | Sin datos personales | Cola | 30 días tras completarse | sí (0) | no / no | denegada |
| `notification_outbox` | operations | Sin datos personales | Cola | 30 días tras completarse | sí (0) | no / no | denegada |
| `notification_suppressions` | operations | Personales | Fuente de verdad | Permanente (auditoría) | sí (0) | no / no | denegada |
| `operation_events` | operations | Sin datos personales | Bitácora | 30 días | sí (0) | no / no | denegada |
| `operational_worker_requests` | operations | Sin datos personales | Cola | 30 días tras completarse | sí (0) | no / no | denegada |
| `ops_job_attempts` | operations | Sin datos personales | Cola | 30 días tras completarse | sí (0) | no / no | denegada |
| `ops_jobs` | operations | Sin datos personales | Cola | 30 días tras completarse | sí (0) | no / no | denegada |
| `ops_runner_requests` | operations | Sin datos personales | Cola | 30 días tras completarse | sí (0) | no / no | denegada |
| `ops_schedules` | operations | Sin datos personales | Cola | 30 días tras completarse | sí (0) | no / no | denegada |
| `private_file_recovery` | operations | Personales | Derivada | 30 días | sí (0) | no / no | denegada |
| `private_file_worker_lease` | operations | Sin datos personales | Cola | 30 días tras completarse | sí (0) | no / no | denegada |
| `private_ticket_evidence_registry` | support | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (0) | no / no | denegada |
| `support_faq_feedback` | support | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (5) | no / no | solo filas propias |
| `support_suggestions` | support | Personales | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | sí (0 visibles) / sí | solo filas propias |
| `support_ticket_messages` | support | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | sí (0 visibles) / sí | denegada |
| `support_tickets` | support | Sensibles | Fuente de verdad | Mientras la cuenta exista; baja según solicitud LIF-01 | sí (6) | sí (0 visibles) / sí | denegada |

## Pendiente para cerrar DAT-01

- Revocar los 9 permisos `anon` señalados, previa prueba en QA.
- Prueba integral autenticada por rol (owner, admin de compañía, manager, learner) al final del roadmap.
- Revisión legal de la retención propuesta. Los plazos marcados son propuestas operativas, no dictamen legal.
