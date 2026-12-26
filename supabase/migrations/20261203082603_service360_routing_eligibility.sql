begin;

alter table public.service360_tickets add column routing_language text
  check (routing_language in ('es','en','pt','fr'));
grant insert (routing_language) on public.service360_tickets to authenticated;

alter table public.service360_external_channels add column routing_department_id uuid,
  add foreign key (organization_id,routing_department_id)
    references public.service360_departments(organization_id,id) on delete set null (routing_department_id);

create table public.service360_routing_qualifications (
  organization_id uuid not null,
  user_id uuid not null,
  languages text[] not null default array[]::text[],
  skills text[] not null default array[]::text[],
  primary key (organization_id,user_id),
  foreign key (organization_id,user_id) references public.service360_staff(organization_id,user_id) on delete cascade
);
create table public.service360_routing_agent_departments (
  organization_id uuid not null,
  user_id uuid not null,
  department_id uuid not null,
  primary key (organization_id,user_id,department_id),
  foreign key (organization_id,user_id) references public.service360_routing_qualifications(organization_id,user_id) on delete cascade,
  foreign key (organization_id,department_id) references public.service360_departments(organization_id,id) on delete cascade
);
create index service360_route_department_agents_idx
  on public.service360_routing_agent_departments(organization_id,department_id,user_id);
create table public.service360_routing_department_rules (
  organization_id uuid not null,
  department_id uuid not null,
  enabled boolean not null,
  language text check (language in ('es','en','pt','fr')),
  skills text[] not null default array[]::text[],
  primary key (organization_id,department_id),
  foreign key (organization_id,department_id) references public.service360_departments(organization_id,id) on delete cascade
);

alter table public.service360_routing_qualifications enable row level security;
alter table public.service360_routing_agent_departments enable row level security;
alter table public.service360_routing_department_rules enable row level security;
revoke all on public.service360_routing_qualifications,public.service360_routing_agent_departments,
  public.service360_routing_department_rules from public,anon,authenticated,service_role;

create function codezero_private.service360_valid_skill_codes(p_skills text[])
returns boolean language sql immutable set search_path='' as $$
  select coalesce(cardinality(p_skills)<=12 and not exists(
    select 1 from unnest(p_skills) as s(code)
    where code is null or code !~ '^[a-z0-9][a-z0-9_-]{0,31}$'
  ),false)
$$;

alter table public.service360_routing_qualifications
  add check (languages <@ array['es','en','pt','fr']::text[]),
  add check (codezero_private.service360_valid_skill_codes(skills));
alter table public.service360_routing_department_rules
  add check (codezero_private.service360_valid_skill_codes(skills));

create function codezero_private.service360_set_agent_eligibility(
  p_org uuid,p_agent uuid,p_departments uuid[],p_languages text[],p_skills text[]
) returns text language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  if p_departments is null or cardinality(p_departments)>100
    or p_languages is null or cardinality(p_languages)>4 or not (p_languages <@ array['es','en','pt','fr']::text[])
    or not codezero_private.service360_valid_skill_codes(p_skills)
    or exists(select 1 from unnest(p_departments) d(id) where not exists(
      select 1 from public.service360_departments where organization_id=p_org and id=d.id
    )) then return 'invalid'; end if;
  perform codezero_private.service360_routing_lock(p_org);
  if not codezero_private.service360_assignment_target(p_org,p_agent) then return 'invalid'; end if;
  insert into public.service360_routing_qualifications (organization_id,user_id,languages,skills)
    values (p_org,p_agent,array(select distinct x from unnest(p_languages) x order by x),
      array(select distinct x from unnest(p_skills) x order by x))
    on conflict (organization_id,user_id) do update set languages=excluded.languages,skills=excluded.skills;
  delete from public.service360_routing_agent_departments
    where organization_id=p_org and user_id=p_agent and department_id <> all(p_departments);
  insert into public.service360_routing_agent_departments (organization_id,user_id,department_id)
    select p_org,p_agent,d.id from unnest(p_departments) d(id) on conflict do nothing;
  insert into public.service360_audit (organization_id,entity,entity_id,action,actor_id,changes)
    values (p_org,'service360_routing_qualifications',p_agent::text,'UPDATE',(select auth.uid()),
      jsonb_build_object('departments',p_departments,'languages',p_languages,'skills',p_skills));
  return 'saved';
end
$$;

create function codezero_private.service360_set_department_rule(
  p_org uuid,p_department uuid,p_enabled boolean,p_language text,p_skills text[]
) returns text language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  if p_enabled is null or (p_language is not null and p_language not in ('es','en','pt','fr'))
    or not codezero_private.service360_valid_skill_codes(p_skills)
    or not exists (select 1 from public.service360_departments where (organization_id,id)=(p_org,p_department))
    then return 'invalid'; end if;
  perform codezero_private.service360_routing_lock(p_org);
  insert into public.service360_routing_department_rules (organization_id,department_id,enabled,language,skills)
    values(p_org,p_department,p_enabled,p_language,array(select distinct x from unnest(p_skills) x order by x))
    on conflict (organization_id,department_id) do update set enabled=excluded.enabled,language=excluded.language,skills=excluded.skills;
  insert into public.service360_audit (organization_id,entity,entity_id,action,actor_id,changes)
    values (p_org,'service360_routing_department_rules',p_department::text,'UPDATE',(select auth.uid()),
      jsonb_build_object('enabled',p_enabled,'language',p_language,'skills',p_skills));
  return 'saved';
