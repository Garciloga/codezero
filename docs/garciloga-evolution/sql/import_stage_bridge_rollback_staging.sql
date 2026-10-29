-- F4-03 BRIDGE SCHEMA ROLLBACK, LOCAL DISPOSABLE DB ONLY.
-- Never run on shared QA or production. Cannot erase audit history.
begin;
do $safe$
begin
 if to_regclass('codezero_private.evolution_import_batches') is null
  or to_regclass('codezero_private.evolution_import_audit') is null
 then raise exception 'EVOLUTION_BASE_SCHEMA_REQUIRED' using errcode='55000';end if;
 if exists(
   select 1 from codezero_private.evolution_import_audit
   where action in ('stage','rollback')
 ) then raise exception 'BRIDGE_AUDIT_HISTORY_PRESENT_NO_SCHEMA_ROLLBACK'
   using errcode='55000';end if;
end $safe$;
drop function if exists public.evolution_import_stage_summary(uuid,uuid,uuid);
drop function if exists public.evolution_import_rollback_stage(uuid,uuid,uuid,uuid);
drop function if exists public.evolution_import_stage(uuid,uuid,uuid,uuid,text);
-- This is permitted only when the audit has no stage/rollback events.
-- Otherwise historical employee/position links must never be discarded.
drop table if exists codezero_private.evolution_import_row_links;
alter table codezero_private.evolution_import_batches
 drop constraint evolution_import_batches_status_check;
alter table codezero_private.evolution_import_batches
 add constraint evolution_import_batches_status_check
 check(status in ('prepared','approved','rejected','voided'));
alter table codezero_private.evolution_import_batches
 drop constraint evolution_import_batches_revision_check;
alter table codezero_private.evolution_import_batches
 add constraint evolution_import_batches_revision_check
 check(revision between 1 and 3);
alter table codezero_private.evolution_import_audit
 drop constraint evolution_import_audit_action_check;
alter table codezero_private.evolution_import_audit
 add constraint evolution_import_audit_action_check
 check(action in ('prepare','approve','reject','void'));
alter table codezero_private.evolution_import_audit
 drop constraint evolution_import_audit_revision_check;
alter table codezero_private.evolution_import_audit
 add constraint evolution_import_audit_revision_check
 check(revision between 1 and 3);
alter table codezero_private.evolution_import_audit
 drop constraint evolution_import_audit_expected_revision_check;
alter table codezero_private.evolution_import_audit
 add constraint evolution_import_audit_expected_revision_check
 check(expected_revision between 0 and 2);
drop index if exists codezero_private.evolution_import_canonical_batch_id_uniq;
alter table codezero_private.evolution_import_batches
 drop column canonical_batch_id;
commit;
