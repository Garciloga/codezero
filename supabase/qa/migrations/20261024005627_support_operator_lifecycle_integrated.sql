-- Reviewed QA migration candidate. Target: garciloga-qa only. Not auto-applied to production.
-- RPC permissions remain backend-only; all user actions revalidate the actor.
-- Reconciled source: garciloga-support-customer-state.DRAFT.sql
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


-- Reconciled source: garciloga-support-operator-lifecycle.DRAFT.sql
-- Applies after 040_add_support_system_s1.sql, 026_add_admin_audit_log.sql
-- and the published support atomic workflow migrations.


alter table public.support_tickets
  add column if not exists first_response_at timestamptz,
  add column if not exists last_customer_reply_at timestamptz,
  add column if not exists first_response_due_at timestamptz,
  add column if not exists resolution_due_at timestamptz,
  add column if not exists resolution_summary text,
  add column if not exists reopened_count integer not null default 0;
do $constraints$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.support_tickets'::regclass and conname='support_reopened_count_nonnegative') then
  alter table public.support_tickets add constraint support_reopened_count_nonnegative check (reopened_count >= 0);
 end if;
 if not exists(select 1 from pg_constraint where conrelid='public.support_tickets'::regclass and conname='support_resolution_summary_length') then
  alter table public.support_tickets add constraint support_resolution_summary_length check (resolution_summary is null or length(resolution_summary) between 8 and 2000);
 end if;
end $constraints$;

