-- Covers organization_setup_drafts_operator_id_fkey (Supabase advisor: unindexed_foreign_keys).
-- Additive and idempotent; no policy, grant or data change.
create index if not exists organization_setup_drafts_operator_idx
  on public.organization_setup_drafts (operator_id);
