-- Draft until source PR passes CI, storage and RLS negative tests.
-- Private screenshots are served only by the ticket-owned server endpoint, never a public bucket.
begin;
alter table public.support_tickets
  add column if not exists affected_module text not null default 'other',
  add column if not exists evidence_path text,
  add column if not exists client_request_id uuid,
  add column if not exists request_fingerprint text;
create unique index if not exists support_tickets_client_request_idx
  on public.support_tickets(user_id,client_request_id) where client_request_id is not null;
-- PostgreSQL ADD CONSTRAINT has no IF NOT EXISTS; reapply must not fail
-- after an interrupted deployment or an already-applied QA migration.
do $zona76_constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.support_tickets'::regclass
      and conname = 'support_tickets_affected_module_size'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_affected_module_size
      check (char_length(affected_module) between 1 and 80);
  end if;
end
$zona76_constraint$;
create index if not exists support_tickets_module_idx on public.support_tickets(affected_module,created_at desc);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('support-ticket-evidence','support-ticket-evidence',false,2097152,array['image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
-- No authenticated/anon storage.objects policies: only privileged server-side operations.
-- Called only by authenticated backend routes using service_role.
-- Ticket, conversation, state and audit changes commit together.
create or replace function public.mutate_support_ticket(p_actor uuid, p_action text, p_ticket bigint default null, p_payload jsonb default '{}'::jsonb)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare t public.support_tickets%rowtype; actor_role text; body text; new_status text; new_priority text; result bigint; existing_request public.support_tickets%rowtype;
begin
  select role into actor_role from public.profiles where id=p_actor and status='active';
  if actor_role is null then raise exception 'FORBIDDEN'; end if;
  perform set_config('app.support_actor',p_actor::text,true);
  if p_action='create' then
    if length(trim(p_payload->>'subject')) not between 3 and 180 or length(trim(p_payload->>'description')) not between 10 and 8000
       or p_payload->>'subject' is null or p_payload->>'description' is null then raise exception 'INVALID_TICKET'; end if;
    if p_payload ? 'affected_module' and
       (jsonb_typeof(p_payload->'affected_module') <> 'string'
        or length(trim(p_payload->>'affected_module')) not between 1 and 80)
       then raise exception 'INVALID_MODULE'; end if;
    if p_payload ? 'evidence_id' and
       (jsonb_typeof(p_payload->'evidence_id') <> 'string'
        or (p_payload->>'evidence_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
       then raise exception 'INVALID_IMAGE_ID'; end if;
    if p_payload ? 'request_id' then
      if jsonb_typeof(p_payload->'request_id') <> 'string'
         or (p_payload->>'request_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         or jsonb_typeof(p_payload->'request_fingerprint') is distinct from 'string'
         or (p_payload->>'request_fingerprint') !~ '^[0-9a-f]{64}$'
         then raise exception 'INVALID_REQUEST_ID'; end if;
      -- Serialize identical request keys within the existing transaction, scoped to owner.
      perform pg_advisory_xact_lock(hashtextextended(p_actor::text || ':' || (p_payload->>'request_id')::uuid::text,0));
      select * into existing_request from public.support_tickets
        where user_id=p_actor and client_request_id=(p_payload->>'request_id')::uuid;
      if existing_request.id is not null then
        if existing_request.request_fingerprint is distinct from p_payload->>'request_fingerprint'
          then raise exception 'REQUEST_CONFLICT'; end if;
        return existing_request.id;
      end if;
    end if;
    insert into public.support_tickets(user_id,subject,description,category,original_query,affected_module,evidence_path,client_request_id,request_fingerprint)
    values(p_actor,trim(p_payload->>'subject'),trim(p_payload->>'description'),coalesce(p_payload->>'category','otro'),
      nullif(left(p_payload->>'original_query',500),''),
      coalesce(nullif(trim(p_payload->>'affected_module'),''),'other'),
      case when p_payload ? 'evidence_id'
        then p_actor::text || '/' || (p_payload->>'evidence_id') || '.webp'
        else null end,
      (p_payload->>'request_id')::uuid,
      case when p_payload ? 'request_id' then p_payload->>'request_fingerprint' else null end
    ) returning id into result;
    insert into public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body)
    values(result,p_actor,'user',trim(p_payload->>'description'));
    return result;
  end if;
  select * into t from public.support_tickets where id=p_ticket for update;
  if t.id is null then raise exception 'TICKET_NOT_FOUND'; end if;
  body:=trim(coalesce(p_payload->>'body',''));
  if p_action='reply' then
    if t.user_id<>p_actor then raise exception 'TICKET_NOT_FOUND'; end if;
    if t.status='closed' then raise exception 'TICKET_CLOSED'; end if;
    if length(body) not between 1 and 8000 then raise exception 'INVALID_REPLY'; end if;
    insert into public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body) values(t.id,p_actor,'user',body);
    update public.support_tickets set status=case when status in ('waiting_user','resolved') then 'open' else status end,
      resolved_at=case when status in ('waiting_user','resolved') then null else resolved_at end,updated_at=now() where id=t.id;
  elsif p_action='update' then
    -- Once the advanced lifecycle exists, legacy writes must not bypass its transitions.
    if to_regprocedure('public.support_operator_action(uuid,bigint,text,jsonb)') is not null then
      raise exception 'SUPPORT_OPERATOR_REQUIRED';
    end if;
    if actor_role not in ('owner','admin') then raise exception 'FORBIDDEN'; end if;
    new_status:=p_payload->>'status';new_priority:=p_payload->>'priority';
    if new_status is null or new_status not in ('open','in_progress','waiting_user','resolved','closed')
       or new_priority is null or new_priority not in ('low','normal','high','urgent') or length(body)>8000 then raise exception 'INVALID_UPDATE'; end if;
    update public.support_tickets set status=new_status,priority=new_priority,assigned_to=p_actor,updated_at=now(),
      resolved_at=case when new_status='resolved' then coalesce(t.resolved_at,now()) when new_status='closed' then t.resolved_at else null end,
      closed_at=case when new_status='closed' then coalesce(t.closed_at,now()) else null end where id=t.id;
    if body<>'' then insert into public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body) values(t.id,p_actor,'admin',body); end if;
    insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata)
    values(p_actor,'support_ticket_updated','support_ticket',t.id::text,jsonb_build_object('before',jsonb_build_object('status',t.status,'priority',t.priority),'after',jsonb_build_object('status',new_status,'priority',new_priority,'replied',body<>'')));
  else raise exception 'INVALID_ACTION'; end if;
  return t.id;
end;
$$;
revoke all on function public.mutate_support_ticket(uuid,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.mutate_support_ticket(uuid,text,bigint,jsonb) to service_role;

commit;
