-- Destructive QA rollback of extension ONLY. Foundation data is preserved.
begin;
drop function public.talent_hiring_v1(uuid,uuid,uuid,uuid,text,jsonb);
drop table talent_private.hiring_outbox,talent_private.hiring_events,talent_private.hiring_lists,
 talent_private.hiring_publications,talent_private.hiring_rooms,talent_private.hiring_members;
commit;
