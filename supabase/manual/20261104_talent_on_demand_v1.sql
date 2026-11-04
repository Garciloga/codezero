-- Garciloga Talent · On Demand empresarial (2026-11-04).
-- Aplicar en QA primero. No crea cobros, suscripciones ni candidatos.
begin;
create table if not exists public.talent_od_accounts (
 id uuid primary key default gen_random_uuid(),
 owner_user_id uuid not null unique references auth.users(id),
 company_name text not null check (char_length(company_name) between 2 and 160),
 legal_name text not null default '' check (char_length(legal_name)<=160),
 tax_id text not null default '' check (char_length(tax_id)<=32),
 industry text not null default '' check (char_length(industry)<=120),
 company_size text not null default '' check (char_length(company_size)<=50),
 website text not null default '' check (char_length(website)<=250),
 contact_name text not null check (char_length(contact_name) between 2 and 120),
 contact_role text not null check (char_length(contact_role) between 2 and 100),
 contact_email text not null check (char_length(contact_email) between 3 and 254),
 contact_phone text not null default '' check (char_length(contact_phone)<=40),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.talent_od_requests (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.talent_od_accounts(id) on delete restrict,
 requested_by uuid not null references auth.users(id),
 request_key uuid not null,
 fingerprint text not null check(char_length(fingerprint)=64),
 modality text not null check(modality in ('headhunting','talent_on_demand')),
 position_key text not null check(char_length(position_key) between 1 and 120),
 position_title text not null check(char_length(position_title) between 2 and 160),
 openings integer not null check(openings between 1 and 2),
 confidentiality text not null check(confidentiality in ('public','confidential','strict')),
 salary_min bigint not null check(salary_min>0),
 salary_max bigint not null check(salary_max>=salary_min),
 salary_currency text not null check(salary_currency in ('MXN','USD')),
 brief jsonb not null check(jsonb_typeof(brief)='object'),
 status text not null default 'requested' check(status in (
  'requested','quoted','approved','in_progress','shortlist_ready',
  'hired','completed','rejected','canceled'
 )),
 quote_terms text check(quote_terms is null or char_length(quote_terms) between 20 and 4000),
 quoted_fee_cents bigint check(quoted_fee_cents is null or quoted_fee_cents>0),
 quoted_currency text check(quoted_currency is null or quoted_currency in ('MXN','USD')),
 quoted_fee_model text check(quoted_fee_model is null or quoted_fee_model in ('success','fixed')),
 quote_version integer not null default 0 check(quote_version>=0),
 quoted_at timestamptz,
 accepted_at timestamptz,
 started_at timestamptz,
 deadline_at timestamptz,
 hired_at timestamptz,
 owner_notes text check(owner_notes is null or char_length(owner_notes)<=4000),
 last_changed_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(account_id,request_key),
 check(status not in ('approved','in_progress','shortlist_ready','hired','completed')
       or (accepted_at is not null and quote_version>0)),
 check(accepted_at is null or (quote_terms is not null and quoted_fee_cents is not null)),
 check(
  (started_at is null and deadline_at is null)
  or (started_at is not null and
    ((modality='headhunting' and deadline_at is not null
       and deadline_at=started_at+interval '30 days')
      or (modality='talent_on_demand' and deadline_at is null)))
 )
);
create index if not exists talent_od_requests_customer_recent
 on public.talent_od_requests(account_id,created_at desc);
create index if not exists talent_od_requests_owner_queue
 on public.talent_od_requests(status,created_at desc);

create table if not exists public.talent_od_events (
 id bigint generated always as identity primary key,
 request_id uuid not null references public.talent_od_requests(id) on delete restrict,
 actor_id uuid not null references auth.users(id),
 old_status text,
 new_status text not null,
 quote_version integer not null,
 created_at timestamptz not null default now()
);
create index if not exists talent_od_events_request on public.talent_od_events(request_id,created_at desc);
-- Preferencias de entrevista, únicamente para expedientes aceptados, sin datos de candidatos.
create table if not exists public.talent_od_interview_preferences (
 request_id uuid primary key references public.talent_od_requests(id) on delete restrict,
 account_id uuid not null references public.talent_od_accounts(id) on delete restrict,
 requested_by uuid not null references auth.users(id),
 platform text not null check(platform in ('google_meet','teams','zoom','other')),
 meeting_url text not null default '' check(char_length(meeting_url)<=600),
 time_zone text not null check(char_length(time_zone) between 3 and 90),
 availability text not null check(char_length(btrim(availability)) between 10 and 1200),
 interviewers text not null check(char_length(btrim(interviewers)) between 2 and 500),
 notes text not null default '' check(char_length(notes)<=1500),
 updated_at timestamptz not null default now(),
 check (meeting_url='' or meeting_url like 'https://%')
);
create index if not exists talent_od_interview_preferences_account_idx
 on public.talent_od_interview_preferences(account_id,updated_at desc);
alter table public.talent_od_interview_preferences enable row level security;
revoke all on public.talent_od_interview_preferences from public,anon,authenticated;
grant select,insert,update on public.talent_od_interview_preferences to service_role;


create or replace function public.talent_od_limit_requests() returns trigger
 language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.account_id::text, 90421));
 -- Reintentos de la misma petición alcanzan la restricción UNIQUE sin fallar por cupo.
 if exists(select 1 from public.talent_od_requests
           where account_id=new.account_id and request_key=new.request_key) then
   return new;
 end if;
 if (select count(*) from public.talent_od_requests
     where account_id=new.account_id and status not in ('completed','rejected','canceled')) >= 2 then
   raise exception 'TALENT_OD_MAX_TWO_ACTIVE';
 end if;
 return new;
