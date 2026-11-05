-- QA ONLY. Add covering indexes for Enterprise Modular FK references.
-- No row modification, no new grants, no changes to production.
create index if not exists enterprise_modular_quote_revisions_quote_org_fk_idx
 on public.enterprise_modular_quote_revisions(quote_id,organization_id);
create index if not exists enterprise_modular_quote_revisions_actor_fk_idx
 on public.enterprise_modular_quote_revisions(actor_id);
create index if not exists enterprise_modular_quote_revisions_consent_fk_idx
 on public.enterprise_modular_quote_revisions(customer_consent_by);
create index if not exists enterprise_modular_quote_revisions_approver_fk_idx
 on public.enterprise_modular_quote_revisions(owner_approved_by);
create index if not exists enterprise_modular_quotes_creator_fk_idx
 on public.enterprise_modular_quotes(created_by);
