begin;

alter table public.service360_customers add column responsible_agent_id uuid,
  add foreign key (organization_id,responsible_agent_id) references public.organization_memberships(organization_id,user_id)
    on delete set null (responsible_agent_id);
create index service360_customer_responsible_idx on public.service360_customers (organization_id,responsible_agent_id)
  where responsible_agent_id is not null;

create table public.service360_customer_commitments (
  organization_id uuid not null,
  customer_id uuid not null,
  id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 240),
  due_on date not null check (due_on between date '2000-01-01' and date '9999-12-31'),
  status text not null check (status in ('pending','completed')),
  revision integer not null default 1 check (revision > 0),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  primary key (organization_id,id),
  foreign key (organization_id,customer_id) references public.service360_customers(organization_id,id),
  check ((status='completed')=(completed_at is not null))
);
create index service360_customer_commitments_due_idx
  on public.service360_customer_commitments (organization_id,customer_id,status,due_on,id);

alter table public.service360_customer_commitments enable row level security;
revoke all on public.service360_customer_commitments from public,anon,authenticated,service_role;
grant select (organization_id,customer_id,id,title,due_on,status,revision,completed_at)
  on public.service360_customer_commitments to authenticated;
create policy service360_customer_commitment_read on public.service360_customer_commitments for select to authenticated
  using (codezero_private.service360_can(organization_id,'write'));
create trigger service360_limit_customer_commitment before insert or update on public.service360_customer_commitments
  for each row execute function codezero_private.service360_limit_write();

create function codezero_private.service360_customer_responsible_revision()
returns trigger language plpgsql set search_path='' as $$
begin
  new.revision := old.revision+1;
  return new;
end
$$;
revoke all on function codezero_private.service360_customer_responsible_revision() from public,anon,authenticated,service_role;
create trigger service360_customer_responsible_revision before update on public.service360_customers
  for each row when (old.responsible_agent_id is distinct from new.responsible_agent_id)
  execute function codezero_private.service360_customer_responsible_revision();

create function codezero_private.service360_customer_responsible_audit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
    values(new.organization_id,'service360_customer_responsible',new.id::text,'UPDATE',(select auth.uid()),
      jsonb_build_object('before',old.responsible_agent_id,'after',new.responsible_agent_id));
  return null;
end
$$;
revoke all on function codezero_private.service360_customer_responsible_audit() from public,anon,authenticated,service_role;
create trigger service360_customer_responsible_audit after update on public.service360_customers
  for each row when (old.responsible_agent_id is distinct from new.responsible_agent_id)
  execute function codezero_private.service360_customer_responsible_audit();

create function codezero_private.service360_set_customer_responsible(p_org uuid,p_customer uuid,p_agent uuid,p_revision integer)
returns text language plpgsql security definer set search_path='' as $$
declare
  customer public.service360_customers;
begin
  if not codezero_private.service360_can(p_org,'supervise') then
    raise exception using errcode='42501',message='SERVICE360_CUSTOMER_RESPONSIBLE_FORBIDDEN';
  end if;
  select * into customer from public.service360_customers where (organization_id,id)=(p_org,p_customer) for update;
  if not found then return 'unavailable'; end if;
  if p_agent is not null and not codezero_private.service360_assignment_target(p_org,p_agent) then return 'invalid'; end if;
  if customer.responsible_agent_id is not distinct from p_agent then return 'saved'; end if;
  if customer.revision is distinct from p_revision then return 'conflict'; end if;
  update public.service360_customers set responsible_agent_id=p_agent
    where (organization_id,id)=(p_org,p_customer);
  return 'saved';
end
$$;

create function codezero_private.service360_customer_responsible(p_org uuid,p_customer uuid)
returns text language sql stable security definer set search_path='' as $$
  select m.display_name
  from public.service360_customers c
  join public.organization_memberships m on (m.organization_id,m.user_id)=(c.organization_id,c.responsible_agent_id)
  join public.service360_staff s on (s.organization_id,s.user_id)=(m.organization_id,m.user_id)
  where (c.organization_id,c.id)=(p_org,p_customer) and codezero_private.service360_can(p_org,'write')
    and s.role in ('agent','supervisor') and codezero_private.org_module_access(p_org,m.user_id,'service_360')
$$;

