-- F4 HANDOFF REVIEW · DISPOSABLE SCHEMA ROLLBACK ONLY.
-- NEVER run in shared QA or production. This will not remove audit history.
-- A handoff review, even rejected/voided, is an audited business decision.
begin;
do $safe$
begin
 if to_regclass('codezero_private.evolution_import_handoffs') is null
   or to_regclass('codezero_private.evolution_import_handoff_audit') is null
 then raise exception 'HANDOFF_SCHEMA_MISSING' using errcode='55000';end if;
 if exists(select 1 from codezero_private.evolution_import_handoffs)
    or exists(select 1 from codezero_private.evolution_import_handoff_audit)
 then raise exception 'HANDOFF_HISTORY_PRESENT_REFUSE_SCHEMA_ROLLBACK'
  using errcode='55000';end if;
end $safe$;
-- The activation preview is read-only but depends on the handoff snapshot.
drop function if exists public.evolution_import_activation_preview(uuid,uuid,uuid);
drop function if exists public.evolution_import_handoff_read(uuid,uuid,uuid);
drop function if exists public.evolution_import_handoff_decide(uuid,uuid,uuid,uuid,text,integer);
drop function if exists public.evolution_import_handoff_prepare(uuid,uuid,uuid,uuid);
drop function if exists codezero_private.evolution_handoff_snapshot(uuid,uuid);
drop table codezero_private.evolution_import_handoff_audit;
drop table codezero_private.evolution_import_handoffs;
commit;
