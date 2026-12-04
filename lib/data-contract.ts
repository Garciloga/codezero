/** DAT-01 · contrato de datos de la plataforma. Cada relación de producción debe quedar clasificada aquí. */
export type Pii='none'|'personal'|'sensitive'|'financial';
export type Role='truth'|'derived'|'log'|'catalog'|'queue';
export type Domain='identity'|'companies'|'learning'|'assessment'|'support'|'service360'|'community'|'billing'|'finance'|'operations'|'analytics'|'crm'|'platform';
export type Classification={domain:Domain;owner:string;pii:Pii;role:Role;retention:string};
const OWNERS:Record<Domain,string>={identity:'Owner · Seguridad',companies:'Customer Success',learning:'Calidad académica',assessment:'Calidad académica',support:'Soporte',service360:'Operación Service 360°',community:'Calidad académica',billing:'Finanzas',finance:'Finanzas',operations:'Ingeniería',analytics:'Ingeniería',crm:'Ventas',platform:'Ingeniería'};
const R={account:'Mientras la cuenta exista; baja según solicitud LIF-01',fiscal:'5 años (obligación fiscal MX); nunca se borra, se anula',log:'90 días salvo auditoría',audit:'Permanente (auditoría)',catalog:'Versionado; sin datos personales',queue:'30 días tras completarse',review:'400 días por evento (AC-02); baja con la cuenta',company:'Mientras el contrato esté vigente + 1 año'};
type Rule={match:RegExp;c:Omit<Classification,'owner'>};
// Order matters: first match wins. Specific names go before prefixes.
const RULES:Rule[]=[
 // Service 360° customer operations are classified independently of platform support.
 {match:/^public\.service360_ticket_duplicates$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.service360_portal_articles$/,c:{domain:'service360',pii:'sensitive',role:'catalog',retention:R.company}},
 {match:/^codezero_private\.service360_portal_documents$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^codezero_private\.service360_portal_access$/,c:{domain:'service360',pii:'personal',role:'truth',retention:'Hasta revocar el acceso o dar de baja el expediente o la cuenta'}},
 {match:/^public\.service360_training_assignments$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.service360_(calls|satisfaction)$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.service360_quality_(reviews|approvals)$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.service360_routing_(agents|qualifications|agent_departments)$/,c:{domain:'service360',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.service360_sla_escalation_rules$/,c:{domain:'service360',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.service360_automation_rules$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.service360_routing_(settings|department_rules)$/,c:{domain:'service360',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.service360_(customers|customer_tickets|customer_commitments)$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.service360_harkat_sharing$/,c:{domain:'service360',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.service360_resend_(threads|dispatch|references)$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.service360_whatsapp_(threads|dispatch|receipts)$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.service360_(tickets|notes|inbound_messages|outbound_messages|external_threads)$/,c:{domain:'service360',pii:'sensitive',role:'truth',retention:'Retención contractual y por jurisdicción pendiente de activar'}},
 {match:/^public\.service360_staff$/,c:{domain:'service360',pii:'personal',role:'truth',retention:'Hasta la baja del rol o de la membresía'}},
 {match:/^public\.service360_(brands|business_units|departments|sla_rules|sla_calendars|sla_closures|quality_weights|external_channels)$/,c:{domain:'service360',pii:'none',role:'truth',retention:'Retención contractual pendiente de activar'}},
 {match:/^public\.service360_audit$/,c:{domain:'service360',pii:'personal',role:'log',retention:'Retención de auditoría por jurisdicción pendiente de activar'}},
 // Prepared Prisma relations added after the production snapshot. This is a
 // classification of candidate schemas, not a claim of remote installation.
 {match:/^public\.detroid_(evaluation_journals|team_assignments|team_assignment_seats|editorial_scenarios|company_library)$/,c:{domain:'learning',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.detroid_(evaluation_audit|team_assignment_audit|editorial_audit|company_audit)$/,c:{domain:'learning',pii:'sensitive',role:'log',retention:R.audit}},
 {match:/^public\.detroid_(editorial_versions|company_versions)$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.detroid_(team_review_seals|org_analytics_cohorts)$/,c:{domain:'learning',pii:'sensitive',role:'derived',retention:R.company}},
 {match:/^codezero_private\.detroid_(attempts|academic_submissions)$/,c:{domain:'assessment',pii:'sensitive',role:'truth',retention:R.account}},
 {match:/^codezero_private\.detroid_chapter_rubrics$/,c:{domain:'assessment',pii:'personal',role:'truth',retention:R.catalog}},
 {match:/^codezero_private\.laboratory_grants$/,c:{domain:'identity',pii:'personal',role:'truth',retention:R.company}},
 // Suite Growth relations from dated migrations; classification does not claim remote installation.
 {match:/^public\.suite_(one_on_ones|growth_checkins|growth_amendments|mentoring_sessions|career_targets|enterprise_projects)$/,c:{domain:'learning',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.suite_enterprise_project_events$/,c:{domain:'learning',pii:'sensitive',role:'log',retention:R.audit}},
 {match:/^public\.suite_(mentor_preferences|training_campaigns|academy_read_progress)$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.suite_training_campaign_results$/,c:{domain:'learning',pii:'personal',role:'derived',retention:R.company}},
 // Centro Global de Comunicados (20261106); classification does not claim they exist in the production snapshot.
 {match:/^public\.platform_announcements$/,c:{domain:'operations',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.platform_announcement_dismissals$/,c:{domain:'operations',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.platform_announcement_audit$/,c:{domain:'operations',pii:'personal',role:'log',retention:'Calendario de retención pendiente de aprobación; auditoría de comunicados'}},
 // F8 tables integrated from Zona; classification does not claim they exist in the production snapshot.
 {match:/^public\.notification_email_preferences$/,c:{domain:'identity',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.notification_email_templates$/,c:{domain:'operations',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.notification_email_outbox$/,c:{domain:'operations',pii:'personal',role:'queue',retention:'Calendario de retención pendiente de aprobación; no se activa borrado automático'}},
 {match:/^public\.notification_email_(events|receipts)$/,c:{domain:'operations',pii:'personal',role:'log',retention:'Calendario de retención pendiente de aprobación; vinculadas al trabajo de correo'}},
 {match:/^public\.notification_email_(daily_quota|quota_reservations)$/,c:{domain:'operations',pii:'personal',role:'derived',retention:'Calendario de retención pendiente de aprobación (F8)'}},
 {match:/^public\.notification_email_suppressions$/,c:{domain:'operations',pii:'personal',role:'truth',retention:'Mientras exista la cuenta o hasta remediación auditada; nunca se borra por volver a consentir'}},

 // Relations from 2026-11-03/04 migrations, classified from their column definitions.
 // Like the groups above, this does not claim they exist in the production snapshot.
 {match:/^public\.(addon_module_features|plan_addon_inclusions)$/,c:{domain:'billing',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.suite_module_audit$/,c:{domain:'billing',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.business_module_entitlements$/,c:{domain:'companies',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.business_module_entitlement_audit$/,c:{domain:'companies',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.business_bi_(voice_feedback|quality_reviews|customer_observations)$/,c:{domain:'analytics',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.business_bi_(service_requests|talent_interests|talent_opportunities)$/,c:{domain:'analytics',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.business_ops_settings$/,c:{domain:'operations',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.business_ops_absences$/,c:{domain:'operations',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.business_ops_(audit|events)$/,c:{domain:'operations',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.business_ops_pulse_snapshots$/,c:{domain:'operations',pii:'personal',role:'derived',retention:R.company}},
 {match:/^public\.business_ops_notifications$/,c:{domain:'operations',pii:'personal',role:'queue',retention:R.queue}},
 {match:/^public\.business_ops_(article_versions|articles|comments|critical_roles|handoff_items|handoffs|onboarding_tasks|onboarding_templates|onboardings|tasks|workflow_templates|workflows)$/,c:{domain:'operations',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.owner_vendor_budgets$/,c:{domain:'finance',pii:'financial',role:'truth',retention:R.fiscal}},
 {match:/^public\.perf_(reviews|review_scores|development_plans|plan_key_results)$/,c:{domain:'learning',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.perf_review_cycles$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.perf_external_(invitations|submissions)$/,c:{domain:'assessment',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.screening_(cases|checks|evidence_files)$/,c:{domain:'assessment',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.commercial_plan_(catalog|entitlements)$/,c:{domain:'billing',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.commercial_plan_test_orders$/,c:{domain:'billing',pii:'financial',role:'truth',retention:R.fiscal}},
 {match:/^public\.commercial_plan_test_events$/,c:{domain:'billing',pii:'none',role:'log',retention:R.audit}},
 {match:/^public\.perf_360_included_cycle_claims$/,c:{domain:'billing',pii:'personal',role:'truth',retention:R.fiscal}},
 {match:/^public\.screening_audit_events$/,c:{domain:'assessment',pii:'sensitive',role:'log',retention:R.audit}},
 {match:/^public\.suite_lead_receipts$/,c:{domain:'crm',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.welcome_preferences$/,c:{domain:'identity',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.talent_od_(payments|quotes)$/,c:{domain:'billing',pii:'financial',role:'truth',retention:R.fiscal}},
 {match:/^public\.talent_od_events$/,c:{domain:'crm',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.talent_od_(profiles|candidate_invites|evaluation_invites|evaluation_responses|feedback|interviews|placements)$/,c:{domain:'assessment',pii:'sensitive',role:'truth',retention:R.account}},
 {match:/^public\.talent_od_(accounts|requests|exercises)$/,c:{domain:'crm',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.commercial_modules$/,c:{domain:'billing',pii:'none',role:'catalog',retention:R.catalog}},
 // Stripe SKU catalog table (internal name); kept on its own line so copy audits do not read it as product wording.
 {match:/^public\.enterprise_live_sku_certifications$/,c:{domain:'billing',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.(commercial_audit_log|commercial_stripe_events|enterprise_live_event_inbox|enterprise_live_payment_receipts)$/,c:{domain:'billing',pii:'financial',role:'log',retention:R.fiscal}},
 {match:/^public\.enterprise_live_(license_grants|license_seats|order_intents)$/,c:{domain:'billing',pii:'financial',role:'truth',retention:R.fiscal}},
 {match:/^public\.talent_finance_(audit|events|receipts)$/,c:{domain:'finance',pii:'financial',role:'log',retention:R.fiscal}},
 {match:/^public\.(talent_finance_.*|talent_billing_events|talent_subscriptions|talent_warranties)$/,c:{domain:'finance',pii:'financial',role:'truth',retention:R.fiscal}},
 {match:/^public\.talent_feature_flags$/,c:{domain:'companies',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.(talent_network_audit_events|talent_pipeline_events)$/,c:{domain:'crm',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.talent_network_suppression$/,c:{domain:'crm',pii:'personal',role:'truth',retention:R.audit}},
 {match:/^public\.(talent_network_partners|talent_network_sources|talent_clients|talent_vacancies|talent_vacancy_members)$/,c:{domain:'crm',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.(talent_candidates|talent_applications|talent_assessments|talent_consents|talent_evidence|talent_interviews|talent_offers|talent_outcomes|talent_placements|talent_shortlists|talent_shortlist_items|talent_network_candidates|talent_network_outreach_tasks|talent_od_evaluation_reviews)$/,c:{domain:'assessment',pii:'sensitive',role:'truth',retention:R.account}},
 {match:/^public\.(tt_branches|tt_departments|tt_unions|tt_organization_settings)$/,c:{domain:'companies',pii:'none',role:'truth',retention:R.company}},
 // Workforce, HR, Free, Harkat, Stripe finance links and Nara tables from later migrations (classified by family).
 {match:/^public\.emp_doc_activity$/,c:{domain:'companies',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.emp_doc_(files|folders|pending_uploads|signature_requests|signatures)$/,c:{domain:'companies',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.(hr_employee_contract_activity|hr_offboarding_events)$/,c:{domain:'companies',pii:'sensitive',role:'log',retention:R.audit}},
 {match:/^public\.hr_.*$/,c:{domain:'companies',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.free_organization_audit$/,c:{domain:'companies',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.free_time_command_results$/,c:{domain:'operations',pii:'personal',role:'log',retention:R.log}},
 {match:/^public\.free_.*$/,c:{domain:'companies',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.platform_internal_organizations$/,c:{domain:'companies',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.harkat_communication_delivery_jobs$/,c:{domain:'crm',pii:'personal',role:'queue',retention:R.queue}},
 {match:/^public\.(harkat_communication_(delivery_receipts|geo_audit|preference_audit|test_receipts|test_sends)|harkat_commercial_template_sends|harkat_pipeline_events)$/,c:{domain:'crm',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.harkat_communication_dispatch_quotas$/,c:{domain:'crm',pii:'none',role:'derived',retention:R.log}},
 {match:/^public\.harkat_.*$/,c:{domain:'crm',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.stripe_invoice_finance_snapshots$/,c:{domain:'finance',pii:'financial',role:'derived',retention:R.fiscal}},
 {match:/^public\.stripe_(invoice_charge_links|refund_charge_links)$/,c:{domain:'finance',pii:'financial',role:'truth',retention:R.fiscal}},
 {match:/^public\.leave_(approval_actions|cancellation_actions|future_reservation_events|journal_postings|manager_delegation_revocations|manager_reassignment_events|policy_assignment_events|holiday_calendar_revisions)$/,c:{domain:'operations',pii:'sensitive',role:'log',retention:R.audit}},
 {match:/^public\.(leave_.*|employee_time_off_policy_assignments)$/,c:{domain:'operations',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.tt_(approval_settings|presence_settings|holiday_calendars|holidays|mx_labor_limit_schedule|cost_centers)$/,c:{domain:'operations',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.tt_(payroll_exports|payroll_periods|timecard_pay_buckets|comp_time_ledger|retroactive_adjustments)$/,c:{domain:'finance',pii:'financial',role:'truth',retention:R.fiscal}},
 {match:/^public\.tt_(punch_audit_logs|overtime_approval_actions|mx_inspection_exports)$/,c:{domain:'operations',pii:'sensitive',role:'log',retention:R.audit}},
 {match:/^public\.tt_calculated_timecards$/,c:{domain:'operations',pii:'sensitive',role:'derived',retention:R.company}},
 {match:/^public\.tt_.*$/,c:{domain:'operations',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.nara_site_pages$/,c:{domain:'platform',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.nara_question_memory$/,c:{domain:'platform',pii:'personal',role:'derived',retention:R.log}},
 {match:/^public\.nara_source_votes$/,c:{domain:'platform',pii:'personal',role:'truth',retention:R.account}},

 {match:/^public\.internal_work_items$/,c:{domain:'operations',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.(profiles|user_preferences|notice_preferences|notice_read_states|user_inbox_notifications)$/,c:{domain:'identity',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.(platform_staff|platform_staff_role_grants|platform_permission_overrides|owner_support_sessions)$|^codezero_private\.(platform_owner|organization_access)$/,c:{domain:'identity',pii:'personal',role:'truth',retention:R.audit}},
 {match:/^public\.(admin_audit_log|organization_audit_log|client_core_audit|social_workflow_audit|activation_events)$/,c:{domain:'identity',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.(organization_bi_daily_v1|bi_daily_metrics_v1)$/,c:{domain:'analytics',pii:'none',role:'derived',retention:R.company}},
 {match:/^public\.(bi_refresh_runs|bi_source_connectors)$/,c:{domain:'analytics',pii:'none',role:'log',retention:R.log}},
 {match:/^public\.bi_finance_payments$/,c:{domain:'finance',pii:'financial',role:'derived',retention:R.fiscal}},
 {match:/^public\.onboarding_milestone_confirmations$/,c:{domain:'companies',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.(organizations|organization_.*|company_.*)$/,c:{domain:'companies',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.(crm_.*|retention_alerts|client_data_requests)$/,c:{domain:'crm',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.(finance_mutations_v2|finance_stripe_sync_runs)$/,c:{domain:'finance',pii:'none',role:'log',retention:R.fiscal}},
 {match:/^public\.(finance_.*|finops_.*)$/,c:{domain:'finance',pii:'financial',role:'truth',retention:R.fiscal}},
 // P0 commercial discounts (Pendiente 13): grants and reservations are billing truth; grant events are permanent audit.
 {match:/^public\.p0_discount_grant_events$/,c:{domain:'billing',pii:'financial',role:'log',retention:R.audit}},
 {match:/^public\.(p0_discount_grants|p0_discount_checkout_reservations)$/,c:{domain:'billing',pii:'financial',role:'truth',retention:R.fiscal}},
 {match:/^public\.(account_addons|account_cancellation_history|addon_billing_operations|stripe_webhook_events|usage_monthly)$|^public\.account_entitlements$/,c:{domain:'billing',pii:'financial',role:'truth',retention:R.fiscal}},
 {match:/^public\.(addons|plans)$/,c:{domain:'billing',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.(mobile_devices|mobile_push_outbox|mobile_sync_mutations)$/,c:{domain:'identity',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.mobile_study_accounts$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.mobile_study_checkpoints$/,c:{domain:'learning',pii:'sensitive',role:'truth',retention:R.account}},
 {match:/^public\.mobile_study_journal$/,c:{domain:'learning',pii:'sensitive',role:'log',retention:R.account}},
 {match:/^public\.learning_mobile_evidence$/,c:{domain:'assessment',pii:'sensitive',role:'truth',retention:R.account}},
 {match:/^public\.addon_waitlist$/,c:{domain:'billing',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.(courses|lessons|levels|level_exams|level_projects|exercises|exam_questions|learning_activity_catalog|learning_job_profiles|learning_mixed_release|learning_mixed_steps|cs_course_units|support_faqs)$/,c:{domain:'learning',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.(exercise_solutions|exam_solutions)$/,c:{domain:'assessment',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.(exam_attempts|exam_sittings|exercise_attempts|cs_course_attempts|cs_course_projects|project_submissions)$|^codezero_private\.position_assessments$/,c:{domain:'assessment',pii:'sensitive',role:'truth',retention:R.account}},
 {match:/^public\.(certificates|certificate_publications|issued_block_diplomas|public_portfolios)$/,c:{domain:'assessment',pii:'personal',role:'truth',retention:R.audit}},
 {match:/^public\.activity_progress_v1$/,c:{domain:'learning',pii:'personal',role:'derived',retention:R.account}},
 {match:/^public\.(course_drafts|course_draft_versions)$/,c:{domain:'learning',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.(draft_course_versions|draft_course_units)$/,c:{domain:'learning',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.draft_course_unit_keys$/,c:{domain:'assessment',pii:'none',role:'truth',retention:R.catalog}},
 {match:/^public\.course_editorial_events$/,c:{domain:'learning',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.workshops$/,c:{domain:'learning',pii:'none',role:'catalog',retention:R.catalog}},
 {match:/^public\.(organization_playbooks|organization_weekly_league)$/,c:{domain:'learning',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.(eco_module_settings|eco_items|eco_item_versions|eco_assignments)$/,c:{domain:'learning',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.(eco_progress|eco_sync_ops|eco_pulse_cards|eco_pulse_preferences|eco_session_seats|eco_portal_members|eco_launch_plans|eco_launch_tasks|eco_guild_members|eco_posts|eco_post_reports|eco_offline_grants|eco_assets|eco_portal_invites|eco_network_guild_members)$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.organization_playbook_reads$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.organization_course_assignments$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.course_lesson_reads$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.workshop_participants$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.opportunity_(profiles|records)$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.practice_review_events$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.review}},
 {match:/^public\.(impact_studies|impact_measurements)$/,c:{domain:'analytics',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.(succession_roles|succession_candidates)$/,c:{domain:'learning',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.(feedback_requests|feedback_reviewers|mentoring_pairs)$/,c:{domain:'learning',pii:'sensitive',role:'truth',retention:R.company}},
 {match:/^public\.organization_credentials$/,c:{domain:'learning',pii:'none',role:'catalog',retention:R.company}},
 {match:/^public\.organization_credential_awards$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.(organization_academies|organization_academy_items)$/,c:{domain:'learning',pii:'none',role:'catalog',retention:R.company}},
 {match:/^public\.(training_plans|training_plan_items|training_plan_targets)$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.company}},
 {match:/^public\.organization_api_keys$/,c:{domain:'identity',pii:'none',role:'truth',retention:R.company}},
 {match:/^public\.organization_api_requests$/,c:{domain:'identity',pii:'none',role:'log',retention:R.log}},
 {match:/^public\.(activity_attempts|lesson_progress|progress|private_practice_progress|academic_lesson_checkpoints|learning_.*|owner_lesson_editorial_reviews|tutor_requests)$|^codezero_private\.(learning_resets|owner_self_learning_resets|position_programs)$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.(support_tickets|support_ticket_messages|private_ticket_evidence_registry)$/,c:{domain:'support',pii:'sensitive',role:'truth',retention:R.account}},
 {match:/^public\.(support_suggestions|support_faq_feedback)$/,c:{domain:'support',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.(community_.*|mentoring_.*)$/,c:{domain:'community',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.(beta_feedback|beta_participants)$/,c:{domain:'crm',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.(platform_usage_daily|platform_usage_receipts|platform_usage_start)$/,c:{domain:'analytics',pii:'personal',role:'derived',retention:'400 días'}},
 {match:/^public\.site_daily_metrics$/,c:{domain:'analytics',pii:'none',role:'derived',retention:'Permanente (agregado)'}},
 {match:/^public\.(ops_jobs|ops_job_attempts|ops_schedules|ops_runner_requests|operational_worker_requests|notification_outbox|notification_delivery_events|private_file_worker_lease)$/,c:{domain:'operations',pii:'none',role:'queue',retention:R.queue}},
 {match:/^public\.notification_suppressions$/,c:{domain:'operations',pii:'personal',role:'truth',retention:R.audit}},
 {match:/^public\.(operation_events|api_rate_limits)$/,c:{domain:'operations',pii:'none',role:'log',retention:'30 días'}},
 {match:/^public\.(orbit_skill_endorsement_consent|orbit_skill_endorsements)$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.client_demo_share_links$/,c:{domain:'crm',pii:'none',role:'truth',retention:'Hasta su vencimiento o revocación; auditoría del creador'}},
 {match:/^public\.p0_discount_adjustments$/,c:{domain:'billing',pii:'financial',role:'log',retention:R.fiscal}},
 {match:/^public\.(platform_presence_state|platform_presence_daily)$/,c:{domain:'analytics',pii:'personal',role:'derived',retention:'93 días (historial diario, cron); estado actual mientras exista la cuenta'}},
 {match:/^public\.(skillproof_proofs|skillproof_links|evolution_share_cards)$/,c:{domain:'learning',pii:'personal',role:'truth',retention:R.account}},
 {match:/^public\.skillproof_events$/,c:{domain:'learning',pii:'personal',role:'log',retention:R.audit}},
 {match:/^public\.prisma_conversation_attempts$/,c:{domain:'assessment',pii:'sensitive',role:'truth',retention:R.account}},
 {match:/^public\.prisma_organization_templates$/,c:{domain:'learning',pii:'none',role:'catalog',retention:R.company}},
 {match:/^public\.private_file_recovery$/,c:{domain:'operations',pii:'personal',role:'derived',retention:'30 días'}},
];
export function classify(relation:string):Classification|null{
 const r=RULES.find(x=>x.match.test(relation));return r?{...r.c,owner:OWNERS[r.c.domain]}:null;
}
export type Permission={kind:'table'|'view';rls:boolean|null;policies:number;anon_select:boolean;auth_select:boolean;auth_write:boolean;anon_visible_rows?:number;client_write_scope:'denied'|'own_rows'};
/** Findings that turn grants plus classification into actions. RLS is the only barrier wherever a grant exists. */
export function permissionFindings(relations:Record<string,Permission>){
 const out:{relation:string;level:'critical'|'warning'|'info';code:string;detail:string}[]=[];
 for(const [name,p] of Object.entries(relations)){
  const c=classify(name);if(!c){out.push({relation:name,level:'critical',code:'UNCLASSIFIED',detail:'Sin dueño, nivel de datos ni retención'});continue;}
  if(p.kind==='table'&&!p.rls)out.push({relation:name,level:'critical',code:'RLS_OFF',detail:'Tabla sin RLS'});
  if(p.anon_select&&(p.anon_visible_rows??0)>0&&c.role!=='catalog')out.push({relation:name,level:'critical',code:'ANON_EXPOSED',detail:`${p.anon_visible_rows} filas visibles sin sesión`});
  if(p.anon_select&&c.pii!=='none')out.push({relation:name,level:'warning',code:'ANON_GRANT_ON_PII',detail:'anon tiene SELECT; RLS lo bloquea (0 filas), pero es una sola capa'});
  if(p.client_write_scope!=='denied'&&(c.role==='catalog'||c.role==='log'||c.domain==='finance'||c.domain==='billing'&&c.role!=='truth'))out.push({relation:name,level:'critical',code:'CLIENT_WRITE_ON_PROTECTED',detail:'Un cliente puede escribir en catálogo, bitácora o finanzas'});
  if(p.auth_write&&p.client_write_scope==='denied')out.push({relation:name,level:'info',code:'UNUSED_WRITE_GRANT',detail:'authenticated conserva GRANT de escritura, pero solo hay políticas restrictivas: escritura efectiva denegada'});
  if(p.kind==='table'&&p.rls&&p.policies===0&&(p.auth_select||p.auth_write))out.push({relation:name,level:'info',code:'GRANT_WITHOUT_POLICY',detail:'Grant sin políticas: RLS niega todo; el grant sobra'});
 }
 return out;
}
