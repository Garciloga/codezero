begin;

create table public.service360_routing_settings (
  organization_id uuid primary key references public.organizations(id),
  enabled boolean not null
);
create table public.service360_routing_agents (
  organization_id uuid not null,
  user_id uuid not null,
  max_active integer not null check (max_active between 1 and 100),
  available_until timestamptz,
  primary key (organization_id,user_id),
  foreign key (organization_id,user_id) references public.service360_staff(organization_id,user_id) on delete cascade
);

alter table public.service360_routing_settings enable row level security;
alter table public.service360_routing_agents enable row level security;
revoke all on public.service360_routing_settings,public.service360_routing_agents
  from public,anon,authenticated,service_role;

create index service360_routing_active_load_idx on public.service360_tickets (organization_id,assigned_to)
  where assigned_to is not null and status in ('open','pending');
create index service360_routing_backlog_idx on public.service360_tickets
  (organization_id,(case priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end),created_at,id)
  where assigned_to is null and status in ('open','pending');
create index service360_routing_recent_assignment_idx on public.service360_audit
  (organization_id,(changes->>'agent_id'),id desc) where entity='service360_routing';

create function codezero_private.service360_routing_lock(p_org uuid)
returns void language sql set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended('service360:routing:' || p_org::text,0))
$$;

create function codezero_private.service360_pick_routing_agent(p_org uuid)
returns uuid language sql volatile set search_path='' as $$
  select r.user_id
  from public.service360_routing_agents r
  join public.service360_staff s using (organization_id,user_id)
  cross join lateral (
    select count(*) as active from public.service360_tickets t
    where (t.organization_id,t.assigned_to)=(r.organization_id,r.user_id)
      and t.status in ('open','pending')
  ) load
  left join lateral (
    select a.id from public.service360_audit a where a.organization_id=r.organization_id
      and a.entity='service360_routing' and a.changes->>'agent_id'=r.user_id::text
    order by a.id desc limit 1
  ) previous on true
  where r.organization_id=p_org and r.available_until>clock_timestamp()
    and s.role in ('supervisor','agent') and codezero_private.org_module_access(p_org,r.user_id,'service_360')
    and load.active<r.max_active
  order by load.active::numeric/r.max_active,previous.id nulls first,r.user_id
  limit 1
$$;

-- Take this lock before the existing interactive quota trigger. A backlog pass
-- holds the same lock and skips tickets being written by another transaction.
create function codezero_private.service360_route_new_ticket()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.assigned_to is not null or new.status not in ('open','pending')
    or (new.external_channel_id is null and not codezero_private.service360_can(new.organization_id,'write')) then return new; end if;
  -- Exclude ineligible organizations before drawing a lock or reading agents.
  if not exists (
    select 1 from public.service360_routing_settings r
    join public.organizations o on o.id=r.organization_id and o.active
    join public.organization_module_entitlements e on e.organization_id=o.id
      and e.entitlement_key='service_360' and e.active and e.valid_until>statement_timestamp()
    where r.organization_id=new.organization_id and r.enabled
      and not exists (select 1 from public.platform_internal_organizations i
        where i.organization_id=o.id and i.internal_key='garciloga_platform')
  ) then return new; end if;
  perform codezero_private.service360_routing_lock(new.organization_id);
  if exists (select 1 from public.service360_routing_settings where organization_id=new.organization_id and enabled) then
    new.assigned_to := codezero_private.service360_pick_routing_agent(new.organization_id);
  end if;
  return new;
end
$$;
create trigger service360_00_route_ticket before insert on public.service360_tickets
  for each row execute function codezero_private.service360_route_new_ticket();