end
$$;

create function codezero_private.service360_set_channel_department(p_org uuid,p_channel uuid,p_department uuid)
returns text language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  if p_department is not null and not exists (
    select 1 from public.service360_departments where (organization_id,id)=(p_org,p_department)
  ) then return 'invalid'; end if;
  -- Ingress already locks this channel before taking the organization's routing lock.
  update public.service360_external_channels set routing_department_id=p_department
    where (organization_id,id)=(p_org,p_channel);
  if not found then return 'invalid'; end if;
  insert into public.service360_audit (organization_id,entity,entity_id,action,actor_id,changes)
    values (p_org,'service360_external_channels',p_channel::text,'UPDATE',(select auth.uid()),
      jsonb_build_object('routing_department_id',p_department));
  return 'saved';
end
$$;

create function codezero_private.service360_eligibility_snapshot(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  return jsonb_build_object(
    'departments',(select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'enabled',coalesce(r.enabled,false),
      'language',r.language,'skills',coalesce(r.skills,'{}'::text[])) order by d.name,d.id),'[]'::jsonb)
      from public.service360_departments d left join public.service360_routing_department_rules r
        on (r.organization_id,r.department_id)=(d.organization_id,d.id) where d.organization_id=p_org),
    'channels',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'departmentId',routing_department_id)
      order by name,id),'[]'::jsonb) from public.service360_external_channels where organization_id=p_org and active),
    'qualifications',(select coalesce(jsonb_agg(jsonb_build_object('id',q.user_id,'languages',q.languages,'skills',q.skills,
      'departments',array(select d.department_id from public.service360_routing_agent_departments d
       where (d.organization_id,d.user_id)=(q.organization_id,q.user_id) order by d.department_id))), '[]'::jsonb)
      from public.service360_routing_qualifications q where q.organization_id=p_org)
  );
end
$$;

create function codezero_private.service360_pick_routing_agent(p_org uuid,p_department uuid,p_language text)
returns uuid language sql volatile set search_path='' as $$
  select r.user_id
  from public.service360_routing_agents r
  join public.service360_staff s using (organization_id,user_id)
  left join public.service360_routing_department_rules rule
    on (rule.organization_id,rule.department_id)=(r.organization_id,p_department) and rule.enabled
  left join public.service360_routing_qualifications q on (q.organization_id,q.user_id)=(r.organization_id,r.user_id)
  cross join lateral (
    select count(*) as active from public.service360_tickets t
    where (t.organization_id,t.assigned_to)=(r.organization_id,r.user_id) and t.status in ('open','pending')
  ) load
  left join lateral (
    select a.id from public.service360_audit a where a.organization_id=r.organization_id
      and a.entity='service360_routing' and a.changes->>'agent_id'=r.user_id::text
    order by a.id desc limit 1
  ) previous on true
  where r.organization_id=p_org and r.available_until>clock_timestamp()
    and s.role in ('supervisor','agent') and codezero_private.org_module_access(p_org,r.user_id,'service_360')
    and load.active<r.max_active
    and (rule.department_id is null or (
      exists(select 1 from public.service360_routing_agent_departments d
        where (d.organization_id,d.user_id,d.department_id)=(r.organization_id,r.user_id,rule.department_id))
      and coalesce(q.skills,'{}'::text[]) @> rule.skills
    ))
    and (coalesce(p_language,rule.language) is null or coalesce(p_language,rule.language)=any(q.languages))
  order by load.active::numeric/r.max_active,previous.id nulls first,r.user_id
  limit 1
$$;

create or replace function codezero_private.service360_route_new_ticket()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.assigned_to is not null or new.status not in ('open','pending')
    or (new.external_channel_id is null and not codezero_private.service360_can(new.organization_id,'write')) then return new; end if;
  if new.external_channel_id is not null and new.department_id is null then
    select c.routing_department_id into new.department_id from public.service360_external_channels c
      where (c.organization_id,c.id)=(new.organization_id,new.external_channel_id);
  end if;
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
    new.assigned_to := codezero_private.service360_pick_routing_agent(new.organization_id,new.department_id,new.routing_language);
  end if;
  return new;
end
$$;

