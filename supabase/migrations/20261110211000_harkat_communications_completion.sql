-- Close only fully processed Harkat campaigns. "Completed" means
-- accepted by the provider or suppressed, NOT confirmed inbox delivery.
-- Uncertain, claimed, queued and retry jobs always keep the campaign open.
begin;
create or replace function public.harkat_finalize_ready_communications(p_limit integer default 100)
 returns integer language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_count integer;
begin
 if p_limit<1 or p_limit>100 then raise exception 'INVALID_FINALIZATION_LIMIT'; end if;
 with ready as (
  select c.id from public.harkat_communication_campaigns c
  where c.status='queued'
   and exists(select 1 from public.harkat_communication_delivery_jobs j where j.campaign_id=c.id)
   and not exists(
    select 1 from public.harkat_communication_delivery_jobs j
    where j.campaign_id=c.id and j.state not in ('accepted','suppressed')
   )
  order by c.queued_at,c.id
  limit p_limit for update of c skip locked
 )
 update public.harkat_communication_campaigns c
 set status='completed',updated_at=now()
 where c.id in(select id from ready);
 get diagnostics v_count=row_count;
 return v_count;
end;$$;
revoke all on function public.harkat_finalize_ready_communications(integer)
 from public,anon,authenticated;
grant execute on function public.harkat_finalize_ready_communications(integer) to service_role;
comment on function public.harkat_finalize_ready_communications(integer) is
 'Mark fully processed queued campaigns completed. Never equate provider acceptance with inbox delivery.';
commit;
