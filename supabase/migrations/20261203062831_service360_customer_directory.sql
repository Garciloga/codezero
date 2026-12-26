begin;

create table public.service360_customers (
  organization_id uuid not null references public.organizations(id),
  id uuid not null default gen_random_uuid(),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 160),
  company text check (char_length(company) between 1 and 160),
  email text check (char_length(email) between 3 and 254 and email = lower(email)
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  phone text check (phone ~ '^[+]?[0-9]{7,15}$'),
  preferred_channel text check (preferred_channel in ('email','phone','whatsapp','web')),
  revision integer not null default 1 check (revision > 0),
  primary key (organization_id,id)
);
create unique index service360_customer_email_idx on public.service360_customers (organization_id,email) where email is not null;
create index service360_customer_name_idx on public.service360_customers (organization_id,display_name,id);

create table public.service360_customer_tickets (
  organization_id uuid not null,
  ticket_id uuid not null,
  customer_id uuid not null,
  primary key (organization_id,ticket_id),
  foreign key (organization_id,ticket_id) references public.service360_tickets(organization_id,id),
  foreign key (organization_id,customer_id) references public.service360_customers(organization_id,id)
);
create index service360_customer_tickets_customer_idx on public.service360_customer_tickets (organization_id,customer_id,ticket_id);

create table public.service360_harkat_sharing (
  organization_id uuid primary key references public.organizations(id),
  enabled boolean not null
);

alter table public.service360_customers enable row level security;
alter table public.service360_customer_tickets enable row level security;
alter table public.service360_harkat_sharing enable row level security;

revoke all on public.service360_customers,public.service360_customer_tickets,public.service360_harkat_sharing
  from public,anon,authenticated,service_role;
grant select on public.service360_customers,public.service360_customer_tickets,public.service360_harkat_sharing to authenticated;
create policy service360_customer_read on public.service360_customers for select to authenticated
  using (codezero_private.service360_can(organization_id,'write'));
create policy service360_customer_ticket_read on public.service360_customer_tickets for select to authenticated
  using (codezero_private.service360_can(organization_id,'write'));
create policy service360_harkat_sharing_read on public.service360_harkat_sharing for select to authenticated
  using (codezero_private.service360_can(organization_id,'configure'));

create trigger service360_limit_customer before insert or update on public.service360_customers
  for each row execute function codezero_private.service360_limit_write();

