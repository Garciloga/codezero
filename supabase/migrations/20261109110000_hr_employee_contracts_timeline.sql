-- Expediente laboral por empleado. No crea nómina ni altera plan/seat.
-- Fuente del corte histórico: primera fecha de alta; cambios retroactivos se auditan
-- y deberán pasar por el reconciliador de Time Off/Tracking antes de publicarse.
create table if not exists public.hr_employee_contracts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  user_id uuid not null,
  tt_employee_id uuid,
  started_on date not null,
  ended_on date,
  contract_type text not null default 'INDEFINITE'
    check (contract_type in ('INDEFINITE','FIXED_TERM','TEMPORARY','INTERNSHIP','APPRENTICESHIP','OTHER')),
  contract_status text not null default 'ACTIVE'
    check (contract_status in ('DRAFT','ACTIVE','ENDED')),
  country_code text not null default 'MX' check (country_code ~ '^[A-Z]{2}$'),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint hr_contract_member_fk foreign key (organization_id,user_id)
    references public.organization_memberships(organization_id,user_id) on delete cascade,
  constraint hr_contract_tt_employee_fk foreign key (organization_id,tt_employee_id)
    references public.tt_employees(organization_id,id) on delete set null (tt_employee_id),
  constraint hr_contract_dates check (ended_on is null or ended_on >= started_on),
  unique(organization_id,user_id,started_on),
  unique(organization_id,id)
);
create index if not exists hr_contract_employee_idx
  on public.hr_employee_contracts(organization_id,user_id,started_on desc);
create index if not exists hr_contract_tt_idx
  on public.hr_employee_contracts(organization_id,tt_employee_id) where tt_employee_id is not null;

create table if not exists public.hr_employee_contract_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  contract_id uuid not null,
  version_no integer not null check (version_no > 0),
  effective_date date not null,
  change_type text not null default 'INITIAL'
    check (change_type in ('INITIAL','PROMOTION','CONDITIONS')),
  job_title text not null check (length(btrim(job_title)) between 2 and 160),
  job_level text,
  department text,
  legal_entity text,
  work_location text,
  working_hours_per_week numeric(5,2) check (working_hours_per_week between 0 and 80),
  working_days smallint[] not null default array[1,2,3,4,5]::smallint[],
  probation_ends_on date,
  compensation_amount numeric(14,2) check (compensation_amount is null or compensation_amount >= 0),
  compensation_currency varchar(3) not null default 'MXN',
  compensation_frequency text not null default 'MONTHLY'
    check (compensation_frequency in ('HOURLY','WEEKLY','BIWEEKLY','MONTHLY','ANNUAL')),
  notes text check (length(notes) <= 3000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint hr_terms_contract_fk foreign key (organization_id,contract_id)
    references public.hr_employee_contracts(organization_id,id) on delete cascade,
  constraint hr_terms_weekday_check check (
    array_length(working_days,1) between 1 and 7 and
    working_days <@ array[1,2,3,4,5,6,7]::smallint[]
  ),
  unique (contract_id,version_no),
  unique (contract_id,effective_date),
  unique (organization_id,id)
);
create index if not exists hr_contract_versions_timeline_idx
  on public.hr_employee_contract_versions(contract_id,effective_date desc);

create table if not exists public.hr_employee_contract_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  contract_id uuid not null,
  version_id uuid,
  object_path text not null unique,
  filename text not null check(length(filename) between 1 and 240),
  mime_type text not null check (mime_type in ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  byte_size integer not null check (byte_size between 1 and 10485760),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  uploaded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint hr_docs_contract_fk foreign key (organization_id,contract_id)
    references public.hr_employee_contracts(organization_id,id) on delete cascade,
  constraint hr_docs_version_fk foreign key (organization_id,version_id)
    references public.hr_employee_contract_versions(organization_id,id)
);
create index if not exists hr_contract_documents_idx on public.hr_employee_contract_documents(contract_id,created_at desc);

create table if not exists public.hr_employee_contract_activity (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  contract_id uuid not null,
  actor_id uuid not null references auth.users(id),
  action text not null check(action in ('CREATED','PROMOTED','CONDITIONS_UPDATED','DOCUMENT_UPLOADED','START_DATE_CORRECTION_REQUESTED')),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint hr_activity_contract_fk foreign key (organization_id,contract_id)
    references public.hr_employee_contracts(organization_id,id)
);
create index if not exists hr_contract_activity_idx on public.hr_employee_contract_activity(contract_id,created_at desc);

-- Datos sensibles: solo el servidor autorizado con service role puede consultar/escribir.
-- Las rutas vuelven a comprobar membresía y tenant, incluso para el propietario del expediente.
alter table public.hr_employee_contracts enable row level security;
alter table public.hr_employee_contract_versions enable row level security;
alter table public.hr_employee_contract_documents enable row level security;
alter table public.hr_employee_contract_activity enable row level security;
revoke all on public.hr_employee_contracts from anon, authenticated;
revoke all on public.hr_employee_contract_versions from anon, authenticated;
revoke all on public.hr_employee_contract_documents from anon, authenticated;
revoke all on public.hr_employee_contract_activity from anon, authenticated;

-- Conservar un expediente de actividad inmutable, incluso para service_role.
create or replace function public.hr_contract_activity_append_only()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  raise exception 'HR_CONTRACT_ACTIVITY_APPEND_ONLY' using errcode='23514';
end;
$$;
drop trigger if exists hr_contract_activity_immutable on public.hr_employee_contract_activity;
create trigger hr_contract_activity_immutable before update or delete
on public.hr_employee_contract_activity for each row
execute function public.hr_contract_activity_append_only();
revoke all on function public.hr_contract_activity_append_only() from public, anon, authenticated;

-- Los documentos no tienen URL pública. Solo el backend emite URLs firmadas efímeras.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('hr-employee-contracts','hr-employee-contracts',false,10485760,
  array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict(id) do nothing;

-- No se crean políticas de storage.objects para este bucket:
-- los navegadores jamás podrán leer ni subir documentos de forma directa.
