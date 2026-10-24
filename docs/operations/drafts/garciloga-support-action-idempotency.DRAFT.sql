-- DRAFT ONLY. Apply in a disposable PostgreSQL AFTER the support evidence and
-- advanced operator SQL. Never execute directly against shared QA or production.
-- A single receipt reserves an action key and the underlying mutation commits
-- in the SAME transaction. A failed mutation rolls back the receipt.
begin;
create table if not exists public.support_action_receipts (
  actor_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  ticket_id bigint not null references public.support_tickets(id) on delete cascade,
  action text not null check (action in ('customer_reply','operator_reply','operator_note')),
  payload_fingerprint text not null check (length(payload_fingerprint)=64),
  created_at timestamptz not null default now(),
  primary key(actor_id,request_id)
);
alter table public.support_action_receipts enable row level security;
revoke all on public.support_action_receipts from public,anon,authenticated;
grant select,insert on public.support_action_receipts to service_role;

create or replace function public.submit_support_action_once(
  p_actor uuid, p_ticket bigint, p_action text, p_request_id uuid,
  p_payload jsonb default '{}'::jsonb
) returns bigint language plpgsql security invoker set search_path = '' as $$
declare
  v_ticket_owner uuid;
  v_body text;
  v_status text;
  v_fingerprint text;
  v_existing public.support_action_receipts%rowtype;
  v_inserted uuid;
  v_result bigint;
begin
  if p_actor is null or p_ticket is null or p_ticket <= 0 or p_request_id is null
     or p_action is null or p_action not in ('customer_reply','operator_reply','operator_note')
     or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'INVALID_ACTION_REQUEST';
  end if;
  v_body := btrim(coalesce(p_payload->>'body',''));
  if jsonb_typeof(p_payload->'body') is distinct from 'string'
     or length(v_body) not between 1 and 8000 then
    raise exception 'INVALID_BODY';
  end if;
  if p_action='operator_reply' then
    if jsonb_typeof(p_payload->'status') is distinct from 'string' then raise exception 'INVALID_STATUS'; end if;
    v_status := p_payload->>'status';
    if v_status is null or v_status not in ('waiting_user','in_progress') then raise exception 'INVALID_STATUS'; end if;
  elsif p_payload ? 'status' then
    raise exception 'INVALID_ACTION_REQUEST';
  end if;
  if exists (select 1 from jsonb_object_keys(p_payload) as k(key)
             where k.key not in ('body','status')) then
    raise exception 'INVALID_ACTION_REQUEST';
  end if;
  if not exists (select 1 from public.profiles
                 where id=p_actor and status='active' and deleted_at is null) then
    raise exception 'FORBIDDEN';
  end if;
  select user_id into v_ticket_owner from public.support_tickets where id=p_ticket;
  if v_ticket_owner is null then raise exception 'TICKET_NOT_FOUND'; end if;
  if p_action='customer_reply' then
    if v_ticket_owner <> p_actor then raise exception 'TICKET_NOT_FOUND'; end if;
  elsif not exists (select 1 from public.profiles
                    where id=p_actor and status='active' and deleted_at is null and role in ('owner','admin')) then
    raise exception 'FORBIDDEN';
  end if;

  -- SHA-256 fingerprint contains no plaintext customer message.
  -- This checks replay equivalence; it is NOT a client authentication token.
  v_fingerprint := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
    pg_catalog.jsonb_build_object('ticket',p_ticket,'action',p_action,
      'body',v_body,'status',v_status)::text,'UTF8'
  )),'hex');
  insert into public.support_action_receipts(actor_id,request_id,ticket_id,action,payload_fingerprint)
    values(p_actor,p_request_id,p_ticket,p_action,v_fingerprint)
    on conflict (actor_id,request_id) do nothing
    returning request_id into v_inserted;

  if v_inserted is null then
    select * into v_existing from public.support_action_receipts
      where actor_id=p_actor and request_id=p_request_id;
    if v_existing.request_id is null
       or v_existing.ticket_id <> p_ticket or v_existing.action <> p_action
       or v_existing.payload_fingerprint <> v_fingerprint then
      raise exception 'REQUEST_CONFLICT';
    end if;
    return v_existing.ticket_id;
  end if;

  if p_action='customer_reply' then
    select public.mutate_support_ticket(p_actor,'reply',p_ticket,
      pg_catalog.jsonb_build_object('body',v_body)) into v_result;
  else
    select public.support_operator_action(p_actor,p_ticket,
      case when p_action='operator_note' then 'note' else 'reply' end,
      case when p_action='operator_reply' then
        pg_catalog.jsonb_build_object('body',v_body,'status',v_status)
      else pg_catalog.jsonb_build_object('body',v_body) end) into v_result;
  end if;
  if v_result is null or v_result <> p_ticket then raise exception 'INVALID_MUTATION_RESULT'; end if;
  return v_result;
end;
$$;
revoke all on function public.submit_support_action_once(uuid,bigint,text,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.submit_support_action_once(uuid,bigint,text,uuid,jsonb)
  to service_role;
commit;
