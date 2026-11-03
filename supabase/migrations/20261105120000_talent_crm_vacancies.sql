-- Talent contract v1 · CRM de selección, Vacancy Architect, servicios y RPO (talent-02).
-- Every table is owned by one talent client account (account_id). Child rows reference their parents
-- through composite (account_id, id) foreign keys, so the database itself rejects cross-client links.
-- Global CRM entities (crm_accounts, organizations) are NOT altered: talent_accounts.crm_ref is a soft
-- adapter reference without a foreign key. Server-only access (service_role); RLS on, no client grants.
-- Apply to QA and certify (npm run test:talent:db) before any production schema change.

create table if not exists public.talent_accounts(
 id uuid primary key,
 account_id uuid not null,
 name text not null check(length(name) between 2 and 160),
 status text not null default 'lead' check(status in ('lead','qualified','client','paused','archived')),
 industry text check(length(industry)<=80),
 size_band text check(length(size_band)<=40),
 owner_id uuid not null,
 crm_ref uuid,
 notes text check(length(notes)<=1000),
 version integer not null default 1 check(version>=1),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 updated_by uuid not null,
 check(account_id=id),
 unique(account_id,id)
);
create unique index if not exists talent_accounts_crm_ref_uidx on public.talent_accounts(crm_ref) where crm_ref is not null;
create index if not exists talent_accounts_status_idx on public.talent_accounts(status,updated_at desc);

create table if not exists public.talent_account_members(
 account_id uuid not null references public.talent_accounts(id) on delete cascade,
 user_id uuid not null,
 role text not null default 'recruiter' check(role in ('recruiter')),
 created_at timestamptz not null default now(),
 primary key(account_id,user_id)
);
create index if not exists talent_account_members_user_idx on public.talent_account_members(user_id);

create table if not exists public.talent_diagnoses(
 id uuid primary key,
 account_id uuid not null,
 problem text not null check(length(problem) between 10 and 2000),
 impact text not null check(length(impact) between 5 and 1000),
 urgency smallint not null check(urgency between 1 and 5),
 current_team text check(length(current_team)<=500),
 constraints text check(length(constraints)<=1000),
 version integer not null default 1 check(version>=1),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid not null,
 unique(account_id,id),
 foreign key(account_id) references public.talent_accounts(id) on delete restrict
);

create table if not exists public.talent_service_contracts(
 id uuid primary key,
 account_id uuid not null,
 tier text not null check(tier in ('essential','professional','executive','rpo')),
 exclusive boolean not null default false,
 max_active_vacancies integer not null check(max_active_vacancies between 1 and 50),
 fee_cents bigint not null default 0 check(fee_cents between 0 and 10000000000),
 starts_on date not null, ends_on date,
 status text not null default 'active' check(status in ('active','ended')),
 version integer not null default 1 check(version>=1),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid not null,
 unique(account_id,id),
 check(ends_on is null or ends_on>=starts_on),
 check(tier<>'essential' or (exclusive=false and max_active_vacancies=1)),
 check(tier<>'professional' or max_active_vacancies=3),
 check(tier<>'executive' or (exclusive and max_active_vacancies=2)),
 foreign key(account_id) references public.talent_accounts(id) on delete restrict
);
create unique index if not exists talent_contracts_one_active_tier on public.talent_service_contracts(account_id,tier) where status='active';

