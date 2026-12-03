begin;

create table public.service360_external_channels (
  organization_id uuid not null references public.organizations(id),
  id uuid not null default gen_random_uuid(),
  brand_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  active boolean not null default true,
  credential_digest text not null check (credential_digest ~ '^[0-9a-f]{64}$'),
  primary key (organization_id, id),
  unique (id),
  unique (credential_digest),
  foreign key (organization_id, brand_id) references public.service360_brands(organization_id, id)
);

alter table public.service360_tickets
  add column external_channel_id uuid,
  add column last_inbound_at timestamptz,
  alter column created_by drop not null,
  add constraint service360_ticket_origin check ((created_by is null) = (external_channel_id is not null)),
  add foreign key (organization_id, external_channel_id) references public.service360_external_channels(organization_id, id);
create index service360_tickets_channel_idx on public.service360_tickets (organization_id, external_channel_id, updated_at desc, id);

create table public.service360_external_threads (
  organization_id uuid not null,
  channel_id uuid not null,
  external_id text not null check (external_id ~ '^[A-Za-z0-9_.:-]{1,128}$'),
  ticket_id uuid not null,
  primary key (organization_id, channel_id, external_id),
  unique (organization_id, channel_id, ticket_id),
  unique (organization_id, channel_id, external_id, ticket_id),
  foreign key (organization_id, channel_id) references public.service360_external_channels(organization_id, id),
  foreign key (organization_id, ticket_id) references public.service360_tickets(organization_id, id)
);

create table public.service360_inbound_messages (
  organization_id uuid not null,
  channel_id uuid not null,
  event_id text not null check (event_id ~ '^[A-Za-z0-9_.:-]{1,128}$'),
  external_thread_id text not null,
  ticket_id uuid not null,
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  received_at timestamptz not null default statement_timestamp(),
  primary key (organization_id, channel_id, event_id),
  foreign key (organization_id, channel_id, external_thread_id, ticket_id)
    references public.service360_external_threads(organization_id, channel_id, external_id, ticket_id)
);
create index service360_inbound_ticket_idx on public.service360_inbound_messages (organization_id, ticket_id, received_at desc, event_id);

alter table public.service360_external_channels enable row level security;
alter table public.service360_external_threads enable row level security;
alter table public.service360_inbound_messages enable row level security;
revoke all on public.service360_external_channels, public.service360_external_threads,
  public.service360_inbound_messages from public, anon, authenticated, service_role;
grant select (organization_id, id, brand_id, name, active) on public.service360_external_channels to authenticated;
grant select (organization_id, ticket_id, event_id, subject, body, received_at) on public.service360_inbound_messages to authenticated;
create policy service360_channel_read on public.service360_external_channels for select to authenticated
  using (codezero_private.service360_can(organization_id, 'read'));
create policy service360_inbound_read on public.service360_inbound_messages for select to authenticated
  using (codezero_private.service360_can(organization_id, 'read'));

