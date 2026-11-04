-- Garciloga Time Tracking (Clock-In, asistencia y pre-nómina) — módulo comercial `time_tracking`.
-- Aditiva: no modifica tablas existentes. Todas las tablas usan prefijo tt_ y RLS.
-- Modelo de escritura: los clientes (authenticated) solo LEEN lo que les corresponde y los administradores
-- configuran catálogos/políticas. Marcas, sesiones, cálculos, excepciones y cierres los escribe el backend
-- (service_role) después de autorizar al actor con tt_my_context(). Las marcas crudas y la bitácora son
-- append-only a nivel BD (triggers), incluso para service_role.
begin;

-- ======================================================================
-- Tipos
-- ======================================================================
create type public.tt_punch_type as enum ('CLOCK_IN','BREAK_START','BREAK_END','JOB_SWITCH','CLOCK_OUT');
create type public.tt_break_kind as enum ('PAID_REST','UNPAID_MEAL');
create type public.tt_session_state as enum ('OUT_OF_SHIFT','WORKING','ON_BREAK','ON_MEAL','COMPLETED','AUTO_CLOSED_ANOMALY');
create type public.tt_pay_bucket as enum ('REGULAR','OVERTIME_150','OVERTIME_200','OVERTIME_300','NIGHT_DIFFERENTIAL','SUNDAY_PREMIUM','HOLIDAY_WORKED','PAID_BREAK','UNPAID_MEAL_DEDUCTION','TARDINESS_DEDUCTION','COMP_TIME_ACCRUED');
create type public.tt_exception_type as enum ('LATE_ARRIVAL','EARLY_DEPARTURE','EARLY_CLOCK_IN','LATE_CLOCK_OUT','OUTSIDE_GEOFENCE','MISSING_CLOCK_OUT','UNAPPROVED_OVERTIME','SHORT_MEAL_BREAK','LONG_BREAK','MISSING_MEAL_BREAK','BREAK_OUTSIDE_WINDOW','REST_PERIOD_VIOLATION_BETWEEN_SHIFTS','BIOMETRIC_MISMATCH','ATTESTATION_ALERT','MOCK_LOCATION','CLOCK_TAMPERING','MAX_DAILY_HOURS_EXCEEDED','WEEKLY_CAP_EXCEEDED','AUTO_CLOSED_SHIFT','INVALID_SEQUENCE','TARDINESS_ACCUMULATION_ABSENCE');
create type public.tt_severity as enum ('LOW','MEDIUM','HIGH','CRITICAL');
create type public.tt_resolution_status as enum ('PENDING','APPROVED_PAID','APPROVED_UNPAID','REJECTED','EXCUSED');
create type public.tt_policy_level as enum ('ORGANIZATION','BRANCH','DEPARTMENT','UNION','EMPLOYEE');
create type public.tt_period_status as enum ('OPEN','IN_REVIEW','LOCKED','EXPORTED');
create type public.tt_verification_mode as enum ('REQUIRED_STRICT_BLOCK','SOFT_WARN_AND_FLAG','DISABLED');
create type public.tt_schedule_type as enum ('FIXED','ROTATING','FLEXIBLE_DAILY','FLEXIBLE_WEEKLY','OPEN');

-- ======================================================================
-- Jerarquía organizacional
-- ======================================================================
create table public.tt_organization_settings (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 default_timezone text not null default 'America/Mexico_City' check(length(default_timezone) between 3 and 64),
 currency char(3) not null default 'MXN' check(currency ~ '^[A-Z]{3}$'),
 week_starts_on smallint not null default 1 check(week_starts_on between 0 and 6),
 payroll_frequency text not null default 'BIWEEKLY' check(payroll_frequency in ('WEEKLY','BIWEEKLY','SEMIMONTHLY','MONTHLY')),
 critical_no_show_minutes smallint not null default 15 check(critical_no_show_minutes between 1 and 240),
 updated_at timestamptz not null default now()
);