create table if not exists public.talent_vacancies(
 id uuid primary key,
 account_id uuid not null,
 diagnosis_id uuid,
 contract_id uuid,
 title text not null check(length(title) between 3 and 120),
 operational_problem text not null check(length(operational_problem) between 10 and 2000),
 seniority text not null check(length(seniority) between 2 and 40),
 location text check(length(location)<=120),
 work_mode text not null check(work_mode in ('onsite','hybrid','remote')),
 status text not null default 'draft' check(status in ('draft','intake_review','approved','sourcing','interviewing','offer','on_hold','filled','cancelled','archived')),
 status_reason text check(length(status_reason)<=300),
 exclusive boolean not null default false,
 budget_min_cents bigint check(budget_min_cents between 0 and 10000000000),
 budget_max_cents bigint check(budget_max_cents between 0 and 10000000000),
 requirements jsonb not null check(jsonb_typeof(requirements)='object'),
 profile jsonb check(profile is null or jsonb_typeof(profile)='object'),
 scorecard jsonb not null default '[]' check(jsonb_typeof(scorecard)='array'),
 pipeline jsonb not null check(jsonb_typeof(pipeline)='array' and jsonb_array_length(pipeline) between 2 and 10),
 opened_at timestamptz, closed_at timestamptz, archived_at timestamptz,
 recruiter_id uuid,
 version integer not null default 1 check(version>=1),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid not null,
 unique(account_id,id),
 check(budget_min_cents is null or budget_max_cents is null or budget_min_cents<=budget_max_cents),
 check((status='archived')=(archived_at is not null)),
 check(status not in ('filled','cancelled','archived') or closed_at is not null),
 foreign key(account_id) references public.talent_accounts(id) on delete restrict,
 foreign key(account_id,diagnosis_id) references public.talent_diagnoses(account_id,id) on delete restrict,
 foreign key(account_id,contract_id) references public.talent_service_contracts(account_id,id) on delete restrict
);
create index if not exists talent_vacancies_account_status_idx on public.talent_vacancies(account_id,status);
create index if not exists talent_vacancies_contract_idx on public.talent_vacancies(account_id,contract_id);
create index if not exists talent_vacancies_diagnosis_idx on public.talent_vacancies(account_id,diagnosis_id);

create table if not exists public.talent_candidates(
 id uuid primary key,
 account_id uuid not null,
 vacancy_id uuid not null,
 display_name text not null check(length(display_name) between 2 and 120),
 stage text not null check(stage ~ '^[a-z][a-z0-9_]{1,31}$'),
 stage_entered_at timestamptz not null,
 status text not null default 'active' check(status in ('active','hired','rejected','withdrawn')),
 version integer not null default 1 check(version>=1),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid not null,
 unique(account_id,id),
 foreign key(account_id,vacancy_id) references public.talent_vacancies(account_id,id) on delete restrict
);
create index if not exists talent_candidates_vacancy_idx on public.talent_candidates(account_id,vacancy_id);

create table if not exists public.talent_work_logs(
 id uuid primary key,
 account_id uuid not null,
 vacancy_id uuid not null,
 kind text not null check(kind in ('intake','sourcing','screening','interview','client_meeting','admin')),
 minutes integer not null check(minutes between 1 and 1440),
 cost_cents bigint not null default 0 check(cost_cents between 0 and 10000000000),
 logged_on date not null,
 version integer not null default 1 check(version>=1),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid not null,
 unique(account_id,id),
 foreign key(account_id,vacancy_id) references public.talent_vacancies(account_id,id) on delete restrict
);
create index if not exists talent_work_logs_vacancy_idx on public.talent_work_logs(account_id,vacancy_id);

create table if not exists public.talent_timeline(
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.talent_accounts(id) on delete restrict,
 entity text not null,
 entity_id uuid not null,
 action text not null,
 actor_id uuid not null,
 at timestamptz not null default now(),
 data jsonb not null default '{}'
);
create index if not exists talent_timeline_account_idx on public.talent_timeline(account_id,at desc);
create index if not exists talent_timeline_entity_idx on public.talent_timeline(account_id,entity_id,at desc);

-- Optimistic versioning, identity immutability and safe archive.
create or replace function public.talent_guard_row() returns trigger language plpgsql set search_path='' as $$
begin
 if new.id<>old.id or new.account_id<>old.account_id or new.created_at<>old.created_at then
  raise exception 'TALENT_IDENTITY_IMMUTABLE';
 end if;
 if new.version<>old.version+1 then raise exception 'VERSION_CONFLICT'; end if;
 new.updated_at:=now();
 return new;
end $$;

create or replace function public.talent_guard_vacancy() returns trigger language plpgsql set search_path='' as $$
declare allowed text[];
begin
 if old.status='archived' then raise exception 'ARCHIVED_IMMUTABLE'; end if;
 if new.status<>old.status then
  allowed:=case old.status
   when 'draft' then array['intake_review','cancelled']
   when 'intake_review' then array['approved','draft','cancelled']
   when 'approved' then array['sourcing','on_hold','cancelled']
   when 'sourcing' then array['interviewing','on_hold','cancelled']
   when 'interviewing' then array['offer','sourcing','on_hold','cancelled']
   when 'offer' then array['filled','interviewing','cancelled']
   when 'on_hold' then array['approved','sourcing','interviewing','cancelled']
   when 'filled' then array['archived']
   when 'cancelled' then array['archived']
   else array[]::text[] end;
  if not (new.status=any(allowed)) then raise exception 'INVALID_TRANSITION'; end if;
 end if;
 return new;