-- The public API wrapper uses the session's own uid. Authenticated callers have
-- no table grants that let them write credentials or bypass the configuration check.
create function codezero_private.service360_configure_channel(
  p_org uuid, p_channel uuid, p_brand uuid, p_name text, p_digest text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  affected uuid;
  operation text;
begin
  if not codezero_private.service360_can(p_org, 'configure') then
    raise exception using errcode = '42501', message = 'SERVICE360_CHANNEL_FORBIDDEN';
  end if;
  if p_channel is null then
    insert into public.service360_external_channels (organization_id, brand_id, name, credential_digest)
      values (p_org, p_brand, btrim(p_name), p_digest) returning id into affected;
    operation := 'created';
  elsif p_digest is null then
    update public.service360_external_channels set active = false
      where organization_id = p_org and id = p_channel and active returning id into affected;
    operation := 'revoked';
  else
    update public.service360_external_channels set credential_digest = p_digest, active = true
      where organization_id = p_org and id = p_channel and credential_digest <> p_digest returning id into affected;
    operation := 'rotated';
  end if;
  if affected is not null then
    insert into public.service360_audit (organization_id, entity, entity_id, action, actor_id, changes)
      values (p_org, 'service360_external_channels', affected::text,
        case when p_channel is null then 'INSERT' else 'UPDATE' end,
        (select auth.uid()), jsonb_build_object('operation', operation));
  end if;
  return affected;
end
$$;
revoke all on function codezero_private.service360_configure_channel(uuid,uuid,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_configure_channel(uuid,uuid,uuid,text,text) to authenticated;

create function public.service360_configure_channel(
  p_org uuid, p_channel uuid, p_brand uuid, p_name text, p_digest text
) returns uuid
language sql security invoker set search_path = '' as $$
  select codezero_private.service360_configure_channel(p_org, p_channel, p_brand, p_name, p_digest)
$$;
revoke all on function public.service360_configure_channel(uuid,uuid,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function public.service360_configure_channel(uuid,uuid,uuid,text,text) to authenticated;

-- Resolve and lock an authorized account in the current transaction. This
-- serializes credential changes with ingress and delivery operations.
create function codezero_private.service360_lock_external_channel(p_channel uuid, p_digest text)
returns setof public.service360_external_channels
language sql security invoker set search_path = '' as $$
  select c.* from public.service360_external_channels c
  where c.id = p_channel and c.active and c.credential_digest = p_digest
    and exists (
      select 1 from public.organization_module_entitlements e
        join public.organizations o on o.id = e.organization_id and o.active
        where e.organization_id = c.organization_id and e.entitlement_key = 'service_360'
          and e.active and e.valid_until > statement_timestamp()
          and not exists (
            select 1 from public.platform_internal_organizations i
              where i.organization_id = e.organization_id and i.internal_key = 'garciloga_platform'
          )
    )
  for update of c
$$;
revoke all on function codezero_private.service360_lock_external_channel(uuid,text) from public, anon, authenticated, service_role;

-- Only the service role can call the ingress wrapper. It resolves the tenant,
-- brand and ticket from the authenticated account and never from request fields.
create function codezero_private.service360_receive_external(
  p_channel uuid, p_digest text, p_event text, p_thread text, p_subject text, p_body text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  channel public.service360_external_channels;
  prior public.service360_inbound_messages;
  target uuid;
  window_start timestamptz := date_trunc('minute', statement_timestamp());
  consumed integer;
  was_new boolean;
begin
  select * into channel from codezero_private.service360_lock_external_channel(p_channel, p_digest);
  if not found then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  if p_event is null or p_event !~ '^[A-Za-z0-9_.:-]{1,128}$'
    or p_thread is null or p_thread !~ '^[A-Za-z0-9_.:-]{1,128}$'
    or p_subject is null or char_length(btrim(p_subject)) not between 1 and 200
    or p_body is null or char_length(btrim(p_body)) not between 1 and 8000 then
    return jsonb_build_object('status', 'invalid');
  end if;
  select * into prior from public.service360_inbound_messages m
    where (m.organization_id, m.channel_id, m.event_id) = (channel.organization_id, channel.id, p_event);
  if found then
    if (prior.external_thread_id, prior.subject, prior.body) is distinct from (p_thread, btrim(p_subject), btrim(p_body)) then
      return jsonb_build_object('status', 'conflict');
    end if;
    return jsonb_build_object('status', 'duplicate', 'ticketId', prior.ticket_id);
  end if;

  insert into public.api_rate_limits (bucket_key, bucket_start, request_count)
    values ('service360:ingress:' || channel.id, window_start, 1)
    on conflict (bucket_key, bucket_start) do update set request_count = api_rate_limits.request_count + 1
    where api_rate_limits.request_count < 120 returning request_count into consumed;
  if consumed is null then return jsonb_build_object('status', 'rate_limited'); end if;

  select t.ticket_id into target from public.service360_external_threads t
    where (t.organization_id, t.channel_id, t.external_id) = (channel.organization_id, channel.id, p_thread);
  was_new := not found;
  if was_new then
    insert into public.service360_tickets (organization_id, brand_id, external_channel_id, subject, description, created_by, last_inbound_at)
      values (channel.organization_id, channel.brand_id, channel.id, btrim(p_subject), btrim(p_body), null, clock_timestamp())
      returning id into target;
    insert into public.service360_external_threads (organization_id, channel_id, external_id, ticket_id)
      values (channel.organization_id, channel.id, p_thread, target);
  else
    update public.service360_tickets set last_inbound_at = greatest(last_inbound_at + interval '1 microsecond', clock_timestamp())
      where organization_id = channel.organization_id and id = target;
  end if;

  insert into public.service360_inbound_messages (organization_id, channel_id, event_id, external_thread_id, ticket_id, subject, body)
    values (channel.organization_id, channel.id, p_event, p_thread, target, btrim(p_subject), btrim(p_body));
  insert into public.service360_audit (organization_id, entity, entity_id, ticket_id, action, changes)
    values (channel.organization_id, 'service360_inbound_messages', p_event, target, 'INSERT',
      jsonb_build_object('channel_id', channel.id));
  return jsonb_build_object('status', 'accepted', 'ticketId', target);
end
$$;
revoke all on function codezero_private.service360_receive_external(uuid,text,text,text,text,text) from public, anon, authenticated, service_role;
grant usage on schema codezero_private to service_role;
grant execute on function codezero_private.service360_receive_external(uuid,text,text,text,text,text) to service_role;

create function public.service360_receive_external(
  p_channel uuid, p_digest text, p_event text, p_thread text, p_subject text, p_body text
) returns jsonb
language sql security invoker set search_path = '' as $$
  select codezero_private.service360_receive_external(p_channel, p_digest, p_event, p_thread, p_subject, p_body)
$$;
revoke all on function public.service360_receive_external(uuid,text,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.service360_receive_external(uuid,text,text,text,text,text) to service_role;

-- The ingress procedure alone can set these columns. Existing column grants
-- continue to protect the application and direct authenticated Data API writes.
create or replace function codezero_private.service360_limit_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  bucket text;
  window_start timestamptz := date_trunc('minute', statement_timestamp());
  consumed integer;
begin
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 then return new; end if;
  if tg_table_name = 'service360_tickets' then
    if new.external_channel_id is not null then
      if tg_op = 'INSERT' then return new; end if;
      if new.last_inbound_at is distinct from old.last_inbound_at then return new; end if;
    end if;
  end if;
  if actor is null or not codezero_private.service360_can(new.organization_id, 'write') then
    raise exception using errcode = '42501', message = 'SERVICE360_WRITE_FORBIDDEN';
  end if;
  bucket := 'service360:write:' || encode(sha256(convert_to(new.organization_id::text || ':' || actor::text, 'UTF8')), 'hex');
  insert into public.api_rate_limits (bucket_key, bucket_start, request_count) values (bucket, window_start, 1)
    on conflict (bucket_key, bucket_start) do update
    set request_count = api_rate_limits.request_count + 1
    where api_rate_limits.request_count < 60
    returning request_count into consumed;
  if consumed is null then
    raise exception using errcode = 'P0001', message = 'SERVICE360_RATE_LIMIT';
  end if;
  return new;
end
$$;

create or replace function codezero_private.service360_ticket_revision()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.assigned_to is distinct from old.assigned_to and not (new.assigned_to is null and pg_trigger_depth() > 1) then
    if not codezero_private.service360_can(new.organization_id, 'supervise')
      or (new.assigned_to is not null and not codezero_private.service360_assignment_target(new.organization_id, new.assigned_to))
    then
      raise exception using errcode = '42501', message = 'SERVICE360_ASSIGNMENT_FORBIDDEN';
    end if;
  end if;
  if (new.status, new.priority, new.assigned_to, new.last_inbound_at)
    is not distinct from (old.status, old.priority, old.assigned_to, old.last_inbound_at) then
    return null;
  end if;
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  if new.status in ('open','pending') then
    new.resolved_at := null;
  elsif old.resolved_at is null then
    new.resolved_at := new.updated_at;
  end if;
  return new;
end
$$;

commit;
