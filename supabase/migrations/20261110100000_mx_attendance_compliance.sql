-- Registro electrónico MX: avisos versionados, aceptación individual y exportaciones de inspección.
-- Infraestructura técnica. NO constituye certificación ni sustituye el acuerdo laboral.
-- Nunca conservar biometría/GPS/IP en los expedientes STPS por defecto.
create table if not exists public.tt_mx_attendance_notices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  notice_text text not null check (char_length(notice_text) between 50 and 8000),
  notice_sha256 text not null check (notice_sha256 ~ '^[a-f0-9]{64}$'),
  issued_by uuid not null,
  issued_at timestamptz not null default now(),
  unique (organization_id, id)
);
create index if not exists tt_mx_attendance_notices_latest on public.tt_mx_attendance_notices (organization_id, issued_at desc, id desc);

create table if not exists public.tt_mx_attendance_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  notice_id uuid not null,
  employee_id uuid not null,
  accepted_by uuid not null,
  notice_sha256 text not null check (notice_sha256 ~ '^[a-f0-9]{64}$'),
  accepted_at timestamptz not null default now(),
  unique (notice_id, employee_id),
  foreign key (organization_id, notice_id) references public.tt_mx_attendance_notices (organization_id, id) on delete restrict,
  foreign key (organization_id, employee_id) references public.tt_employees (organization_id, id) on delete restrict
);
create index if not exists tt_mx_attendance_ack_org_employee on public.tt_mx_attendance_acknowledgements (organization_id, employee_id, accepted_at desc);

create table if not exists public.tt_mx_inspection_exports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  from_date date not null,
  to_date date not null,
  csv_content text not null,
  csv_sha256 text not null check (csv_sha256 ~ '^[a-f0-9]{64}
  row_count integer not null check (row_count >= 0 and row_count <= 20000),
  generated_by uuid not null,
  generated_at timestamptz not null default now(),
  check (to_date >= from_date and to_date <= from_date + 92)
);
create index if not exists tt_mx_inspection_exports_org on public.tt_mx_inspection_exports (organization_id, generated_at desc);

-- Solo service_role puede insertar después de autenticar y autorizar la solicitud.
revoke all on public.tt_mx_attendance_notices, public.tt_mx_attendance_acknowledgements, public.tt_mx_inspection_exports from anon, authenticated;
grant select on public.tt_mx_attendance_notices, public.tt_mx_attendance_acknowledgements, public.tt_mx_inspection_exports to authenticated;
alter table public.tt_mx_attendance_notices enable row level security;
alter table public.tt_mx_attendance_acknowledgements enable row level security;
alter table public.tt_mx_inspection_exports enable row level security;

create policy tt_mx_notices_read on public.tt_mx_attendance_notices
  for select to authenticated using (codezero_private.tt_is_member(organization_id));
create policy tt_mx_ack_read on public.tt_mx_attendance_acknowledgements
  for select to authenticated using (codezero_private.tt_is_admin(organization_id) or codezero_private.tt_is_self(organization_id, employee_id));
create policy tt_mx_exports_read on public.tt_mx_inspection_exports
  for select to authenticated using (codezero_private.tt_is_admin(organization_id));

create or replace function codezero_private.tt_mx_reject_modification()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  raise exception 'IMMUTABLE_MX_COMPLIANCE_EVIDENCE';
end;
$$;
create trigger tt_mx_notices_immutable before update or delete on public.tt_mx_attendance_notices
  for each row execute function codezero_private.tt_mx_reject_modification();
create trigger tt_mx_ack_immutable before update or delete on public.tt_mx_attendance_acknowledgements
  for each row execute function codezero_private.tt_mx_reject_modification();
create trigger tt_mx_exports_immutable before update or delete on public.tt_mx_inspection_exports
  for each row execute function codezero_private.tt_mx_reject_modification();
),
  pdf_content_base64 text not null,
  pdf_sha256 text not null check (pdf_sha256 ~ '^[a-f0-9]{64}
  row_count integer not null check (row_count >= 0 and row_count <= 20000),
  generated_by uuid not null,
  generated_at timestamptz not null default now(),
  check (to_date >= from_date and to_date <= from_date + 92)
);
create index if not exists tt_mx_inspection_exports_org on public.tt_mx_inspection_exports (organization_id, generated_at desc);