create table public.tt_branches (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 code text not null check(code ~ '^[A-Za-z0-9_-]{1,32}$'),
 name text not null check(length(name) between 2 and 120),
 timezone text not null check(length(timezone) between 3 and 64),
 currency char(3) not null check(currency ~ '^[A-Z]{3}$'),
 region_code text check(region_code ~ '^[A-Z]{2}(-[A-Z0-9]{1,3})?$'),
 address text check(length(address)<=300),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(organization_id,code), unique(organization_id,id)
);
create table public.tt_departments (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 branch_id uuid, name text not null check(length(name) between 2 and 120), active boolean not null default true,
 unique(organization_id,id), unique(organization_id,name),
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id)
);
create table public.tt_unions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 2 and 160), collective_agreement_ref text check(length(collective_agreement_ref)<=200),
 unique(organization_id,id), unique(organization_id,name)
);
create table public.tt_cost_centers (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 code text not null check(code ~ '^[A-Za-z0-9_.-]{1,40}$'), name text not null check(length(name) between 2 and 120),
 currency char(3) not null check(currency ~ '^[A-Z]{3}$'), active boolean not null default true,
 unique(organization_id,code), unique(organization_id,id)
);
create table public.tt_projects (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 branch_id uuid, cost_center_id uuid,
 code text not null check(code ~ '^[A-Za-z0-9_.-]{1,40}$'), name text not null check(length(name) between 2 and 160),
 is_billable_default boolean not null default false,
 default_rate_cents bigint check(default_rate_cents>=0), currency char(3) not null check(currency ~ '^[A-Z]{3}$'),
 active boolean not null default true,
 unique(organization_id,code), unique(organization_id,id),
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id),
 foreign key(organization_id,cost_center_id) references public.tt_cost_centers(organization_id,id)
);
create table public.tt_tasks (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 project_id uuid not null,
 code text not null check(code ~ '^[A-Za-z0-9_.-]{1,40}$'), name text not null check(length(name) between 2 and 160),
 is_billable boolean, rate_cents bigint check(rate_cents>=0), active boolean not null default true,
 unique(project_id,code), unique(organization_id,id),
 foreign key(organization_id,project_id) references public.tt_projects(organization_id,id) on delete cascade
);
create table public.tt_employees (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid references auth.users(id) on delete set null,
 employee_number text not null check(employee_number ~ '^[A-Za-z0-9_.-]{1,40}$'),
 display_name text not null check(length(display_name) between 1 and 120),
 branch_id uuid, department_id uuid, union_id uuid, cost_center_id uuid,
 timezone text check(length(timezone) between 3 and 64), -- null = zona de la sucursal / empresa
 currency char(3) check(currency ~ '^[A-Z]{3}$'),
 pay_type text not null default 'HOURLY' check(pay_type in ('HOURLY','SALARIED')),
 hourly_rate_cents bigint check(hourly_rate_cents>=0),
 overtime_destination text not null default 'PAY' check(overtime_destination in ('PAY','COMP_BANK')),
 qualified_roles text[] not null default '{}' check(cardinality(qualified_roles)<=30),
 available_for_coverage boolean not null default true,
 active boolean not null default true,
 hired_on date, terminated_on date check(terminated_on is null or hired_on is null or terminated_on>=hired_on),
 created_at timestamptz not null default now(),
 unique(organization_id,employee_number), unique(organization_id,id), unique(organization_id,user_id),
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id),
 foreign key(organization_id,department_id) references public.tt_departments(organization_id,id),
 foreign key(organization_id,union_id) references public.tt_unions(organization_id,id),
 foreign key(organization_id,cost_center_id) references public.tt_cost_centers(organization_id,id)
);
create index tt_employees_user_idx on public.tt_employees(user_id) where user_id is not null;
create index tt_employees_branch_idx on public.tt_employees(organization_id,branch_id);

create table public.tt_geofences (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 branch_id uuid, project_id uuid,
 name text not null check(length(name) between 2 and 120),
 kind text not null check(kind in ('CIRCLE','POLYGON')),
 center_lat double precision check(center_lat between -90 and 90),
 center_lng double precision check(center_lng between -180 and 180),
 radius_meters integer check(radius_meters between 10 and 50000),
 polygon_geojson jsonb,
 wifi_bssids text[] not null default '{}' check(cardinality(wifi_bssids)<=50),
 ip_cidrs cidr[] not null default '{}' check(cardinality(ip_cidrs)<=50),
 active boolean not null default true,
 check(branch_id is not null or project_id is not null),
 check((kind='CIRCLE' and center_lat is not null and center_lng is not null and radius_meters is not null and polygon_geojson is null)
    or (kind='POLYGON' and polygon_geojson is not null and jsonb_typeof(polygon_geojson->'coordinates')='array' and polygon_geojson->>'type'='Polygon')),
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id) on delete cascade,
 foreign key(organization_id,project_id) references public.tt_projects(organization_id,id) on delete cascade
);
create index tt_geofences_branch_idx on public.tt_geofences(organization_id,branch_id) where active;

create table public.tt_holiday_calendars (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 region_code text not null check(region_code ~ '^[A-Z]{2}(-[A-Z0-9]{1,3})?$'),
 name text not null check(length(name) between 2 and 120),
 unique(organization_id,id), unique(organization_id,name)
);
create table public.tt_holidays (
 calendar_id uuid not null references public.tt_holiday_calendars(id) on delete cascade,
 holiday_date date not null,
 name text not null check(length(name) between 2 and 120),
 is_mandatory_rest boolean not null default true, -- LFT art. 74: descanso obligatorio
 primary key(calendar_id,holiday_date)
);

-- ======================================================================
-- Motor de políticas (JSONB tipado por grupo; la forma se valida en lib/time-tracking/policy.ts#validatePolicy
-- antes de escribir y aquí se garantiza que cada grupo sea un objeto).
-- ======================================================================
create table public.tt_attendance_policies (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 2 and 120),
 base_preset text check(base_preset in ('MX_LFT','US_FLSA','EU_WTD')),
 holiday_calendar_id uuid,
 work_schedule_rules jsonb not null default '{}' check(jsonb_typeof(work_schedule_rules)='object'),
 punch_window_rules jsonb not null default '{}' check(jsonb_typeof(punch_window_rules)='object'),
 grace_period_rules jsonb not null default '{}' check(jsonb_typeof(grace_period_rules)='object'),
 rounding_rules jsonb not null default '{}' check(jsonb_typeof(rounding_rules)='object'),
 break_meal_rules jsonb not null default '{}' check(jsonb_typeof(break_meal_rules)='object'),
 overtime_rules jsonb not null default '{}' check(jsonb_typeof(overtime_rules)='object'),
 shift_differential_rules jsonb not null default '{}' check(jsonb_typeof(shift_differential_rules)='object'),
 comp_time_bank_rules jsonb not null default '{}' check(jsonb_typeof(comp_time_bank_rules)='object'),
 exception_rules jsonb not null default '{}' check(jsonb_typeof(exception_rules)='object'),
 verification_rules jsonb not null default '{}' check(jsonb_typeof(verification_rules)='object'),
 rest_period_rules jsonb not null default '{}' check(jsonb_typeof(rest_period_rules)='object'),
 version integer not null default 1,
 active boolean not null default true,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(pg_column_size(work_schedule_rules)+pg_column_size(break_meal_rules)+pg_column_size(overtime_rules)<65536),
 unique(organization_id,id), unique(organization_id,name),
 foreign key(organization_id,holiday_calendar_id) references public.tt_holiday_calendars(organization_id,id)
);
create table public.tt_policy_assignments (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 policy_id uuid not null,
 level public.tt_policy_level not null,
 branch_id uuid, department_id uuid, union_id uuid, employee_id uuid,
 priority smallint not null default 0,
 effective_from date not null default current_date,
 effective_to date check(effective_to is null or effective_to>=effective_from),
 created_at timestamptz not null default now(),
 -- Exactamente el destino que corresponde al nivel (polimorfismo controlado).
 check((level='ORGANIZATION' and num_nonnulls(branch_id,department_id,union_id,employee_id)=0)
    or (level='BRANCH' and branch_id is not null and num_nonnulls(department_id,union_id,employee_id)=0)
    or (level='DEPARTMENT' and department_id is not null and num_nonnulls(branch_id,union_id,employee_id)=0)
    or (level='UNION' and union_id is not null and num_nonnulls(branch_id,department_id,employee_id)=0)
    or (level='EMPLOYEE' and employee_id is not null and num_nonnulls(branch_id,department_id,union_id)=0)),
 foreign key(organization_id,policy_id) references public.tt_attendance_policies(organization_id,id) on delete cascade,
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id) on delete cascade,
 foreign key(organization_id,department_id) references public.tt_departments(organization_id,id) on delete cascade,
 foreign key(organization_id,union_id) references public.tt_unions(organization_id,id) on delete cascade,
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id) on delete cascade
);
create index tt_policy_assign_org_idx on public.tt_policy_assignments(organization_id,level);
create index tt_policy_assign_emp_idx on public.tt_policy_assignments(employee_id) where employee_id is not null;

