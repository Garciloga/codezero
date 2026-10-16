-- CRM-only extension: leads and onboarding milestones.
-- Draft migration: do not apply to production or shared QA.
begin;

create table public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  company_name text not null check (length(trim(company_name)) between 2 and 160),
  contact_name text not null check (length(trim(contact_name)) between 2 and 160),
  email text check (email is null or length(email) <= 200),
  source text check (source is null or length(source) between 1 and 80),
  notes text check (notes is null or length(notes) <= 2000),
  status text not null default 'new' check (status in ('new','qualified','disqualified','converted')),
  converted_account_id uuid,
  converted_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,converted_account_id)
    references public.crm_accounts(organization_id,id) on delete restrict,
  check ((status = 'converted') = (converted_account_id is not null and converted_at is not null))
);

create table public.crm_onboarding_milestones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  account_id uuid not null,
  milestone_code text not null check (milestone_code in ('kickoff','configuration','training','go_live')),
  status text not null default 'pending' check (status in ('pending','in_progress','done')),
  due_on date,
  completed_at timestamptz,
  notes text check (notes is null or length(notes) <= 2000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  unique (organization_id,account_id,milestone_code),
  foreign key (organization_id,account_id)
    references public.crm_accounts(organization_id,id) on delete restrict,
  check ((status = 'done') = (completed_at is not null))
);

create index crm_leads_pipeline_idx on public.crm_leads(organization_id,status,created_at desc);
create index crm_milestones_due_idx on public.crm_onboarding_milestones(organization_id,status,due_on);

-- Set the completion time only through trusted database logic.
create function crm_private.stamp_milestone_completion()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    NEW.completed_at := case when NEW.status = 'done' then now() else null end;
  elsif NEW.status = 'done' then
    if OLD.status is distinct from 'done' then
      NEW.completed_at := now();
    else
      NEW.completed_at := OLD.completed_at;
    end if;
  else
    NEW.completed_at := null;
  end if;
  return NEW;
end $$;
revoke all on function crm_private.stamp_milestone_completion() from public,anon,authenticated;
create trigger crm_before_completion before insert or update on public.crm_onboarding_milestones
for each row execute function crm_private.stamp_milestone_completion();

do $$
declare entity text;
begin
  foreach entity in array array['crm_leads','crm_onboarding_milestones'] loop
    execute format('create trigger crm_stamp before insert or update on public.%I for each row execute function crm_private.stamp_mutation()',entity);
    execute format('create trigger crm_log after insert or update on public.%I for each row execute function crm_private.write_audit()',entity);
    execute format('alter table public.%I enable row level security',entity);
    execute format('revoke all on public.%I from public,anon,authenticated',entity);
    execute format('grant select on public.%I to authenticated',entity);
    if entity = 'crm_leads' then
      -- Prevent callers from inventing conversions or attaching another account.
      grant insert(organization_id,company_name,contact_name,email,source,notes,created_by)
        on public.crm_leads to authenticated;
    else
      grant insert(organization_id,account_id,milestone_code,status,due_on,notes,created_by)
        on public.crm_onboarding_milestones to authenticated;
    end if;
    execute format('grant all on public.%I to service_role',entity);
    execute format('create policy crm_read on public.%I for select to authenticated using(crm_private.crm_access(organization_id,false))',entity);
    execute format('create policy crm_create on public.%I for insert to authenticated with check(crm_private.crm_access(organization_id,true) and created_by=(select auth.uid()))',entity);
    execute format('create policy crm_edit on public.%I for update to authenticated using(crm_private.crm_access(organization_id,true)) with check(crm_private.crm_access(organization_id,true) and created_by is not null)',entity);
  end loop;
end $$;
grant update(company_name,contact_name,email,source,notes,status)
  on public.crm_leads to authenticated;
grant update(status,due_on,notes)
  on public.crm_onboarding_milestones to authenticated;

-- A single database transaction performs lead conversion, so retries cannot
-- duplicate customer accounts. Only authenticated active CRM writers can call.
create function crm_private.crm_convert_lead_impl(p_org uuid, p_lead uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_lead public.crm_leads%rowtype;
  v_account uuid;
begin
  if v_actor is null or not crm_private.crm_access(p_org,true) then
    raise exception 'CRM_FORBIDDEN' using errcode = '42501';
  end if;
  select * into v_lead from public.crm_leads
    where organization_id = p_org and id = p_lead for update;
  if not found then
    raise exception 'CRM_LEAD_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_lead.status = 'converted' then
    return v_lead.converted_account_id;
  end if;
  if v_lead.status not in ('new','qualified') then
    raise exception 'CRM_LEAD_NOT_CONVERTIBLE' using errcode = '22023';
  end if;

  insert into public.crm_accounts(organization_id,name,lifecycle,created_by)
    values(p_org,v_lead.company_name,'prospect',v_actor)
    returning id into v_account;

  insert into public.crm_contacts(organization_id,account_id,full_name,email,created_by)
    values(p_org,v_account,v_lead.contact_name,v_lead.email,v_actor);

  update public.crm_leads
    set status = 'converted',converted_account_id = v_account,converted_at = now()
    where organization_id = p_org and id = p_lead;
  return v_account;
end $$;
-- Exposed RPC remains SECURITY INVOKER; privileged implementation stays private.
revoke all on function crm_private.crm_convert_lead_impl(uuid,uuid) from public,anon;
grant execute on function crm_private.crm_convert_lead_impl(uuid,uuid) to authenticated,service_role;
create function public.crm_convert_lead(p_org uuid, p_lead uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select crm_private.crm_convert_lead_impl(p_org,p_lead);
$$;
revoke all on function public.crm_convert_lead(uuid,uuid) from public,anon;
grant execute on function public.crm_convert_lead(uuid,uuid) to authenticated,service_role;

commit;
