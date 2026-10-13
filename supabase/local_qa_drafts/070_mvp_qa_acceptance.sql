-- QA EXCLUSIVAMENTE EN POSTGRES 17 DESECHABLE: NO es una migración.
-- Este archivo requiere BEGIN y SET LOCAL garciloga.qa_ci_disposable del runner.
-- Datos ficticios, pruebas transaccionales y ROLLBACK obligatorio.
DO $gate$
BEGIN
 IF current_setting('garciloga.qa_ci_disposable',true) IS DISTINCT FROM 'isolated-postgres17'
    OR current_database() <> 'postgres'
    OR to_regclass('public.profiles') IS NULL
    OR to_regclass('codezero_private.organization_access') IS NULL
    OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated')
 THEN RAISE EXCEPTION 'DISPOSABLE_QA_CONTEXT_REQUIRED'; END IF;
END $gate$;

INSERT INTO auth.users(id,email,raw_user_meta_data)
VALUES('22222222-2222-4222-8222-222222222222','qa-tenant-b@example.invalid','{"full_name":"QA Tenant B"}'::jsonb);

-- Identidades: tenant A (existente del ensayo anterior) y tenant B (ficticio).
INSERT INTO public.organizations(id,name) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA Empresa A'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','QA Empresa B');
INSERT INTO public.organization_memberships(organization_id,user_id,display_name,role,active) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','QA Alumno A','learner',true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','QA Alumno B','learner',true);
INSERT INTO codezero_private.organization_access(organization_id,viewer_id,target_id,can_manage) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111',false),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','22222222-2222-4222-8222-222222222222',false);
INSERT INTO public.courses(id,slug,title,status)
VALUES(901,'qa-mvp-course','QA ficticio','published');
INSERT INTO public.levels(id,course_id,level_number,slug,title,sort_order,status) VALUES
 (911,901,1,'qa-mvp-level-1','QA Nivel 1',1,'published'),
 (912,901,2,'qa-mvp-level-2','QA Nivel 2',2,'published');
INSERT INTO public.lessons(id,level_id,slug,title,sort_order,status) VALUES
 (913,911,'qa-mvp-lesson-1','QA Lección 1',1,'published'),
 (914,912,'qa-mvp-lesson-2','QA Lección 2',2,'published');
INSERT INTO public.lesson_progress(user_id,lesson_id,status,progress_percent) VALUES
 ('11111111-1111-4111-8111-111111111111',913,'in_progress',50),
 ('22222222-2222-4222-8222-222222222222',913,'in_progress',10);
INSERT INTO public.support_tickets(id,user_id,subject,description,status) VALUES
 (1001,'11111111-1111-4111-8111-111111111111','Ayuda A','Ticket sintético de empresa A','open'),
 (1002,'22222222-2222-4222-8222-222222222222','Ayuda B','Ticket sintético de empresa B','open');
INSERT INTO public.support_ticket_messages(id,ticket_id,sender_user_id,sender_role,body) VALUES
 (2001,1001,'11111111-1111-4111-8111-111111111111','user','Mensaje ficticio A'),
 (2002,1002,'22222222-2222-4222-8222-222222222222','user','Mensaje ficticio B');

