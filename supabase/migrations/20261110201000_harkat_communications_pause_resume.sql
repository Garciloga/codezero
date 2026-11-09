-- Harkat owner emergency stop/resume. Claimed jobs are never auto-replayed.
begin;
create or replace function public.harkat_set_communication_paused(
 p_campaign uuid,p_actor uuid,p_paused boolean
) returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare previous text; next_status text;
begin
 select status into previous from public.harkat_communication_campaigns
  where id=p_campaign and created_by=p_actor for update;
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active')
 then raise exception 'OWNER_REQUIRED'; end if;
 if p_paused and previous='queued' then next_status:='paused';
 elsif not p_paused and previous='paused' then next_status:='queued';
 else raise exception 'INVALID_CAMPAIGN_TRANSITION'; end if;
 update public.harkat_communication_campaigns
 set status=next_status,updated_at=now() where id=p_campaign;
 return next_status;
end;$$;
revoke all on function public.harkat_set_communication_paused(uuid,uuid,boolean)
 from public,anon,authenticated;
grant execute on function public.harkat_set_communication_paused(uuid,uuid,boolean)
 to service_role;
commit;