-- ======================================================================
-- Planificación de turnos y cobertura
-- ======================================================================
create table public.tt_shifts_scheduled (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 employee_id uuid not null,
 branch_id uuid,
 role text check(length(role)<=60),
 start_utc timestamptz not null, end_utc timestamptz not null,
 expected_break_minutes smallint not null default 0 check(expected_break_minutes between 0 and 240),
 is_critical boolean not null default false,
 status text not null default 'SCHEDULED' check(status in ('SCHEDULED','CANCELLED','OPEN_FOR_COVERAGE','COVERED')),
 source_open_shift_id uuid,
 created_at timestamptz not null default now(),
 check(end_utc>start_utc and end_utc-start_utc<=interval '24 hours'),
 unique(organization_id,id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id) on delete cascade,
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id)
);
create index tt_shifts_emp_time_idx on public.tt_shifts_scheduled(employee_id,start_utc);
create index tt_shifts_critical_idx on public.tt_shifts_scheduled(start_utc) where is_critical and status='SCHEDULED';

-- Sin traslapes por empleado (sin depender de btree_gist).
create function codezero_private.tt_no_shift_overlap() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status in ('SCHEDULED','COVERED') and exists(select 1 from public.tt_shifts_scheduled s where s.employee_id=new.employee_id and s.id<>new.id
   and s.status in ('SCHEDULED','COVERED') and s.start_utc<new.end_utc and s.end_utc>new.start_utc) then
  raise exception 'SHIFT_OVERLAP' using errcode='23P01';
 end if;
 return new;
end $$;
create trigger tt_shifts_no_overlap before insert or update of start_utc,end_utc,status,employee_id on public.tt_shifts_scheduled
 for each row execute function codezero_private.tt_no_shift_overlap();

create table public.tt_open_shifts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 origin_shift_id uuid,
 branch_id uuid, role text check(length(role)<=60),
 start_utc timestamptz not null, end_utc timestamptz not null,
 expected_break_minutes smallint not null default 0 check(expected_break_minutes between 0 and 240),
 reason text not null check(reason in ('NO_SHOW','ABSENCE','MANUAL')),
 status text not null default 'OPEN' check(status in ('OPEN','AWARDED','CANCELLED','EXPIRED')),
 awarded_employee_id uuid, offer_expires_at timestamptz,
 created_by uuid references auth.users(id), created_by_system boolean not null default false,
 created_at timestamptz not null default now(),
 check(end_utc>start_utc),
 unique(organization_id,id),
 foreign key(organization_id,origin_shift_id) references public.tt_shifts_scheduled(organization_id,id) on delete set null (origin_shift_id),
 foreign key(organization_id,awarded_employee_id) references public.tt_employees(organization_id,id)
);
-- Idempotencia del worker: un turno de origen no se abre dos veces.
create unique index tt_open_shifts_origin_uq on public.tt_open_shifts(origin_shift_id) where origin_shift_id is not null and status in ('OPEN','AWARDED');
create table public.tt_open_shift_bids (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 open_shift_id uuid not null,
 employee_id uuid not null,
 status text not null default 'OFFERED' check(status in ('OFFERED','APPLIED','AWARDED','DECLINED','WITHDRAWN','INELIGIBLE')),
 projected_overtime_minutes integer not null default 0 check(projected_overtime_minutes>=0),
 rank smallint,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(open_shift_id,employee_id),
 foreign key(organization_id,open_shift_id) references public.tt_open_shifts(organization_id,id) on delete cascade,
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id) on delete cascade
);

-- ======================================================================
-- Periodos de nómina
-- ======================================================================
create table public.tt_payroll_periods (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 branch_id uuid,
 starts_on date not null, ends_on date not null, pay_date date,
 status public.tt_period_status not null default 'OPEN',
 locked_at timestamptz, locked_by uuid references auth.users(id), lock_override_reason text check(length(lock_override_reason)<=500),
 export_sha256 text check(export_sha256 ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default now(),
 check(ends_on>=starts_on and ends_on-starts_on<=31),
 check(status not in ('LOCKED','EXPORTED') or locked_at is not null),
 unique(organization_id,id),
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id)
);
create unique index tt_periods_uq on public.tt_payroll_periods(organization_id,coalesce(branch_id,'00000000-0000-0000-0000-000000000000'::uuid),starts_on);

