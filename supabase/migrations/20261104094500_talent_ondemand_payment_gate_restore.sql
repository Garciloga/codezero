-- Restores Talent pay-per-use payment gating while keeping HeadHunting's clock at actual sourcing start.
begin;
create or replace function public.talent_od_accept_quote_v1(p_request uuid,p_quote uuid,p_actor uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare q public.talent_od_quotes; r public.talent_od_requests;
begin
 select * into r from public.talent_od_requests where id=p_request and owner_user_id=p_actor for update;
 if not found or r.status not in ('quoted','accepted','payment_pending') then raise exception 'TALENT_OD_NOT_QUOTED'; end if;
 select * into q from public.talent_od_quotes where id=p_quote and request_id=p_request for update;
 if not found or q.state not in ('offered','accepted') then raise exception 'TALENT_OD_QUOTE_UNAVAILABLE'; end if;
 if q.state='accepted' then return true; end if;
 if r.status<>'quoted' then raise exception 'TALENT_OD_STATE_CONFLICT'; end if;
 update public.talent_od_quotes set state='accepted',accepted_at=now(),accepted_by=p_actor where id=p_quote;
 if r.service='headhunting_success' then
  update public.talent_od_requests set status='accepted',accepted_at=now(),started_at=null,
   target_at=null,updated_at=now() where id=p_request;
  insert into public.talent_od_events(request_id,event_type,detail,actor_id)
   values(p_request,'quote_accepted','Servicio de búsqueda aceptado; pendiente de inicio operativo',p_actor);
 else
  update public.talent_od_requests set status='payment_pending',accepted_at=now(),started_at=null,
   target_at=null,updated_at=now() where id=p_request;
  insert into public.talent_od_events(request_id,event_type,detail,actor_id)
   values(p_request,'payment_pending','Talent por uso requiere pago verificado antes de habilitar evaluaciones',p_actor);
 end if;
 return true;
end $$;
revoke all on function public.talent_od_accept_quote_v1(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.talent_od_accept_quote_v1(uuid,uuid,uuid) to service_role;
commit;
