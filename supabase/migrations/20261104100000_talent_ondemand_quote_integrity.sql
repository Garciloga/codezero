-- Atomic acceptance must match the exact displayed quote, not a mutable row ID alone.
begin;
alter table public.talent_od_quotes add column if not exists quote_hash text;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='talent_od_quote_hash_required') then
  alter table public.talent_od_quotes add constraint talent_od_quote_hash_required
   check(quote_hash is not null and quote_hash ~ '^[0-9a-f]{64}$') not valid;
 end if;
end $$;

create or replace function public.talent_od_accept_quote_secure_v1(
 p_request uuid,p_quote uuid,p_actor uuid,p_expected_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.talent_od_requests;q public.talent_od_quotes;
begin
 select * into r from public.talent_od_requests
  where id=p_request and owner_user_id=p_actor for update;
 if not found or r.status not in ('quoted','accepted','payment_pending') then
  raise exception 'TALENT_OD_NOT_QUOTED';end if;
 select * into q from public.talent_od_quotes
  where id=p_quote and request_id=p_request for update;
 if not found or q.quote_hash is null or q.quote_hash<>p_expected_hash
  or q.state not in ('offered','accepted') then
  raise exception 'TALENT_OD_QUOTE_CHANGED';end if;
 if q.state='accepted' then
  if q.accepted_by is distinct from p_actor then raise exception 'TALENT_OD_CONFLICT';end if;
  return true;
 end if;
 if r.status<>'quoted' then raise exception 'TALENT_OD_STATE_CONFLICT';end if;
 update public.talent_od_quotes set state='accepted',accepted_at=now(),accepted_by=p_actor
  where id=p_quote and state='offered';
 if r.service='headhunting_success' then
  update public.talent_od_requests set status='accepted',accepted_at=now(),
   started_at=null,target_at=null,updated_at=now() where id=p_request;
  insert into public.talent_od_events(request_id,event_type,detail,actor_id)
   values(p_request,'quote_accepted','Cotización con hash verificable aceptada; espera de inicio operativo',p_actor);
 else
  update public.talent_od_requests set status='payment_pending',accepted_at=now(),
   started_at=null,target_at=null,updated_at=now() where id=p_request;
  insert into public.talent_od_events(request_id,event_type,detail,actor_id)
   values(p_request,'payment_pending','Cotización íntegra aceptada; Talent por uso requiere pago verificado',p_actor);
 end if;
 return true;
end $$;
revoke all on function public.talent_od_accept_quote_secure_v1(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.talent_od_accept_quote_secure_v1(uuid,uuid,uuid,text) to service_role;
-- Reject calls with the former insecure signature even from old deployed service code.
revoke execute on function public.talent_od_accept_quote_v1(uuid,uuid,uuid) from service_role;
commit;
