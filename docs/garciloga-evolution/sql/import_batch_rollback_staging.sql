-- LOCAL/DISPOSABLE TEST-ONLY ROLLBACK. NOT A SUPABASE MIGRATION.
-- NEVER run on production or on a database that may contain real approvals.
-- Neither this draft nor the service creates/imports/invites real employees.
begin;
drop function if exists public.evolution_import_batch_read(uuid,uuid);
drop function if exists public.evolution_import_batch_decide(uuid,uuid,uuid,text,integer,text);
drop function if exists public.evolution_import_batch_prepare(uuid,uuid,text,integer,timestamptz);
drop table if exists codezero_private.evolution_import_audit;
drop table if exists codezero_private.evolution_import_batches;
drop function if exists codezero_private.evolution_import_audit_immutable();
-- Preserve shared codezero_private schema and all other components.
commit;