-- Los permisos sobre columnas sensibles y soluciones se prueban sin elevar privilegios.
DO $privileges$
BEGIN
 IF has_table_privilege('anon','public.profiles','SELECT')
 OR has_table_privilege('authenticated','public.exercise_solutions','SELECT')
 OR has_table_privilege('authenticated','public.exam_solutions','SELECT')
 OR has_table_privilege('authenticated','public.support_tickets','INSERT')
 OR has_table_privilege('authenticated','public.support_ticket_messages','INSERT')
 OR has_table_privilege('authenticated','public.organization_memberships','UPDATE')
 OR has_column_privilege('authenticated','public.profiles','role','UPDATE')
 OR has_column_privilege('authenticated','public.profiles','plan_name','UPDATE')
 OR has_column_privilege('authenticated','public.profiles','stripe_customer_id','UPDATE')
 THEN RAISE EXCEPTION 'MVP_PRIVILEGE_REGRESSION'; END IF;
 IF (SELECT count(*) FROM public.profiles WHERE id IN
  ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'))<>2
 OR (SELECT count(*) FROM public.usage_monthly WHERE user_id IN
  ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'))<>2
 THEN RAISE EXCEPTION 'MVP_AUTH_TRIGGER_REGRESSION'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_class
   WHERE oid='public.account_entitlements'::regclass AND reloptions @> ARRAY['security_invoker=true'])
 THEN RAISE EXCEPTION 'MVP_ENTITLEMENTS_VIEW_NOT_INVOKER'; END IF;
END $privileges$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
DO $tenant_a$
BEGIN
 IF (SELECT count(*) FROM public.profiles)<>1
 OR (SELECT count(*) FROM public.usage_monthly)<>1
 OR (SELECT count(*) FROM public.lesson_progress)<>1
 OR (SELECT count(*) FROM public.support_tickets)<>1
 OR (SELECT count(*) FROM public.support_ticket_messages)<>1
 OR (SELECT count(*) FROM public.organizations)<>1
 OR (SELECT count(*) FROM public.organization_memberships)<>1
 OR (SELECT count(*) FROM codezero_private.organization_access)<>1
 OR (SELECT count(*) FROM public.levels)<>1
 OR (SELECT count(*) FROM public.lessons)<>1
 THEN RAISE EXCEPTION 'TENANT_A_RLS_OR_FREE_TIER_FAILURE'; END IF;
 IF EXISTS (SELECT 1 FROM public.profiles WHERE id='22222222-2222-4222-8222-222222222222')
 OR EXISTS (SELECT 1 FROM public.support_tickets WHERE user_id='22222222-2222-4222-8222-222222222222')
 THEN RAISE EXCEPTION 'TENANT_A_CROSS_TENANT_LEAK'; END IF;
END $tenant_a$;
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
DO $tenant_b$
BEGIN
 IF (SELECT count(*) FROM public.profiles)<>1
 OR (SELECT count(*) FROM public.usage_monthly)<>1
 OR (SELECT count(*) FROM public.lesson_progress)<>1
 OR (SELECT count(*) FROM public.support_tickets)<>1
 OR (SELECT count(*) FROM public.support_ticket_messages)<>1
 OR (SELECT count(*) FROM public.organizations)<>1
 OR (SELECT count(*) FROM public.organization_memberships)<>1
 OR (SELECT count(*) FROM codezero_private.organization_access)<>1
 OR (SELECT count(*) FROM public.levels)<>1
 OR (SELECT count(*) FROM public.lessons)<>1
 THEN RAISE EXCEPTION 'TENANT_B_RLS_OR_FREE_TIER_FAILURE'; END IF;
 IF EXISTS (SELECT 1 FROM public.profiles WHERE id='11111111-1111-4111-8111-111111111111')
 OR EXISTS (SELECT 1 FROM public.support_tickets WHERE user_id='11111111-1111-4111-8111-111111111111')
 THEN RAISE EXCEPTION 'TENANT_B_CROSS_TENANT_LEAK'; END IF;
END $tenant_b$;
RESET ROLE;

SET LOCAL ROLE anon;
DO $anonymous$
BEGIN
 IF has_table_privilege('anon','public.profiles','SELECT')
 OR has_table_privilege('anon','public.lesson_progress','SELECT')
 OR has_table_privilege('anon','public.support_tickets','SELECT')
 OR has_table_privilege('anon','public.organization_memberships','SELECT')
 THEN RAISE EXCEPTION 'ANONYMOUS_PRIVATE_TABLE_ACCESS'; END IF;
END $anonymous$;
RESET ROLE;

-- Aserción negativa: un porcentaje fuera de 0..100 debe fallar en la BD.
DO $check_constraint$
BEGIN
 BEGIN
  INSERT INTO public.lesson_progress(user_id,lesson_id,status,progress_percent)
  VALUES('11111111-1111-4111-8111-111111111111',914,'completed',101);
  RAISE EXCEPTION 'MVP_PROGRESS_CHECK_MISSING';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $check_constraint$;

-- Ningún fixture sintético, ticket, usuario, progreso o empresa se conserva.
ROLLBACK;
