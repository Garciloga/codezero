-- Talent On Demand: never activate paid tooling before verified payment.
begin;
alter table public.talent_od_requests drop constraint talent_od_requests_status_check;
alter table public.talent_od_requests add constraint talent_od_requests_status_check
 check(status in ('submitted','reviewing','quoted','payment_pending','accepted','sourcing','shortlist','interviews','hired','closed','canceled'));
create or replace function public.talent_od_limit_active_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.owner_user_id::text,52));
 if (select count(*) from public.talent_od_requests r
     where r.owner_user_id=new.owner_user_id
       and r.status in ('submitted','reviewing','quoted','payment_pending','accepted','sourcing','shortlist','interviews','hired')) >= 2
 then raise exception 'TALENT_OD_TWO_ACTIVE_LIMIT'; end if;
 return new;
end $$;
create or replace function public.talent_od_accept_quote_v1(p_request uuid,p_quote uuid,p_actor uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare q public.talent_od_quotes; r public.talent_od_requests;
begin
 select * into r from public.talent_od_requests where id=p_request and owner_user_id=p_actor for update;
 if not found or r.status not in ('quoted','accepted','payment_pending') then raise exception 'TALENT_OD_NOT_QUOTED'; end if;
 select * into q from public.talent_od_quotes where id=p_quote and request_id=p_request for update;
 if not found or q.state not in ('offered','accepted') then raise exception 'TALENT_OD_QUOTE_UNAVAILABLE'; end if;
 if q.state='accepted' then return true; end if;
 if r.status <> 'quoted' then raise exception 'TALENT_OD_STATE_CONFLICT'; end if;
 update public.talent_od_quotes set state='accepted',accepted_at=now(),accepted_by=p_actor where id=p_quote;
 if r.service='headhunting_success' then
  update public.talent_od_requests set status='accepted',accepted_at=now(),target_at=now()+(q.delivery_days||' days')::interval,updated_at=now() where id=p_request;
  insert into public.talent_od_events(request_id,event_type,detail,actor_id) values(p_request,'quote_accepted','Orden de búsqueda aceptada; inicia el plazo de entrega acordado',p_actor);
 else
  update public.talent_od_requests set status='payment_pending',accepted_at=now(),target_at=null,updated_at=now() where id=p_request;
  insert into public.talent_od_events(request_id,event_type,detail,actor_id) values(p_request,'payment_pending','Cotización de Talent por uso aceptada; la activación requiere pago verificado',p_actor);
 end if;
 return true;
end $$;
revoke all on function public.talent_od_accept_quote_v1(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.talent_od_accept_quote_v1(uuid,uuid,uuid) to service_role;
commit;