-- ======================================================================
-- Captura e inmutabilidad
-- ======================================================================
create table public.tt_work_sessions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 employee_id uuid not null,
 scheduled_shift_id uuid,
 period_id uuid,
 state public.tt_session_state not null default 'OUT_OF_SHIFT',
 work_date_local date,
 clock_in_utc timestamptz, clock_out_utc timestamptz,
 current_segment_start_utc timestamptz, current_break_code text, current_project_id uuid,
 meal_codes_taken text[] not null default '{}',
 last_punch_at_utc timestamptz,
 requires_review boolean not null default false,
 hr_review_blocked boolean not null default false, -- atestación con alerta: no se aprueba sin revisión
 revision integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(clock_out_utc is null or clock_in_utc is null or clock_out_utc>=clock_in_utc),
 unique(organization_id,id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id) on delete cascade,
 foreign key(organization_id,scheduled_shift_id) references public.tt_shifts_scheduled(organization_id,id) on delete set null (scheduled_shift_id),
 foreign key(organization_id,period_id) references public.tt_payroll_periods(organization_id,id)
);
-- Una sola sesión abierta por empleado (protege contra marcas concurrentes).
create unique index tt_sessions_one_open_uq on public.tt_work_sessions(employee_id) where state in ('WORKING','ON_BREAK','ON_MEAL');
create index tt_sessions_emp_date_idx on public.tt_work_sessions(employee_id,clock_in_utc desc);
create index tt_sessions_period_idx on public.tt_work_sessions(period_id);

create table public.tt_time_punches_raw (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 employee_id uuid not null,
 work_session_id uuid,
 client_punch_id text not null check(client_punch_id ~ '^[A-Za-z0-9_-]{8,80}$'),
 punch_type public.tt_punch_type not null,
 break_kind public.tt_break_kind, break_code text check(break_code ~ '^[A-Z0-9_]{2,30}$'),
 recorded_at_utc timestamptz not null,  -- reloj del dispositivo
 received_at_utc timestamptz not null default now(), -- reloj del servidor
 true_time_estimate_utc timestamptz, -- reconstruida con uptime monotónico
 timezone_offset_minutes smallint not null check(timezone_offset_minutes between -840 and 840),
 iana_timezone text not null check(length(iana_timezone) between 3 and 64),
 latitude double precision check(latitude between -90 and 90),
 longitude double precision check(longitude between -180 and 180),
 accuracy_meters real check(accuracy_meters>=0),
 wifi_bssid text check(wifi_bssid ~* '^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$'),
 ip_address inet,
 is_offline_sync boolean not null default false,
 monotonic_uptime_ms bigint check(monotonic_uptime_ms>=0),
 device_boot_id text check(length(device_boot_id)<=80),
 device_id text check(length(device_id)<=120),
 device_signature_hash text check(device_signature_hash ~ '^[0-9a-f]{64}$'),
 payload_sha256 text not null check(payload_sha256 ~ '^[0-9a-f]{64}$'),
 signature_matches boolean,
 is_mock_location boolean not null default false,
 is_jailbroken boolean not null default false,
 biometric_ref text check(length(biometric_ref)<=500), -- URL/clave del objeto de foto o vector (bucket privado)
 liveness_score numeric(4,3) check(liveness_score between 0 and 1),
 biometric_match boolean,
 attestation_responses_json jsonb check(attestation_responses_json is null or (jsonb_typeof(attestation_responses_json)='object' and pg_column_size(attestation_responses_json)<8192)),
 project_id uuid, task_id uuid, cost_center_id uuid, is_billable boolean,
 verdict text not null check(verdict in ('ACCEPTED','REJECTED')),
 reject_code text check(length(reject_code)<=60),
 flags public.tt_exception_type[] not null default '{}',
 source text not null default 'DEVICE' check(source in ('DEVICE','KIOSK','CORRECTION','SYSTEM_AUTO_CLOSE')),
 correction_request_id uuid,
 check(punch_type<>'BREAK_START' or verdict='REJECTED' or break_kind is not null),
 check((verdict='REJECTED')=(reject_code is not null)),
 unique(employee_id,client_punch_id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,work_session_id) references public.tt_work_sessions(organization_id,id),
 foreign key(organization_id,project_id) references public.tt_projects(organization_id,id),
 foreign key(organization_id,task_id) references public.tt_tasks(organization_id,id),
 foreign key(organization_id,cost_center_id) references public.tt_cost_centers(organization_id,id)
);
create index tt_punches_session_idx on public.tt_time_punches_raw(work_session_id,recorded_at_utc) where verdict='ACCEPTED';
create index tt_punches_emp_time_idx on public.tt_time_punches_raw(employee_id,recorded_at_utc desc);
create index tt_punches_flags_idx on public.tt_time_punches_raw using gin(flags) where cardinality(flags)>0;

create table public.tt_punch_audit_logs (
 id bigint generated always as identity primary key,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 entity text not null check(entity in ('PUNCH','SESSION','TIMECARD','EXCEPTION','PERIOD','CORRECTION','POLICY','OPEN_SHIFT','SIGNOFF')),
 entity_id uuid not null,
 action text not null check(length(action) between 2 and 60),
 actor_id uuid references auth.users(id), -- null = sistema
 previous_value_json jsonb, new_value_json jsonb,
 reason_code text check(length(reason_code)<=60), comment text check(length(comment)<=2000),
 created_at_utc timestamptz not null default now()
);
create index tt_audit_entity_idx on public.tt_punch_audit_logs(entity,entity_id,created_at_utc);
create index tt_audit_org_idx on public.tt_punch_audit_logs(organization_id,created_at_utc desc);