create function codezero_private.service360_save_customer_commitment(
  p_org uuid,p_customer uuid,p_commitment uuid,p_revision integer,p_title text,p_due date,p_status text
) returns text language plpgsql security definer set search_path='' as $$
declare
  task public.service360_customer_commitments;
  action text;
begin
  if not codezero_private.service360_can(p_org,'write') then
    raise exception using errcode='42501',message='SERVICE360_CUSTOMER_COMMITMENT_FORBIDDEN';
  end if;
  if p_commitment is null or p_title is null or char_length(btrim(p_title)) not between 1 and 240
    or p_due is null or p_due not between date '2000-01-01' and date '9999-12-31'
    or p_status is null or p_status not in ('pending','completed') then return 'invalid'; end if;
  if not exists(select 1 from public.service360_customers where (organization_id,id)=(p_org,p_customer)) then
    return 'unavailable';
  end if;
  if p_revision is null then
    if p_status <> 'pending' then return 'invalid'; end if;
    insert into public.service360_customer_commitments(organization_id,customer_id,id,title,due_on,status)
      values(p_org,p_customer,p_commitment,btrim(p_title),p_due,p_status)
      on conflict (organization_id,id) do nothing returning * into task;
    if not found then
      select * into task from public.service360_customer_commitments where (organization_id,id)=(p_org,p_commitment);
      if (task.customer_id,task.created_by,task.title,task.due_on,task.status)
        is not distinct from (p_customer,(select auth.uid()),btrim(p_title),p_due,p_status) then return 'saved'; end if;
      return 'conflict';
    end if;
    action := 'INSERT';
  else
    select * into task from public.service360_customer_commitments
      where (organization_id,customer_id,id)=(p_org,p_customer,p_commitment) for update;
    if not found then return 'unavailable'; end if;
    if (task.title,task.due_on,task.status) is not distinct from (btrim(p_title),p_due,p_status) then return 'saved'; end if;
    if task.revision<>p_revision then return 'conflict'; end if;
    update public.service360_customer_commitments
      set title=btrim(p_title),due_on=p_due,status=p_status,revision=revision+1,
        completed_at=case when p_status='completed' then coalesce(task.completed_at,clock_timestamp()) end
      where (organization_id,id)=(p_org,p_commitment) returning * into task;
    action := 'UPDATE';
  end if;
  insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
    values(p_org,'service360_customer_commitments',task.id::text,action,(select auth.uid()),
      jsonb_build_object('customer_id',p_customer,'due_on',task.due_on,'status',task.status,'revision',task.revision));
  return 'saved';
end
$$;

create function public.service360_set_customer_responsible(p_org uuid,p_customer uuid,p_agent uuid,p_revision integer)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_customer_responsible($1,$2,$3,$4)
$$;
create function public.service360_customer_responsible(p_org uuid,p_customer uuid)
returns text language sql stable security invoker set search_path='' as $$
  select codezero_private.service360_customer_responsible($1,$2)
$$;
create function public.service360_save_customer_commitment(
  p_org uuid,p_customer uuid,p_commitment uuid,p_revision integer,p_title text,p_due date,p_status text
) returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_save_customer_commitment($1,$2,$3,$4,$5,$6,$7)
$$;

revoke all on function public.service360_set_customer_responsible(uuid,uuid,uuid,integer),
  codezero_private.service360_set_customer_responsible(uuid,uuid,uuid,integer),
  public.service360_customer_responsible(uuid,uuid),codezero_private.service360_customer_responsible(uuid,uuid),
  public.service360_save_customer_commitment(uuid,uuid,uuid,integer,text,date,text),
  codezero_private.service360_save_customer_commitment(uuid,uuid,uuid,integer,text,date,text)
  from public,anon,authenticated,service_role;
grant execute on function public.service360_set_customer_responsible(uuid,uuid,uuid,integer),
  codezero_private.service360_set_customer_responsible(uuid,uuid,uuid,integer),
  public.service360_customer_responsible(uuid,uuid),codezero_private.service360_customer_responsible(uuid,uuid),
  public.service360_save_customer_commitment(uuid,uuid,uuid,integer,text,date,text),
  codezero_private.service360_save_customer_commitment(uuid,uuid,uuid,integer,text,date,text) to authenticated;

commit;