-- Solo service_role puede insertar después de autenticar y autorizar la solicitud.
revoke all on public.tt_mx_attendance_notices, public.tt_mx_attendance_acknowledgements, public.tt_mx_inspection_exports from anon, authenticated;
grant select on public.tt_mx_attendance_notices, public.tt_mx_attendance_acknowledgements, public.tt_mx_inspection_exports to authenticated;
alter table public.tt_mx_attendance_notices enable row level security;
alter table public.tt_mx_attendance_acknowledgements enable row level security;
alter table public.tt_mx_inspection_exports enable row level security;

create policy tt_mx_notices_read on public.tt_mx_attendance_notices
  for select to authenticated using (codezero_private.tt_is_member(organization_id));
create policy tt_mx_ack_read on public.tt_mx_attendance_acknowledgements
  for select to authenticated using (codezero_private.tt_is_admin(organization_id) or codezero_private.tt_is_self(organization_id, employee_id));
create policy tt_mx_exports_read on public.tt_mx_inspection_exports
  for select to authenticated using (codezero_private.tt_is_admin(organization_id));

create or replace function codezero_private.tt_mx_reject_modification()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  raise exception 'IMMUTABLE_MX_COMPLIANCE_EVIDENCE';
end;
$$;
create trigger tt_mx_notices_immutable before update or delete on public.tt_mx_attendance_notices
  for each row execute function codezero_private.tt_mx_reject_modification();
create trigger tt_mx_ack_immutable before update or delete on public.tt_mx_attendance_acknowledgements
  for each row execute function codezero_private.tt_mx_reject_modification();
create trigger tt_mx_exports_immutable before update or delete on public.tt_mx_inspection_exports
  for each row execute function codezero_private.tt_mx_reject_modification();
),
  row_count integer not null check (row_count >= 0 and row_count <= 20000),
  generated_by uuid not null,
  generated_at timestamptz not null default now(),
  check (to_date >= from_date and to_date <= from_date + 92)
);
create index if not exists tt_mx_inspection_exports_org on public.tt_mx_inspection_exports (organization_id, generated_at desc);

-- Solo service_role puede insertar después de autenticar y autorizar la solicitud.
revoke all on public.tt_mx_attendance_notices, public.tt_mx_attendance_acknowledgements, public.tt_mx_inspection_exports from anon, authenticated;
grant select on public.tt_mx_attendance_notices, public.tt_mx_attendance_acknowledgements, public.tt_mx_inspection_exports to authenticated;
alter table public.tt_mx_attendance_notices enable row level security;
alter table public.tt_mx_attendance_acknowledgements enable row level security;
alter table public.tt_mx_inspection_exports enable row level security;

create policy tt_mx_notices_read on public.tt_mx_attendance_notices
  for select to authenticated using (codezero_private.tt_is_member(organization_id));
create policy tt_mx_ack_read on public.tt_mx_attendance_acknowledgements
  for select to authenticated using (codezero_private.tt_is_admin(organization_id) or codezero_private.tt_is_self(organization_id, employee_id));
create policy tt_mx_exports_read on public.tt_mx_inspection_exports
  for select to authenticated using (codezero_private.tt_is_admin(organization_id));

create or replace function codezero_private.tt_mx_reject_modification()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  raise exception 'IMMUTABLE_MX_COMPLIANCE_EVIDENCE';
end;
$$;
create trigger tt_mx_notices_immutable before update or delete on public.tt_mx_attendance_notices
  for each row execute function codezero_private.tt_mx_reject_modification();
create trigger tt_mx_ack_immutable before update or delete on public.tt_mx_attendance_acknowledgements
  for each row execute function codezero_private.tt_mx_reject_modification();
create trigger tt_mx_exports_immutable before update or delete on public.tt_mx_inspection_exports
  for each row execute function codezero_private.tt_mx_reject_modification();