-- Append-only real: ni service_role puede reescribir la historia (solo un superusuario deshabilitando el trigger).
create function codezero_private.tt_append_only() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'APPEND_ONLY:%', tg_table_name using errcode='42501'; end $$;
create trigger tt_punches_append_only before update or delete on public.tt_time_punches_raw for each row execute function codezero_private.tt_append_only();
create trigger tt_audit_append_only before update or delete on public.tt_punch_audit_logs for each row execute function codezero_private.tt_append_only();
create trigger tt_punches_no_truncate before truncate on public.tt_time_punches_raw for each statement execute function codezero_private.tt_append_only();
create trigger tt_audit_no_truncate before truncate on public.tt_punch_audit_logs for each statement execute function codezero_private.tt_append_only();

-- ======================================================================
-- Resultados del motor
-- ======================================================================
create table public.tt_calculated_timecards (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 employee_id uuid not null,
 work_session_id uuid not null unique,
 period_id uuid,
 work_date_local date not null,
 day_type text not null check(day_type in ('DAY','NIGHT','MIXED')),
 effective_start_utc timestamptz, effective_end_utc timestamptz,
 worked_minutes integer not null check(worked_minutes>=0),
 regular_minutes integer not null check(regular_minutes>=0),
 overtime_minutes integer not null check(overtime_minutes>=0),
 comp_time_accrued_minutes integer not null default 0 check(comp_time_accrued_minutes>=0),
 total_amount_cents bigint, currency char(3) not null check(currency ~ '^[A-Z]{3}$'),
 status text not null default 'CALCULATED' check(status in ('CALCULATED','NEEDS_REVIEW','APPROVED')),
 policy_snapshot jsonb not null check(jsonb_typeof(policy_snapshot)='object'),
 engine_version text not null,
 trace jsonb not null default '[]',
 revision integer not null default 1,
 calculated_at timestamptz not null default now(),
 approved_by uuid references auth.users(id), approved_at timestamptz,
 unique(organization_id,id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,work_session_id) references public.tt_work_sessions(organization_id,id),
 foreign key(organization_id,period_id) references public.tt_payroll_periods(organization_id,id)
);
create index tt_timecards_period_idx on public.tt_calculated_timecards(period_id,employee_id);
create index tt_timecards_emp_date_idx on public.tt_calculated_timecards(employee_id,work_date_local);

create table public.tt_timecard_pay_buckets (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 timecard_id uuid not null,
 bucket public.tt_pay_bucket not null,
 minutes integer not null check(minutes>=0),
 multiplier numeric(6,3) not null,
 amount_cents bigint,
 project_id uuid,
 foreign key(organization_id,timecard_id) references public.tt_calculated_timecards(organization_id,id) on delete cascade
);
create index tt_buckets_timecard_idx on public.tt_timecard_pay_buckets(timecard_id);

create table public.tt_project_time_allocations (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 timecard_id uuid not null,
 project_id uuid, task_id uuid, cost_center_id uuid,
 is_billable boolean not null default false,
 minutes integer not null check(minutes>0),
 hourly_rate_cents bigint check(hourly_rate_cents>=0),
 amount_cents bigint,
 foreign key(organization_id,timecard_id) references public.tt_calculated_timecards(organization_id,id) on delete cascade,
 foreign key(organization_id,project_id) references public.tt_projects(organization_id,id),
 foreign key(organization_id,task_id) references public.tt_tasks(organization_id,id),
 foreign key(organization_id,cost_center_id) references public.tt_cost_centers(organization_id,id)
);
create index tt_alloc_project_idx on public.tt_project_time_allocations(organization_id,project_id);

create table public.tt_attendance_exceptions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 employee_id uuid not null,
 work_session_id uuid,
 timecard_id uuid,
 exception_type public.tt_exception_type not null,
 severity public.tt_severity not null,
 occurred_at_utc timestamptz not null,
 detail jsonb not null default '{}' check(jsonb_typeof(detail)='object' and pg_column_size(detail)<8192),
 blocks_auto_approval boolean not null default false,
 resolution public.tt_resolution_status not null default 'PENDING',
 resolved_by uuid references auth.users(id), resolved_at timestamptz, resolution_comment text check(length(resolution_comment)<=2000),
 created_at timestamptz not null default now(),
 check((resolution='PENDING')=(resolved_at is null)),
 unique(organization_id,id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,work_session_id) references public.tt_work_sessions(organization_id,id),
 foreign key(organization_id,timecard_id) references public.tt_calculated_timecards(organization_id,id) on delete set null (timecard_id)
);
-- Recalcular la misma sesión no duplica anomalías.
alter table public.tt_attendance_exceptions add constraint tt_exceptions_dedupe_uq unique(work_session_id,exception_type,occurred_at_utc);
create index tt_exceptions_pending_idx on public.tt_attendance_exceptions(organization_id,occurred_at_utc) where resolution='PENDING';
create index tt_exceptions_emp_idx on public.tt_attendance_exceptions(employee_id,occurred_at_utc desc);

create table public.tt_correction_requests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 employee_id uuid not null,
 work_session_id uuid,
 requested_type public.tt_punch_type not null,
 requested_break_kind public.tt_break_kind,
 requested_at_utc timestamptz not null,
 reason_code text not null check(reason_code in ('FORGOT_PUNCH','DEVICE_FAILURE','NO_CONNECTIVITY','WRONG_PROJECT','OTHER')),
 comment text check(length(comment)<=1000),
 status text not null default 'PENDING' check(status in ('PENDING','APPROVED','REJECTED','CANCELLED')),
 requested_by uuid not null references auth.users(id),
 reviewed_by uuid references auth.users(id), reviewed_at timestamptz, review_comment text check(length(review_comment)<=1000),
 created_punch_id uuid references public.tt_time_punches_raw(id),
 created_at timestamptz not null default now(),
 check(requested_type<>'BREAK_START' or requested_break_kind is not null),
 unique(organization_id,id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,work_session_id) references public.tt_work_sessions(organization_id,id)
);
create index tt_corrections_emp_month_idx on public.tt_correction_requests(employee_id,created_at);
create index tt_corrections_pending_idx on public.tt_correction_requests(organization_id) where status='PENDING';

