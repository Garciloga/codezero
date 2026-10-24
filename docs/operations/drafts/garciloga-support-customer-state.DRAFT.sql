-- DRAFT ONLY. Not a migration. Review and test in disposable PostgreSQL
-- before converting with Supabase CLI. NEVER apply directly to production.
-- Called only by authenticated backend with actor from auth.getUser().
create or replace function public.set_support_ticket_customer_state(
  p_actor uuid, p_ticket bigint, p_action text
)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare
  t public.support_tickets%rowtype;
  next_status text;
begin
  if p_action is null or p_action not in ('close','reopen') then raise exception 'INVALID_ACTION'; end if;
  if not exists (select 1 from public.profiles where id=p_actor and status='active' and deleted_at is null) then
    raise exception 'FORBIDDEN';
  end if;
  select * into t from public.support_tickets
  where id=p_ticket and user_id=p_actor for update;
  if t.id is null then raise exception 'TICKET_NOT_FOUND'; end if;
  perform set_config('app.support_actor',p_actor::text,true);
  if p_action='close' then
    if t.status='closed' then return t.id; end if;
    next_status:='closed';
    update public.support_tickets set status='closed',
      closed_at=now(),resolved_at=coalesce(t.resolved_at,now()),
      updated_at=now() where id=t.id;
  else
    if t.status not in ('closed','resolved') then raise exception 'TICKET_INVALID_TRANSITION'; end if;
    next_status:='open';
    update public.support_tickets set status='open',
      closed_at=null,resolved_at=null,updated_at=now() where id=t.id;
  end if;
  insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
  values(p_actor,'support_ticket_customer_state','support_ticket',t.id::text,
    jsonb_build_object('from',t.status,'to',next_status));
  return t.id;
end;
$$;
revoke all on function public.set_support_ticket_customer_state(uuid,bigint,text)
  from public,anon,authenticated;
grant execute on function public.set_support_ticket_customer_state(uuid,bigint,text)
  to service_role;

