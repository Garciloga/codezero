-- Turnos rotativos (módulo time_tracking). Aditiva: dos tablas nuevas y una columna nula en tt_shifts_scheduled.
-- Un plan define patrones (días + horario) que avanzan cada semana o mes; al publicarlo se generan filas en
-- tt_shifts_scheduled con rotation_plan_id, así que el motor de asistencia, coberturas e intercambios no cambian.
-- Lectura y escritura: supervisores en adelante (misma regla que los turnos programados).
begin;

create table public.tt_rotation_plans (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 2 and 80),
 branch_id uuid,
 role text check(length(role)<=60),
 anchor_date date not null,
 rotate_every text not null default 'MONTH' check(rotate_every in ('WEEK','MONTH')),
 patterns jsonb not null check(jsonb_typeof(patterns)='array' and jsonb_array_length(patterns) between 1 and 7),
 min_coverage smallint not null default 1 check(min_coverage between 0 and 50),
 is_critical boolean not null default false,
 active boolean not null default true,
 published_through date,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(organization_id,id), unique(organization_id,name),
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id)
);

create table public.tt_rotation_members (
 organization_id uuid not null,
 plan_id uuid not null,
 employee_id uuid not null,
 start_offset smallint not null default 0 check(start_offset between 0 and 6),
 position smallint not null default 0 check(position between 0 and 200),
 primary key(plan_id,employee_id),
 foreign key(organization_id,plan_id) references public.tt_rotation_plans(organization_id,id) on delete cascade,
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id) on delete cascade
);
create index tt_rotation_members_emp_idx on public.tt_rotation_members(organization_id,employee_id);

alter table public.tt_shifts_scheduled add column rotation_plan_id uuid;
alter table public.tt_shifts_scheduled add constraint tt_shifts_rotation_plan_fk
 foreign key(organization_id,rotation_plan_id) references public.tt_rotation_plans(organization_id,id) on delete set null (rotation_plan_id);
create index tt_shifts_rotation_idx on public.tt_shifts_scheduled(rotation_plan_id,start_utc) where rotation_plan_id is not null;

alter table public.tt_rotation_plans enable row level security;
alter table public.tt_rotation_members enable row level security;
revoke all on public.tt_rotation_plans, public.tt_rotation_members from anon;
create policy tt_rotation_plans_manager on public.tt_rotation_plans for all to authenticated
 using(codezero_private.tt_is_manager(organization_id)) with check(codezero_private.tt_is_manager(organization_id));
create policy tt_rotation_members_manager on public.tt_rotation_members for all to authenticated
 using(codezero_private.tt_is_manager(organization_id)) with check(codezero_private.tt_is_manager(organization_id));
grant select,insert,update,delete on public.tt_rotation_plans, public.tt_rotation_members to authenticated;

commit;