create table public.tt_employee_period_signoffs (
 period_id uuid not null,
 employee_id uuid not null,
 organization_id uuid not null,
 employee_signed_at timestamptz,
 employee_signature_sha256 text check(employee_signature_sha256 ~ '^[0-9a-f]{64}$'), -- hash del resumen firmado
 supervisor_id uuid references auth.users(id), supervisor_approved_at timestamptz,
 status text not null default 'PENDING' check(status in ('PENDING','EMPLOYEE_SIGNED','SUPERVISOR_APPROVED','DISPUTED')),
 dispute_comment text check(length(dispute_comment)<=2000),
 primary key(period_id,employee_id),
 foreign key(organization_id,period_id) references public.tt_payroll_periods(organization_id,id) on delete cascade,
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id)
);
create table public.tt_retroactive_adjustments (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 original_period_id uuid not null,
 target_period_id uuid,
 employee_id uuid not null,
 timecard_id uuid,
 bucket public.tt_pay_bucket not null,
 delta_minutes integer not null check(delta_minutes<>0),
 delta_amount_cents bigint,
 reason text not null check(length(reason) between 3 and 1000),
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 exported boolean not null default false,
 foreign key(organization_id,original_period_id) references public.tt_payroll_periods(organization_id,id),
 foreign key(organization_id,target_period_id) references public.tt_payroll_periods(organization_id,id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,timecard_id) references public.tt_calculated_timecards(organization_id,id)
);
create index tt_retro_target_idx on public.tt_retroactive_adjustments(target_period_id) where not exported;

create table public.tt_comp_time_ledger (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 employee_id uuid not null,
 timecard_id uuid,
 delta_minutes integer not null check(delta_minutes<>0),
 reason text not null check(reason in ('ACCRUAL','USAGE','EXPIRY_PAYOUT','EXPIRY_FORFEIT','ADJUSTMENT')),
 expires_on date,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,timecard_id) references public.tt_calculated_timecards(organization_id,id)
);
create unique index tt_comp_accrual_uq on public.tt_comp_time_ledger(timecard_id) where reason='ACCRUAL';
create index tt_comp_emp_idx on public.tt_comp_time_ledger(employee_id,created_at);

create table public.tt_hr_tickets (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 employee_id uuid not null,
 work_session_id uuid,
 priority text not null check(priority in ('HIGH','URGENT')),
 category text not null check(category in ('ATTESTATION','FRAUD_SIGNAL','REST_PERIOD','OTHER')),
 reasons text[] not null default '{}',
 detail jsonb not null default '{}' check(jsonb_typeof(detail)='object' and pg_column_size(detail)<8192),
 status text not null default 'OPEN' check(status in ('OPEN','IN_PROGRESS','RESOLVED')),
 resolved_by uuid references auth.users(id), resolved_at timestamptz,
 created_at timestamptz not null default now(),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,work_session_id) references public.tt_work_sessions(organization_id,id)
);
alter table public.tt_hr_tickets add constraint tt_hr_ticket_session_uq unique(work_session_id,category);
create index tt_hr_open_idx on public.tt_hr_tickets(organization_id,priority) where status<>'RESOLVED';

create table public.tt_payroll_exports (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 period_id uuid not null,
 format text not null check(format in ('garciloga.time-tracking.payroll.v1')),
 payload jsonb not null,
 csv text not null,
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 foreign key(organization_id,period_id) references public.tt_payroll_periods(organization_id,id)
);
create trigger tt_exports_append_only before update or delete on public.tt_payroll_exports for each row execute function codezero_private.tt_append_only();

-- ======================================================================
-- Congelamiento: nada que alimente nómina cambia en un periodo LOCKED/EXPORTED.
-- Las ediciones posteriores generan tt_retroactive_adjustments hacia el siguiente periodo abierto.
-- ======================================================================
create function codezero_private.tt_guard_locked_period() returns trigger language plpgsql set search_path='' as $$
declare pids uuid[]; tc uuid;
begin
 -- En DELETE, NEW es nulo; en INSERT, OLD es nulo: se leen por separado según la operación.
 if tg_table_name in ('tt_timecard_pay_buckets','tt_project_time_allocations') then
  tc:=case when tg_op='DELETE' then old.timecard_id else new.timecard_id end;
  select array[t.period_id] into pids from public.tt_calculated_timecards t where t.id=tc;
 elsif tg_op='INSERT' then pids:=array[new.period_id];
 elsif tg_op='DELETE' then pids:=array[old.period_id];
 else pids:=array[old.period_id,new.period_id];
 end if;
 if exists(select 1 from public.tt_payroll_periods p where p.id=any(pids) and p.status in ('LOCKED','EXPORTED')) then
  raise exception 'PERIOD_LOCKED' using errcode='42501';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger tt_timecards_period_guard before insert or update or delete on public.tt_calculated_timecards for each row execute function codezero_private.tt_guard_locked_period();
create trigger tt_buckets_period_guard before insert or update or delete on public.tt_timecard_pay_buckets for each row execute function codezero_private.tt_guard_locked_period();
create trigger tt_alloc_period_guard before insert or update or delete on public.tt_project_time_allocations for each row execute function codezero_private.tt_guard_locked_period();

create function codezero_private.tt_touch() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at:=now(); if tg_table_name='tt_attendance_policies' then new.version:=old.version+1; end if; return new; end $$;
create trigger tt_policies_touch before update on public.tt_attendance_policies for each row execute function codezero_private.tt_touch();
create trigger tt_sessions_touch before update on public.tt_work_sessions for each row execute function codezero_private.tt_touch();

