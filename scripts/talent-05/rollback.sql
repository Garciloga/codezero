-- Disposable QA only. Deletes front 05 data. Does not touch front 01.
begin;
drop table public.talent05_exports,public.talent05_committee,public.talent05_revisions,
  public.talent05_documents,public.talent05_runs,public.talent05_rubrics;
drop function talent_private.talent05_guard_revision(),talent_private.talent05_guard_rubric(),talent_private.talent05_stamp(),
  talent_private.talent05_can_revision(uuid,uuid),talent_private.talent05_can_run(uuid,uuid),talent_private.talent05_can_assess(uuid,uuid);
commit;
