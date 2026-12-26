-- DESTRUCTIVE extension rollback: disposable QA only. Does not undo canonical
-- membership position updates or outcomes; those need a reviewed data recovery plan.
begin;
drop function public.talent_development_command_v1(uuid,uuid,text,uuid,integer,jsonb);
drop table public.talent_development_events;
drop table public.talent_development_reviews;
drop table public.talent_development_bridges;
drop function talent_private.development_owner(uuid,uuid);
drop function talent_private.development_member(uuid,uuid);
commit;