-- ======================================================================
-- Autorización
-- ======================================================================
create function codezero_private.tt_role(p_org uuid,p_user uuid) returns text language sql stable security definer set search_path='' as $$
 select case when not codezero_private.org_module_access(p_org,p_user,'time_tracking') then null
  else (select m.role from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_user and m.active) end
$$;
create function codezero_private.tt_is_manager(p_org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(codezero_private.tt_role(p_org,(select auth.uid())) in ('owner','admin','manager','supervisor'),false)
$$;
create function codezero_private.tt_is_admin(p_org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(codezero_private.tt_role(p_org,(select auth.uid())) in ('owner','admin'),false)
$$;
create function codezero_private.tt_is_member(p_org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.tt_role(p_org,(select auth.uid())) is not null
$$;
create function codezero_private.tt_is_self(p_org uuid,p_employee uuid) returns boolean language sql stable security definer set search_path='' as $$
 select codezero_private.tt_is_member(p_org) and exists(select 1 from public.tt_employees e where e.id=p_employee and e.organization_id=p_org and e.user_id=(select auth.uid()) and e.active)
$$;
revoke all on function codezero_private.tt_role(uuid,uuid),codezero_private.tt_is_manager(uuid),codezero_private.tt_is_admin(uuid),codezero_private.tt_is_member(uuid),codezero_private.tt_is_self(uuid,uuid) from public,anon;
grant execute on function codezero_private.tt_role(uuid,uuid),codezero_private.tt_is_manager(uuid),codezero_private.tt_is_admin(uuid),codezero_private.tt_is_member(uuid),codezero_private.tt_is_self(uuid,uuid) to authenticated,service_role;

-- Contexto del usuario autenticado para la API (no permite consultar a terceros).
create function public.tt_my_context(p_org uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'role', codezero_private.tt_role(p_org,(select auth.uid())),
  'employee_id', (select e.id from public.tt_employees e where e.organization_id=p_org and e.user_id=(select auth.uid()) and e.active and codezero_private.tt_is_member(p_org)))
$$;
revoke all on function public.tt_my_context(uuid) from public,anon;
grant execute on function public.tt_my_context(uuid) to authenticated;

-- ======================================================================
-- RLS
-- ======================================================================
do $$
declare t text;
begin
 foreach t in array array['tt_organization_settings','tt_branches','tt_departments','tt_unions','tt_cost_centers','tt_projects','tt_tasks','tt_employees','tt_geofences',
   'tt_holiday_calendars','tt_holidays','tt_attendance_policies','tt_policy_assignments','tt_shifts_scheduled','tt_open_shifts','tt_open_shift_bids','tt_payroll_periods',
   'tt_work_sessions','tt_time_punches_raw','tt_punch_audit_logs','tt_calculated_timecards','tt_timecard_pay_buckets','tt_project_time_allocations','tt_attendance_exceptions',
   'tt_correction_requests','tt_employee_period_signoffs','tt_retroactive_adjustments','tt_comp_time_ledger','tt_hr_tickets','tt_payroll_exports'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon',t);
  execute format('revoke insert,update,delete,truncate on public.%I from authenticated',t);
 end loop;
end $$;

-- Catálogos de la organización: lectura para miembros con el módulo; escritura solo administradores.
do $$
declare t text;
begin
 foreach t in array array['tt_organization_settings','tt_branches','tt_departments','tt_unions','tt_cost_centers','tt_projects','tt_tasks','tt_geofences','tt_holiday_calendars','tt_attendance_policies','tt_policy_assignments'] loop
  execute format('create policy %I on public.%I for select to authenticated using(codezero_private.tt_is_member(organization_id))',t||'_read',t);
  execute format('create policy %I on public.%I for all to authenticated using(codezero_private.tt_is_admin(organization_id)) with check(codezero_private.tt_is_admin(organization_id))',t||'_admin_write',t);
  execute format('grant insert,update,delete on public.%I to authenticated',t);
 end loop;
end $$;
create policy tt_holidays_read on public.tt_holidays for select to authenticated using(exists(select 1 from public.tt_holiday_calendars c where c.id=calendar_id and codezero_private.tt_is_member(c.organization_id)));
create policy tt_holidays_admin_write on public.tt_holidays for all to authenticated
 using(exists(select 1 from public.tt_holiday_calendars c where c.id=calendar_id and codezero_private.tt_is_admin(c.organization_id)))
 with check(exists(select 1 from public.tt_holiday_calendars c where c.id=calendar_id and codezero_private.tt_is_admin(c.organization_id)));
grant insert,update,delete on public.tt_holidays to authenticated;

-- Empleados: supervisores ven a todos; el empleado se ve a sí mismo; administradores escriben.
create policy tt_employees_read on public.tt_employees for select to authenticated using(codezero_private.tt_is_manager(organization_id) or (user_id=(select auth.uid()) and codezero_private.tt_is_member(organization_id)));
create policy tt_employees_admin_write on public.tt_employees for all to authenticated using(codezero_private.tt_is_admin(organization_id)) with check(codezero_private.tt_is_admin(organization_id));
grant insert,update,delete on public.tt_employees to authenticated;
create policy tt_shifts_manager_write on public.tt_shifts_scheduled for all to authenticated using(codezero_private.tt_is_manager(organization_id)) with check(codezero_private.tt_is_manager(organization_id));
grant insert,update,delete on public.tt_shifts_scheduled to authenticated;
create policy tt_periods_read on public.tt_payroll_periods for select to authenticated using(codezero_private.tt_is_member(organization_id));
-- Los administradores crean periodos abiertos; el cambio de estado solo ocurre en tt_lock_payroll_period.
create policy tt_periods_admin_create on public.tt_payroll_periods for insert to authenticated with check(codezero_private.tt_is_admin(organization_id) and status='OPEN' and locked_at is null);
grant insert on public.tt_payroll_periods to authenticated;
create policy tt_open_shifts_read on public.tt_open_shifts for select to authenticated using(codezero_private.tt_is_manager(organization_id) or (status='OPEN' and codezero_private.tt_is_member(organization_id)));

-- Datos por empleado: supervisor o el propio empleado (solo lectura).
do $$
declare t text;
begin
 foreach t in array array['tt_shifts_scheduled','tt_open_shift_bids','tt_work_sessions','tt_time_punches_raw','tt_calculated_timecards','tt_attendance_exceptions',
   'tt_correction_requests','tt_employee_period_signoffs','tt_retroactive_adjustments','tt_comp_time_ledger'] loop
  execute format('create policy %I on public.%I for select to authenticated using(codezero_private.tt_is_manager(organization_id) or codezero_private.tt_is_self(organization_id,employee_id))',t||'_read',t);
 end loop;
end $$;
create policy tt_buckets_read on public.tt_timecard_pay_buckets for select to authenticated using(codezero_private.tt_is_manager(organization_id)
 or exists(select 1 from public.tt_calculated_timecards t where t.id=timecard_id and codezero_private.tt_is_self(t.organization_id,t.employee_id)));
create policy tt_alloc_read on public.tt_project_time_allocations for select to authenticated using(codezero_private.tt_is_manager(organization_id));
-- Bitácora, tickets de RR. HH. y exportaciones: solo administradores.
create policy tt_audit_read on public.tt_punch_audit_logs for select to authenticated using(codezero_private.tt_is_admin(organization_id));
create policy tt_hr_read on public.tt_hr_tickets for select to authenticated using(codezero_private.tt_is_admin(organization_id));
create policy tt_exports_read on public.tt_payroll_exports for select to authenticated using(codezero_private.tt_is_admin(organization_id));

-- ======================================================================
-- Cierre de periodo (llamado por el backend tras verificar que el actor es administrador)
-- ======================================================================
create function public.tt_lock_payroll_period(p_period uuid,p_actor uuid,p_override_reason text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare per public.tt_payroll_periods; pending int; unsigned int; blocked int;
begin
 select * into per from public.tt_payroll_periods where id=p_period for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if per.status in ('LOCKED','EXPORTED') then raise exception 'ALREADY_LOCKED'; end if;
 if p_override_reason is not null and length(btrim(p_override_reason))<10 then raise exception 'OVERRIDE_REASON_TOO_SHORT'; end if;
 select count(*) into pending from public.tt_attendance_exceptions x join public.tt_work_sessions s on s.id=x.work_session_id
  where s.period_id=p_period and x.resolution='PENDING';
 select count(*) into blocked from public.tt_work_sessions s where s.period_id=p_period and (s.state in ('WORKING','ON_BREAK','ON_MEAL') or s.hr_review_blocked);
 select count(distinct t.employee_id) into unsigned from public.tt_calculated_timecards t
  where t.period_id=p_period and not exists(select 1 from public.tt_employee_period_signoffs g where g.period_id=p_period and g.employee_id=t.employee_id and g.status='SUPERVISOR_APPROVED');
 -- Las sesiones abiertas o bloqueadas por RR. HH. nunca se pueden sobrescribir con un motivo.
 if blocked>0 then raise exception 'BLOCKED_SESSIONS:%',blocked; end if;
 if (pending>0 or unsigned>0) and p_override_reason is null then raise exception 'PENDING_ITEMS:%:%',pending,unsigned; end if;
 update public.tt_payroll_periods set status='LOCKED',locked_at=now(),locked_by=p_actor,lock_override_reason=p_override_reason where id=p_period;
 insert into public.tt_punch_audit_logs(organization_id,entity,entity_id,action,actor_id,previous_value_json,new_value_json,reason_code,comment)
  values(per.organization_id,'PERIOD',p_period,'LOCK',p_actor,to_jsonb(per),jsonb_build_object('status','LOCKED','pending_exceptions',pending,'unsigned_employees',unsigned),
   case when p_override_reason is null then null else 'OVERRIDE' end,p_override_reason);
 return jsonb_build_object('pending_exceptions',pending,'unsigned_employees',unsigned);
end $$;
create function public.tt_mark_period_exported(p_period uuid,p_actor uuid,p_sha256 text) returns void language plpgsql security definer set search_path='' as $$
declare per public.tt_payroll_periods;
begin
 select * into per from public.tt_payroll_periods where id=p_period for update;
 if per.status<>'LOCKED' then raise exception 'NOT_LOCKED'; end if;
 update public.tt_payroll_periods set status='EXPORTED',export_sha256=p_sha256 where id=p_period;
 update public.tt_retroactive_adjustments set exported=true where target_period_id=p_period;
 insert into public.tt_punch_audit_logs(organization_id,entity,entity_id,action,actor_id,new_value_json) values(per.organization_id,'PERIOD',p_period,'EXPORT',p_actor,jsonb_build_object('sha256',p_sha256));
end $$;
revoke all on function public.tt_lock_payroll_period(uuid,uuid,text),public.tt_mark_period_exported(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.tt_lock_payroll_period(uuid,uuid,text),public.tt_mark_period_exported(uuid,uuid,text) to service_role;

-- ======================================================================
-- Catálogo comercial: módulo sin precio aprobado → solo activable por contrato (source='contract').
-- ======================================================================
insert into public.commercial_modules(key,product,kind,flow,seat_based,entitlement_keys,catalog_version) values
 ('time_tracking','company','module','commercial-v1',false,'{time_tracking}','commercial-2026-11-08')
on conflict (key) do nothing;

commit;
