-- READ-ONLY PRE-FLIGHT for Supabase project garciloga-qa ONLY.
-- Never run this to decide automatically to apply SQL or enable billing.
-- No DDL, no data reads from company rows, no Stripe calls, no grants.
WITH dependencies(name) AS (
 VALUES
  ('organizations'),('organization_memberships'),('profiles'),
  ('platform_internal_organizations'),('enterprise_modular_quotes'),
  ('enterprise_modular_quote_revisions'),
  ('enterprise_modular_test_checkout_intents'),
  ('enterprise_modular_test_payment_receipts'),
  ('enterprise_modular_test_paid_terms')
), proposed(name) AS (
 VALUES
  ('enterprise_modular_qa_seat_change_requests'),
  ('enterprise_modular_qa_seat_change_reviews'),
  ('enterprise_modular_qa_seat_test_execution_reservations'),
  ('enterprise_modular_qa_seat_amendment_invoices')
), all_tables AS (
 SELECT name,'dependency' AS category FROM dependencies
 UNION ALL SELECT name,'proposed' FROM proposed
), table_checks AS (
 SELECT a.name,a.category,
  c.oid IS NOT NULL AS exists,
  c.relrowsecurity AS rls_enabled
 FROM all_tables a
 LEFT JOIN pg_catalog.pg_namespace n ON n.nspname='public'
 LEFT JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid
  AND c.relname=a.name AND c.relkind IN ('r','p')
), quote_key AS (
 SELECT EXISTS(
  SELECT 1 FROM pg_catalog.pg_constraint con
  JOIN pg_catalog.pg_class t ON t.oid=con.conrelid
  JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace
  WHERE n.nspname='public' AND t.relname='enterprise_modular_quotes'
    AND con.contype IN ('p','u')
    AND pg_catalog.pg_get_constraintdef(con.oid) LIKE '%(id, organization_id)%'
 ) AS exists
), required_columns(table_name,column_name) AS (
 VALUES
 ('enterprise_modular_quotes','current_revision'),
 ('enterprise_modular_quotes','current_state'),
 ('enterprise_modular_test_paid_terms','stripe_invoice_id'),
 ('enterprise_modular_test_paid_terms','stripe_livemode'),
 ('enterprise_modular_test_paid_terms','paid_through'),
 ('enterprise_modular_test_paid_terms','seat_count'),
 ('enterprise_modular_test_paid_terms','stripe_price_id'),
 ('enterprise_modular_test_paid_terms','checkout_session_id'),
 ('enterprise_modular_test_checkout_intents','request_key'),
 ('platform_internal_organizations','platform_owner_id'),
 ('organization_memberships','active'),
 ('organization_memberships','role'),
 ('profiles','status')
), col_checks AS (
 SELECT r.table_name,r.column_name,
  c.column_name IS NOT NULL AS exists
 FROM required_columns r
 LEFT JOIN information_schema.columns c
  ON c.table_schema='public' AND c.table_name=r.table_name
  AND c.column_name=r.column_name
)
SELECT jsonb_build_object(
 'preflight','READ_ONLY_QA',
 'prerequisitesPresent',(
  SELECT count(*)=9 FROM table_checks
  WHERE category='dependency' AND exists
 ),
 'prerequisitesWithRls',(
  SELECT count(*)=9 FROM table_checks
  WHERE category='dependency' AND exists AND rls_enabled
 ),
 'quoteCompositeUnique',(SELECT exists FROM quote_key),
 'requiredColumnsPresent',(SELECT bool_and(exists) FROM col_checks),
 'missingDependencies',(
  SELECT coalesce(jsonb_agg(name ORDER BY name),'[]'::jsonb)
  FROM table_checks WHERE category='dependency' AND NOT exists
 ),
 'missingColumns',(
  SELECT coalesce(jsonb_agg(table_name||'.'||column_name ORDER BY table_name,column_name),'[]'::jsonb)
  FROM col_checks WHERE NOT exists
 ),
 'proposedTableStates',(
  SELECT jsonb_object_agg(name,
   jsonb_build_object('exists',exists,'rlsEnabled',rls_enabled))
  FROM table_checks WHERE category='proposed'
 )
) AS evidence;