create function codezero_private.service360_audit_routed_ticket()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.service360_audit (organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values (new.organization_id,'service360_routing',new.id::text,new.id,'INSERT',(select auth.uid()),
      jsonb_build_object('agent_id',new.assigned_to,'source','new_ticket'));
  return null;
end
$$;
create trigger service360_audit_routed_ticket after insert on public.service360_tickets
  for each row when (new.assigned_to is not null) execute function codezero_private.service360_audit_routed_ticket();

create function codezero_private.service360_set_routing(p_org uuid,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  perform codezero_private.service360_routing_lock(p_org);
  insert into public.service360_routing_settings (organization_id,enabled) values(p_org,p_enabled)
    on conflict (organization_id) do update set enabled=excluded.enabled
    where service360_routing_settings.enabled is distinct from excluded.enabled;
  if found then
    insert into public.service360_audit (organization_id,entity,entity_id,action,actor_id,changes)
      values (p_org,'service360_routing_settings',p_org::text,'UPDATE',(select auth.uid()),jsonb_build_object('enabled',p_enabled));
  end if;
end
$$;

create function codezero_private.service360_set_routing_agent(p_org uuid,p_agent uuid,p_limit integer,p_hours integer)
returns text language plpgsql security definer set search_path='' as $$
declare
  until_at timestamptz;
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  if p_limit is null or p_limit not between 1 and 100
      or (p_hours is not null and p_hours not in (0,2,4,8)) then return 'invalid'; end if;
  perform codezero_private.service360_routing_lock(p_org);
  if not codezero_private.service360_assignment_target(p_org,p_agent) then return 'invalid'; end if;
  if p_hours>0 then until_at := clock_timestamp()+make_interval(hours=>p_hours); end if;
  insert into public.service360_routing_agents (organization_id,user_id,max_active,available_until)
    values(p_org,p_agent,p_limit,until_at)
    on conflict (organization_id,user_id) do update set max_active=excluded.max_active,
      available_until=case when p_hours is null then service360_routing_agents.available_until else excluded.available_until end
    returning available_until into until_at;
  insert into public.service360_audit (organization_id,entity,entity_id,action,actor_id,changes)
    values (p_org,'service360_routing_agents',p_agent::text,'UPDATE',(select auth.uid()),
      jsonb_build_object('max_active',p_limit,'available_until',until_at));
  return 'saved';
end
$$;

create function codezero_private.service360_routing_snapshot(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  return jsonb_build_object(
    'enabled',coalesce((select enabled from public.service360_routing_settings where organization_id=p_org),false),
    'agents',(select coalesce(jsonb_agg(jsonb_build_object('id',a.user_id,'name',a.display_name,'maxActive',r.max_active,
      'availableUntil',r.available_until,'active',load.active) order by a.display_name,a.user_id),'[]'::jsonb)
    from codezero_private.service360_assignment_options(p_org) a
    left join public.service360_routing_agents r on (r.organization_id,r.user_id)=(p_org,a.user_id)
    cross join lateral (
      select count(*) as active from public.service360_tickets t
      where (t.organization_id,t.assigned_to)=(p_org,a.user_id) and t.status in ('open','pending')
    ) load)
  );
end
$$;

create function codezero_private.service360_route_backlog(p_org uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare
  target uuid;
  agent uuid;
  assigned integer := 0;
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  perform codezero_private.service360_routing_lock(p_org);
  if not exists (select 1 from public.service360_routing_settings where organization_id=p_org and enabled) then return 0; end if;
  for target in (
    select id from public.service360_tickets where organization_id=p_org and assigned_to is null and status in ('open','pending')
    order by case priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end,created_at,id
    limit 25 for update skip locked
  ) loop
    agent := codezero_private.service360_pick_routing_agent(p_org);
    exit when agent is null;
    update public.service360_tickets set assigned_to=agent where organization_id=p_org and id=target;
    if found then
      insert into public.service360_audit (organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
        values (p_org,'service360_routing',target::text,target,'UPDATE',(select auth.uid()),
          jsonb_build_object('agent_id',agent,'source','backlog'));
      assigned := assigned+1;
    end if;
  end loop;
  return assigned;
end
$$;

create function public.service360_set_routing(p_org uuid,p_enabled boolean)
returns void language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_routing($1,$2)
$$;
create function public.service360_set_routing_agent(p_org uuid,p_agent uuid,p_limit integer,p_hours integer)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_routing_agent($1,$2,$3,$4)
$$;
create function public.service360_routing_snapshot(p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select codezero_private.service360_routing_snapshot($1)
$$;
create function public.service360_route_backlog(p_org uuid)
returns integer language sql security invoker set search_path='' as $$
  select codezero_private.service360_route_backlog($1)
$$;

revoke all on function codezero_private.service360_routing_lock(uuid),codezero_private.service360_pick_routing_agent(uuid),
  codezero_private.service360_route_new_ticket(),codezero_private.service360_audit_routed_ticket(),
  public.service360_set_routing(uuid,boolean),codezero_private.service360_set_routing(uuid,boolean),
  public.service360_set_routing_agent(uuid,uuid,integer,integer),codezero_private.service360_set_routing_agent(uuid,uuid,integer,integer),
  public.service360_routing_snapshot(uuid),codezero_private.service360_routing_snapshot(uuid),
  public.service360_route_backlog(uuid),codezero_private.service360_route_backlog(uuid) from public,anon,authenticated,service_role;
grant execute on function public.service360_set_routing(uuid,boolean),codezero_private.service360_set_routing(uuid,boolean),
  public.service360_set_routing_agent(uuid,uuid,integer,integer),codezero_private.service360_set_routing_agent(uuid,uuid,integer,integer),
  public.service360_routing_snapshot(uuid),codezero_private.service360_routing_snapshot(uuid),
  public.service360_route_backlog(uuid),codezero_private.service360_route_backlog(uuid) to authenticated;

commit;