create function codezero_private.service360_save_customer(
  p_org uuid,p_customer uuid,p_revision integer,p_name text,p_company text,p_email text,p_phone text,p_preferred text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  saved_id uuid;
begin
  if not codezero_private.service360_can(p_org,'write') then
    raise exception using errcode='42501',message='SERVICE360_CUSTOMER_FORBIDDEN';
  end if;
  if p_customer is null then
    insert into public.service360_customers(organization_id,display_name,company,email,phone,preferred_channel)
      values(p_org,btrim(p_name),nullif(btrim(p_company),''),nullif(lower(btrim(p_email)),''),nullif(btrim(p_phone),''),p_preferred)
      returning id into saved_id;
  else
    update public.service360_customers
      set display_name=btrim(p_name),company=nullif(btrim(p_company),''),email=nullif(lower(btrim(p_email)),''),
        phone=nullif(btrim(p_phone),''),preferred_channel=p_preferred,revision=revision+1
      where (organization_id,id,revision)=(p_org,p_customer,p_revision) returning id into saved_id;
    if not found then return jsonb_build_object('status','conflict'); end if;
  end if;
  insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
    values(p_org,'service360_customers',saved_id::text,
      case when p_customer is null then 'INSERT' else 'UPDATE' end,(select auth.uid()),'{}'::jsonb);
  return jsonb_build_object('status','saved','id',saved_id);
exception when unique_violation then return jsonb_build_object('status','duplicate');
  when check_violation or not_null_violation then return jsonb_build_object('status','invalid');
end
$$;

create function codezero_private.service360_link_customer(
  p_org uuid,p_ticket uuid,p_customer uuid,p_expected uuid
) returns text language plpgsql security definer set search_path='' as $$
declare
  original uuid;
begin
  if not codezero_private.service360_can(p_org,'write') then
    raise exception using errcode='42501',message='SERVICE360_CUSTOMER_FORBIDDEN';
  end if;
  perform 1 from public.service360_tickets where (organization_id,id)=(p_org,p_ticket) for update;
  if not found then return 'unavailable'; end if;
  if p_customer is not null and not exists (
    select 1 from public.service360_customers where (organization_id,id)=(p_org,p_customer)
  ) then return 'unavailable'; end if;
  select customer_id into original from public.service360_customer_tickets where (organization_id,ticket_id)=(p_org,p_ticket);
  if original is not distinct from p_customer then return 'saved'; end if;
  if original is distinct from p_expected then return 'conflict'; end if;
  if p_customer is null then
    delete from public.service360_customer_tickets where (organization_id,ticket_id)=(p_org,p_ticket);
  else
    insert into public.service360_customer_tickets(organization_id,ticket_id,customer_id) values(p_org,p_ticket,p_customer)
      on conflict (organization_id,ticket_id) do update set customer_id=excluded.customer_id;
  end if;
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
    values(p_org,'service360_customer_tickets',p_ticket::text,p_ticket,
      case when original is null then 'INSERT' when p_customer is null then 'DELETE' else 'UPDATE' end,
      (select auth.uid()),jsonb_build_object('before',original,'after',p_customer));
  return 'saved';
end
$$;

create function codezero_private.service360_set_harkat_sharing(p_org uuid,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not codezero_private.service360_can(p_org,'configure') then
    raise exception using errcode='42501',message='SERVICE360_CUSTOMER_FORBIDDEN';
  end if;
  insert into public.service360_harkat_sharing(organization_id,enabled) values(p_org,p_enabled)
    on conflict (organization_id) do update set enabled=excluded.enabled
    where service360_harkat_sharing.enabled is distinct from excluded.enabled;
  if found then
    insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
      values(p_org,'service360_harkat_sharing',p_org::text,'UPDATE',(select auth.uid()),jsonb_build_object('enabled',p_enabled));
  end if;
end
$$;

create function public.service360_customer_history(p_org uuid,p_customer uuid)
returns table(id uuid,subject text,status text,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$
  select t.id,t.subject,t.status,t.updated_at
  from public.service360_customer_tickets l
  join public.service360_tickets t on (t.organization_id,t.id)=(l.organization_id,l.ticket_id)
  where (l.organization_id,l.customer_id)=(p_org,p_customer)
  order by t.updated_at desc,t.id limit 50
$$;

-- The owner CRM reads only aggregates for an active organization that opted in.
-- This path deliberately never reads customer profiles or platform support.
create function codezero_private.service360_harkat_summary(p_account uuid,p_actor uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with authorized as (
    select a.organization_id
    from public.crm_accounts a
    join public.organizations o on o.id=a.organization_id and o.active
    join public.service360_harkat_sharing s on s.organization_id=o.id and s.enabled
    join public.organization_module_entitlements e on e.organization_id=o.id
      and e.entitlement_key='service_360' and e.active and e.valid_until>statement_timestamp()
    where a.id=p_account and a.stage='won'
      and exists(select 1 from public.profiles p where p.id=p_actor and p.role='owner' and p.status='active')
      and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=o.id
        and i.internal_key='garciloga_platform')
  )
  select jsonb_build_object('total',count(t.id),'open',count(t.id) filter (where t.status in ('open','pending')),
    'resolved',count(t.id) filter (where t.status in ('resolved','closed')))
  from authorized a left join public.service360_tickets t on t.organization_id=a.organization_id
    and t.created_at>=statement_timestamp()-interval '30 days'
  group by a.organization_id
$$;

create function public.service360_save_customer(
  p_org uuid,p_customer uuid,p_revision integer,p_name text,p_company text,p_email text,p_phone text,p_preferred text
) returns jsonb language sql security invoker set search_path='' as $$
  select codezero_private.service360_save_customer($1,$2,$3,$4,$5,$6,$7,$8)
$$;
create function public.service360_link_customer(p_org uuid,p_ticket uuid,p_customer uuid,p_expected uuid)
returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_link_customer($1,$2,$3,$4)
$$;
create function public.service360_set_harkat_sharing(p_org uuid,p_enabled boolean)
returns void language sql security invoker set search_path='' as $$
  select codezero_private.service360_set_harkat_sharing($1,$2)
$$;
create function public.service360_harkat_summary(p_account uuid,p_actor uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select codezero_private.service360_harkat_summary($1,$2)
$$;

revoke all on function public.service360_save_customer(uuid,uuid,integer,text,text,text,text,text),
  codezero_private.service360_save_customer(uuid,uuid,integer,text,text,text,text,text),
  public.service360_link_customer(uuid,uuid,uuid,uuid),codezero_private.service360_link_customer(uuid,uuid,uuid,uuid),
  public.service360_set_harkat_sharing(uuid,boolean),codezero_private.service360_set_harkat_sharing(uuid,boolean),
  public.service360_customer_history(uuid,uuid),
  public.service360_harkat_summary(uuid,uuid),codezero_private.service360_harkat_summary(uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.service360_save_customer(uuid,uuid,integer,text,text,text,text,text),
  codezero_private.service360_save_customer(uuid,uuid,integer,text,text,text,text,text),
  public.service360_link_customer(uuid,uuid,uuid,uuid),codezero_private.service360_link_customer(uuid,uuid,uuid,uuid),
  public.service360_set_harkat_sharing(uuid,boolean),codezero_private.service360_set_harkat_sharing(uuid,boolean),
  public.service360_customer_history(uuid,uuid) to authenticated;
grant execute on function public.service360_harkat_summary(uuid,uuid),codezero_private.service360_harkat_summary(uuid,uuid)
  to service_role;

commit;