create or replace function codezero_private.service360_route_backlog(p_org uuid)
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
  while assigned<25 loop
    select t.id,c.agent into target,agent
      from public.service360_tickets t
      cross join lateral (
        select codezero_private.service360_pick_routing_agent(p_org,t.department_id,t.routing_language) as agent
      ) c
      where t.organization_id=p_org and t.assigned_to is null and t.status in ('open','pending') and c.agent is not null
      order by case t.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end,t.created_at,t.id
      limit 1 for update of t skip locked;
    exit when not found;
    update public.service360_tickets set assigned_to=agent where organization_id=p_org and id=target;
    insert into public.service360_audit (organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
      values (p_org,'service360_routing',target::text,target,'UPDATE',(select auth.uid()),
        jsonb_build_object('agent_id',agent,'source','backlog'));
    assigned := assigned+1;
  end loop;
  return assigned;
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
  if (new.status, new.priority, new.assigned_to, new.last_inbound_at, new.department_id, new.routing_language)
    is not distinct from (old.status, old.priority, old.assigned_to, old.last_inbound_at, old.department_id, old.routing_language) then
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

create function codezero_private.service360_set_ticket_eligibility(
  p_org uuid,p_ticket uuid,p_revision integer,p_department uuid,p_language text
) returns text language plpgsql security definer set search_path='' as $$
declare
  current_ticket public.service360_tickets;
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_ROUTING_FORBIDDEN';
  end if;
  if (p_language is not null and p_language not in ('es','en','pt','fr'))
    or (p_department is not null and not exists (
      select 1 from public.service360_departments where (organization_id,id)=(p_org,p_department)
    )) then return 'invalid'; end if;
  select * into current_ticket from public.service360_tickets
    where (organization_id,id)=(p_org,p_ticket) and assigned_to is null and status in ('open','pending') for update;
  if not found or current_ticket.revision is distinct from p_revision then return 'conflict'; end if;
  if (current_ticket.department_id,current_ticket.routing_language) is not distinct from (p_department,p_language)
    then return 'saved'; end if;
  update public.service360_tickets set department_id=p_department,routing_language=p_language
    where (organization_id,id)=(p_org,p_ticket);
  insert into public.service360_audit (organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values (p_org,'service360_ticket_eligibility',p_ticket::text,p_ticket,'UPDATE',(select auth.uid()),
      jsonb_build_object('department_id',p_department,'routing_language',p_language));
  return 'saved';
end
$$;

create function public.service360_set_ticket_eligibility(p_org uuid,p_ticket uuid,p_revision integer,p_department uuid,p_language text)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_ticket_eligibility($1,$2,$3,$4,$5)
$$;

drop function codezero_private.service360_pick_routing_agent(uuid);

create function public.service360_set_agent_eligibility(p_org uuid,p_agent uuid,p_departments uuid[],p_languages text[],p_skills text[])
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_agent_eligibility($1,$2,$3,$4,$5)
$$;
create function public.service360_set_department_rule(p_org uuid,p_department uuid,p_enabled boolean,p_language text,p_skills text[])
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_department_rule($1,$2,$3,$4,$5)
$$;
create function public.service360_set_channel_department(p_org uuid,p_channel uuid,p_department uuid)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_channel_department($1,$2,$3)
$$;
create function public.service360_eligibility_snapshot(p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select codezero_private.service360_eligibility_snapshot($1)
$$;

revoke all on function codezero_private.service360_valid_skill_codes(text[]),
  codezero_private.service360_pick_routing_agent(uuid,uuid,text),
  public.service360_set_agent_eligibility(uuid,uuid,uuid[],text[],text[]),
  codezero_private.service360_set_agent_eligibility(uuid,uuid,uuid[],text[],text[]),
  public.service360_set_department_rule(uuid,uuid,boolean,text,text[]),
  codezero_private.service360_set_department_rule(uuid,uuid,boolean,text,text[]),
  public.service360_set_channel_department(uuid,uuid,uuid),codezero_private.service360_set_channel_department(uuid,uuid,uuid),
  public.service360_eligibility_snapshot(uuid),codezero_private.service360_eligibility_snapshot(uuid),
  public.service360_set_ticket_eligibility(uuid,uuid,integer,uuid,text),
  codezero_private.service360_set_ticket_eligibility(uuid,uuid,integer,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.service360_set_agent_eligibility(uuid,uuid,uuid[],text[],text[]),
  codezero_private.service360_set_agent_eligibility(uuid,uuid,uuid[],text[],text[]),
  public.service360_set_department_rule(uuid,uuid,boolean,text,text[]),
  codezero_private.service360_set_department_rule(uuid,uuid,boolean,text,text[]),
  public.service360_set_channel_department(uuid,uuid,uuid),codezero_private.service360_set_channel_department(uuid,uuid,uuid),
  public.service360_eligibility_snapshot(uuid),codezero_private.service360_eligibility_snapshot(uuid),
  public.service360_set_ticket_eligibility(uuid,uuid,integer,uuid,text),
  codezero_private.service360_set_ticket_eligibility(uuid,uuid,integer,uuid,text) to authenticated;

commit;