end $$;
drop trigger if exists talent_od_limit_requests_trigger on public.talent_od_requests;
create trigger talent_od_limit_requests_trigger before insert on public.talent_od_requests
 for each row execute function public.talent_od_limit_requests();

create or replace function public.talent_od_audit_request() returns trigger
 language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
   insert into public.talent_od_events(request_id,actor_id,old_status,new_status,quote_version)
   values(new.id,coalesce(new.last_changed_by,new.requested_by),null,new.status,new.quote_version);
 elsif new.status is distinct from old.status
    or new.quote_version is distinct from old.quote_version then
   insert into public.talent_od_events
    (request_id,actor_id,old_status,new_status,quote_version)
   values(new.id,coalesce(new.last_changed_by,new.requested_by),
          old.status,new.status,new.quote_version);
 end if;
 return new;
end $$;
drop trigger if exists talent_od_audit_request_trigger on public.talent_od_requests;
create trigger talent_od_audit_request_trigger after insert or update on public.talent_od_requests
 for each row execute function public.talent_od_audit_request();

create or replace function public.talent_od_events_immutable() returns trigger
 language plpgsql security invoker set search_path='' as $$
begin
 raise exception 'TALENT_OD_AUDIT_IMMUTABLE';
end $$;
drop trigger if exists talent_od_events_immutable_trigger on public.talent_od_events;
create trigger talent_od_events_immutable_trigger before update or delete on public.talent_od_events
 for each row execute function public.talent_od_events_immutable();

alter table public.talent_od_accounts enable row level security;
alter table public.talent_od_requests enable row level security;
alter table public.talent_od_events enable row level security;
revoke all on public.talent_od_accounts,public.talent_od_requests,public.talent_od_events
 from public,anon,authenticated;
revoke all on sequence public.talent_od_events_id_seq from public,anon,authenticated;
grant select,insert,update on public.talent_od_accounts,public.talent_od_requests to service_role;
grant select,insert on public.talent_od_events to service_role;
grant usage,select on sequence public.talent_od_events_id_seq to service_role;
-- Sin políticas para anon/authenticated. El backend verifica sesión, compañía y rol.
commit;