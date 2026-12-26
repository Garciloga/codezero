-- Owner's posthire notes are private unless explicitly approved for employer visibility.
begin;
alter table public.talent_employer_hire_events
 add column if not exists visible_to_employer boolean not null default false;
create index if not exists talent_employer_hire_events_shared
 on public.talent_employer_hire_events(request_id,created_at desc)
 where visible_to_employer=true;
create or replace function public.talent_employer_request_replacement(
 p_request uuid,p_hire uuid,p_actor uuid,p_reason text
) returns uuid language plpgsql security invoker set search_path=public as $$
declare row public.talent_employer_hires%rowtype; new_id uuid;
begin
 if length(btrim(p_reason))<8 or length(p_reason)>2000 then raise exception 'TALENT_INVALID_REASON'; end if;
 select * into row from public.talent_employer_hires
 where id=p_hire and request_id=p_request for update;
 if not found or row.status not in ('onboarding','active','exited') then
  raise exception 'TALENT_REPLACEMENT_UNAVAILABLE'; end if;
 if row.guarantee_end_at is null or row.guarantee_end_at<current_date then
  raise exception 'TALENT_GUARANTEE_EXPIRED'; end if;
 update public.talent_employer_hires set status='replacement_requested',
  updated_by=p_actor,updated_at=now() where id=p_hire;
 insert into public.talent_employer_hire_events(request_id,hire_id,kind,summary,actor_id,visible_to_employer)
 values(p_request,p_hire,'replacement_requested',p_reason,p_actor,true) returning id into new_id;
 return new_id;
end;$$;
revoke all on function public.talent_employer_request_replacement(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.talent_employer_request_replacement(uuid,uuid,uuid,text) to service_role;
commit;