create table if not exists public.support_ticket_events (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.support_tickets(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in
    ('created','status_changed','priority_changed','assigned','unassigned','customer_replied','agent_replied')),
  previous_value text,
  new_value text,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_events_ticket_idx
  on public.support_ticket_events(ticket_id,created_at,id);

create table if not exists public.support_ticket_internal_notes (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.support_tickets(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  body text not null check (length(body) between 1 and 8000),
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_notes_ticket_idx
  on public.support_ticket_internal_notes(ticket_id,created_at,id);
create index if not exists support_ticket_sla_queue_idx
  on public.support_tickets(status,first_response_due_at,resolution_due_at)
  where status not in ('closed','resolved');

alter table public.support_ticket_events enable row level security;
alter table public.support_ticket_internal_notes enable row level security;
drop policy if exists "Ticket owner may read public history" on public.support_ticket_events;
create policy "Ticket owner may read public history"
  on public.support_ticket_events for select to authenticated
  using (is_public and exists (
    select 1 from public.support_tickets t
    where t.id=ticket_id and t.user_id=(select auth.uid())
  ));
revoke all on public.support_ticket_events, public.support_ticket_internal_notes from public,anon,authenticated;
-- Public clients cannot select actor IDs, internal flags or private notes.
grant select(id,ticket_id,event_type,previous_value,new_value,created_at)
  on public.support_ticket_events to authenticated;
grant all on public.support_ticket_events, public.support_ticket_internal_notes to service_role;
grant usage,select on sequence public.support_ticket_events_id_seq, public.support_ticket_internal_notes_id_seq to service_role;

-- Calendar-hour targets are INTERNAL operational targets, not promised SLAs.
create or replace function public.support_sla_hours(p_priority text)
returns table(response_hours integer,resolution_hours integer)
language sql immutable set search_path = '' as $$
  select case p_priority when 'urgent' then 2 when 'high' then 8
                         when 'normal' then 24 else 48 end,
         case p_priority when 'urgent' then 24 when 'high' then 72
                         when 'normal' then 120 else 240 end
$$;
revoke all on function public.support_sla_hours(text) from public,anon,authenticated;
grant execute on function public.support_sla_hours(text) to service_role;

create or replace function public.support_ticket_lifecycle_before()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare rh integer; sh integer;
begin
  select response_hours,resolution_hours into rh,sh from public.support_sla_hours(new.priority);
  if tg_op='INSERT' then
    new.first_response_due_at:=coalesce(new.first_response_due_at,now()+make_interval(hours=>rh));
    new.resolution_due_at:=coalesce(new.resolution_due_at,now()+make_interval(hours=>sh));
  else
    if new.priority is distinct from old.priority then
      if new.first_response_at is null then
        new.first_response_due_at:=now()+make_interval(hours=>rh);
      end if;
      if new.status not in ('resolved','closed') then
        new.resolution_due_at:=now()+make_interval(hours=>sh);
      end if;
    end if;
    if old.status in ('resolved','closed') and new.status='open' then
      new.resolution_summary:=null;
      new.reopened_count:=old.reopened_count+1;
      new.resolution_due_at:=now()+make_interval(hours=>sh);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists support_ticket_lifecycle_before_trigger on public.support_tickets;
create trigger support_ticket_lifecycle_before_trigger
  before insert or update on public.support_tickets
  for each row execute function public.support_ticket_lifecycle_before();

create or replace function public.support_ticket_events_trigger()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare actor uuid;
begin
  actor:=nullif(current_setting('app.support_actor',true),'')::uuid;
  if tg_op='INSERT' then
    insert into public.support_ticket_events(ticket_id,actor_user_id,event_type,new_value)
    values(new.id,coalesce(actor,new.user_id),'created',new.status);
  else
    if old.status is distinct from new.status then
      insert into public.support_ticket_events(ticket_id,actor_user_id,event_type,previous_value,new_value)
      values(new.id,actor,'status_changed',old.status,new.status);
    end if;
    if old.priority is distinct from new.priority then
      insert into public.support_ticket_events(ticket_id,actor_user_id,event_type,previous_value,new_value)
      values(new.id,actor,'priority_changed',old.priority,new.priority);
    end if;
    if old.assigned_to is distinct from new.assigned_to then
      insert into public.support_ticket_events(ticket_id,actor_user_id,event_type,previous_value,new_value)
      values(new.id,actor,case when new.assigned_to is null then 'unassigned' else 'assigned' end,
             null,null); -- Staff identities are intentionally not published to learners.
    end if;
  end if;
  return null;
end;
$$;
drop trigger if exists support_ticket_events_trigger on public.support_tickets;
create trigger support_ticket_events_trigger
  after insert or update on public.support_tickets
  for each row execute function public.support_ticket_events_trigger();

create or replace function public.support_ticket_message_after()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.sender_role='admin' then
    update public.support_tickets
      set first_response_at=coalesce(first_response_at,new.created_at),
          updated_at=new.created_at
      where id=new.ticket_id;
  elsif new.sender_role='user' then
    update public.support_tickets
      set last_customer_reply_at=new.created_at,updated_at=new.created_at
      where id=new.ticket_id;
  end if;
  if new.sender_role in ('admin','user') then
    insert into public.support_ticket_events(ticket_id,actor_user_id,event_type)
    values(new.ticket_id,new.sender_user_id,
      case when new.sender_role='admin' then 'agent_replied' else 'customer_replied' end);
  end if;
  return null;
end;
$$;
drop trigger if exists support_ticket_message_after_trigger on public.support_ticket_messages;
create trigger support_ticket_message_after_trigger
  after insert on public.support_ticket_messages
  for each row execute function public.support_ticket_message_after();

-- Backfill metrics without fabricating timestamps for historic tickets.
update public.support_tickets t
set first_response_at=(select min(m.created_at) from public.support_ticket_messages m
                       where m.ticket_id=t.id and m.sender_role='admin'),
    last_customer_reply_at=(select max(m.created_at) from public.support_ticket_messages m
                            where m.ticket_id=t.id and m.sender_role='user'),
    first_response_due_at=t.created_at+make_interval(hours=>case t.priority when 'urgent' then 2 when 'high' then 8 when 'normal' then 24 else 48 end),
    resolution_due_at=t.created_at+make_interval(hours=>case t.priority when 'urgent' then 24 when 'high' then 72 when 'normal' then 120 else 240 end)
where t.first_response_due_at is null and t.resolution_due_at is null;

-- Atomic operator actions: actor is the authenticated server session, NEVER a form field.
create or replace function public.support_operator_action(
  p_actor uuid,p_ticket bigint,p_action text,p_payload jsonb default '{}'::jsonb
) returns bigint language plpgsql security invoker set search_path = '' as $$
declare t public.support_tickets%rowtype;
        v text; body text; new_assignee uuid;
begin
  if not exists(select 1 from public.profiles
                where id=p_actor and status='active' and deleted_at is null and role in ('owner','admin')) then
    raise exception 'FORBIDDEN';
  end if;
  select * into t from public.support_tickets where id=p_ticket for update;
  if t.id is null then raise exception 'TICKET_NOT_FOUND'; end if;
  perform set_config('app.support_actor',p_actor::text,true);
  body:=trim(coalesce(p_payload->>'body',''));
  if p_action='assign' then
    if t.status='closed' then raise exception 'TICKET_CLOSED'; end if;
    v:=nullif(p_payload->>'assignee_id','');
    new_assignee:=v::uuid;
    if new_assignee is not null and not exists(
      select 1 from public.profiles where id=new_assignee and status='active' and deleted_at is null
      and role in ('owner','admin')
    ) then raise exception 'INVALID_ASSIGNEE'; end if;
    update public.support_tickets set assigned_to=new_assignee,updated_at=now() where id=t.id;
  elsif p_action='priority' then
    if t.status='closed' then raise exception 'TICKET_CLOSED'; end if;
    v:=p_payload->>'priority';
    if v is null or v not in ('low','normal','high','urgent') then raise exception 'INVALID_PRIORITY'; end if;
    update public.support_tickets set priority=v,updated_at=now() where id=t.id;
  elsif p_action='transition' then
    v:=p_payload->>'status';
    if t.status in ('closed','resolved') then raise exception 'TICKET_INVALID_TRANSITION'; end if;
    if v is null or v not in ('open','in_progress','waiting_user') then raise exception 'INVALID_STATUS'; end if;
    if v='waiting_user' and t.first_response_at is null then raise exception 'REPLY_REQUIRED'; end if;
    update public.support_tickets set status=v,updated_at=now() where id=t.id;
  elsif p_action='reply' then
    if t.status in ('closed','resolved') then raise exception 'TICKET_INVALID_TRANSITION'; end if;
    if length(body) not between 1 and 8000 then raise exception 'INVALID_REPLY'; end if;
    v:=coalesce(p_payload->>'status','waiting_user');
    if v not in ('waiting_user','in_progress') then raise exception 'INVALID_STATUS'; end if;
    insert into public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body)
    values(t.id,p_actor,'admin',body);
    update public.support_tickets set status=v,assigned_to=coalesce(t.assigned_to,p_actor),
      updated_at=now() where id=t.id;
  elsif p_action='note' then
    if length(body) not between 1 and 8000 then raise exception 'INVALID_NOTE'; end if;
    insert into public.support_ticket_internal_notes(ticket_id,author_id,body)
    values(t.id,p_actor,body);
  elsif p_action='resolve' then
    if t.status in ('closed','resolved') then raise exception 'TICKET_INVALID_TRANSITION'; end if;
    if length(body) not between 8 and 2000 then raise exception 'INVALID_RESOLUTION'; end if;
    insert into public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body)
    values(t.id,p_actor,'admin',body);
    update public.support_tickets set status='resolved',resolved_at=now(),closed_at=null,
      resolution_summary=body,assigned_to=coalesce(t.assigned_to,p_actor),updated_at=now()
      where id=t.id;
  elsif p_action='close' then
    if t.status='closed' then return t.id; end if;
    if t.status<>'resolved' then raise exception 'RESOLUTION_REQUIRED'; end if;
    update public.support_tickets set status='closed',closed_at=now(),updated_at=now()
    where id=t.id;
  elsif p_action='reopen' then
    if t.status not in ('resolved','closed') then raise exception 'TICKET_INVALID_TRANSITION'; end if;
    update public.support_tickets set status='open',closed_at=null,resolved_at=null,
      resolution_summary=null,updated_at=now() where id=t.id;
  else raise exception 'INVALID_ACTION';
  end if;
  insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor,'support_operator_'||p_action,'support_ticket',t.id::text,
      jsonb_build_object('previous_status',t.status,'previous_priority',t.priority,
                         'has_message',body<>''));
  return t.id;
end;
$$;
revoke all on function public.support_operator_action(uuid,bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.support_operator_action(uuid,bigint,text,jsonb) to service_role;



-- Reconciled source: garciloga-support-action-idempotency.DRAFT.sql
-- A single receipt reserves an action key and the underlying mutation commits
-- in the SAME transaction. A failed mutation rolls back the receipt.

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