end $$;

-- Timeline written in the same transaction as the change (same derivation as lib/talent/crm/service.ts auditAction).
create or replace function public.talent_audit_row() returns trigger language plpgsql set search_path='' as $$
declare entity text:=tg_argv[0]; o jsonb; n jsonb:=to_jsonb(new); act text; d jsonb; changed text[];
begin
 if tg_op='INSERT' then
  act:=entity||'.created'; d:=jsonb_build_object('status',n->'status');
 else
  o:=to_jsonb(old);
  if (o->'status') is distinct from (n->'status') then
   act:=entity||'.status'; d:=jsonb_build_object('from',o->'status','to',n->'status','reason',n->'status_reason');
  elsif n ? 'stage' and (o->'stage') is distinct from (n->'stage') then
   act:=entity||'.stage'; d:=jsonb_build_object('from',o->'stage','to',n->'stage');
  else
   select coalesce(array_agg(k),array[]::text[]) into changed from unnest(array['status','stage','title','profile','scorecard','pipeline','requirements','budget_min_cents','budget_max_cents','exclusive','contract_id','max_active_vacancies','status_reason']) k
    where n ? k and (o->k) is distinct from (n->k);
   act:=entity||'.updated'; d:=jsonb_build_object('fields',to_jsonb(changed));
  end if;
 end if;
 insert into public.talent_timeline(account_id,entity,entity_id,action,actor_id,data)
 values(new.account_id,entity,new.id,act,new.updated_by,d);
 return new;
end $$;

create or replace function public.talent_timeline_append_only() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'TIMELINE_APPEND_ONLY'; end $$;
-- Talent rows are closed through states (cancelled/archived), never deleted.
create or replace function public.talent_no_delete() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'TALENT_NO_DELETE'; end $$;

do $$ declare t record; begin
 for t in select * from (values
  ('talent_accounts','account'),('talent_diagnoses','diagnosis'),('talent_service_contracts','contract'),
  ('talent_vacancies','vacancy'),('talent_candidates','candidate'),('talent_work_logs','work_log')) as x(tbl,entity)
 loop
  execute format('drop trigger if exists %I on public.%I',t.tbl||'_guard',t.tbl);
  execute format('create trigger %I before update on public.%I for each row execute function public.talent_guard_row()',t.tbl||'_guard',t.tbl);
  execute format('drop trigger if exists %I on public.%I',t.tbl||'_audit',t.tbl);
  execute format('create trigger %I after insert or update on public.%I for each row execute function public.talent_audit_row(%L)',t.tbl||'_audit',t.tbl,t.entity);
  execute format('drop trigger if exists %I on public.%I',t.tbl||'_no_delete',t.tbl);
  execute format('create trigger %I before delete on public.%I for each row execute function public.talent_no_delete()',t.tbl||'_no_delete',t.tbl);
  execute format('alter table public.%I enable row level security',t.tbl);
  execute format('revoke all on table public.%I from public,anon,authenticated',t.tbl);
  execute format('grant select,insert,update on table public.%I to service_role',t.tbl);
 end loop;
end $$;
drop trigger if exists talent_vacancies_state on public.talent_vacancies;
create trigger talent_vacancies_state before update on public.talent_vacancies for each row execute function public.talent_guard_vacancy();
drop trigger if exists talent_timeline_immutable on public.talent_timeline;
create trigger talent_timeline_immutable before update or delete on public.talent_timeline for each row execute function public.talent_timeline_append_only();
alter table public.talent_timeline enable row level security;
revoke all on table public.talent_timeline from public,anon,authenticated;
grant select,insert on table public.talent_timeline to service_role;
alter table public.talent_account_members enable row level security;
revoke all on table public.talent_account_members from public,anon,authenticated;
grant select,insert,delete on table public.talent_account_members to service_role;
revoke all on function public.talent_guard_row(),public.talent_guard_vacancy(),public.talent_audit_row(),public.talent_timeline_append_only(),public.talent_no_delete() from public,anon,authenticated;
