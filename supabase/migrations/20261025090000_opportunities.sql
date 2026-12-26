-- Mis oportunidades · módulo premium de búsqueda de empleo. Additive.
-- Solo el servidor lee y escribe (service_role); la API filtra por la identidad verificada de la sesión
-- y valida cada campo. Sin datos precargados. El acceso premium se decide en el servidor.

create table public.opportunity_profiles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 data jsonb not null default '{}'::jsonb check(jsonb_typeof(data)='object' and pg_column_size(data)<=8192),
 updated_at timestamptz not null default now()
);
create table public.opportunity_records(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in('vacancy','followup','offer')),
 data jsonb not null check(jsonb_typeof(data)='object' and pg_column_size(data)<=16384),
 history jsonb not null default '[]'::jsonb check(jsonb_typeof(history)='array'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index opportunity_records_user on public.opportunity_records(user_id,kind,updated_at desc);
alter table public.opportunity_profiles enable row level security;
alter table public.opportunity_records enable row level security;
revoke all on public.opportunity_profiles,public.opportunity_records from public,anon,authenticated;
grant all on public.opportunity_profiles,public.opportunity_records to service_role;

insert into public.addons(key,label,billing_type,entitlement_key,monthly_limit,status)
values('opportunities','Mis oportunidades · búsqueda de empleo','monthly','opportunities',null,'coming_soon')
on conflict(key) do nothing;
