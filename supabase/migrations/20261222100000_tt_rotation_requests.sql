begin;

create table public.tt_rotation_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  plan_id uuid not null,
  employee_id uuid not null,
  request_date date not null,
  request_type text not null check (request_type in ('PERMISSION', 'VACATION', 'EMERGENCY', 'SICK_LEAVE')),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (organization_id, plan_id) references public.tt_rotation_plans(organization_id, id) on delete cascade,
  foreign key (organization_id, employee_id) references public.tt_employees(organization_id, id) on delete cascade,
  unique (plan_id, request_date, employee_id, request_type)
);
create index tt_rotation_requests_employee_idx on public.tt_rotation_requests(organization_id, employee_id);
create index tt_rotation_requests_created_by_idx on public.tt_rotation_requests(created_by);

alter table public.tt_rotation_requests enable row level security;
revoke all on public.tt_rotation_requests from public, anon, authenticated;
grant select, delete on public.tt_rotation_requests to authenticated;
grant insert (organization_id, plan_id, employee_id, request_date, request_type) on public.tt_rotation_requests to authenticated;

create policy tt_rotation_requests_read on public.tt_rotation_requests
  for select to authenticated
  using (codezero_private.tt_is_manager(organization_id));

create policy tt_rotation_requests_create on public.tt_rotation_requests
  for insert to authenticated
  with check (
    codezero_private.tt_is_manager(organization_id)
    and created_by = (select auth.uid())
    and exists (
      select 1
      from public.tt_rotation_members member
      join public.tt_rotation_plans plan
        on plan.organization_id = member.organization_id and plan.id = member.plan_id
      join public.tt_employees employee
        on employee.organization_id = member.organization_id and employee.id = member.employee_id
      where member.organization_id = tt_rotation_requests.organization_id
        and member.plan_id = tt_rotation_requests.plan_id
        and member.employee_id = tt_rotation_requests.employee_id
        and plan.active and employee.active and tt_rotation_requests.request_date >= plan.anchor_date
    )
  );

create policy tt_rotation_requests_remove on public.tt_rotation_requests
  for delete to authenticated
  using (codezero_private.tt_is_manager(organization_id));

commit;
