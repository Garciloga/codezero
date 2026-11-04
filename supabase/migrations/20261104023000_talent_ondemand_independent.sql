-- Garciloga Talent · independent On Demand accounts and requests.
-- Separate from paid organizations/entitlements. This migration does not charge anyone.
begin;
create table public.talent_od_accounts (
 id uuid primary key default gen_random_uuid(),
 owner_user_id uuid not null unique references auth.users(id),
 company_name text not null check (char_length(company_name) between 2 and 160),
 legal_name text not null check (char_length(legal_name) between 2 and 180),
 tax_id text not null default '' check (char_length(tax_id)<=30),
 industry text not null default '' check (char_length(industry)<=120),
 company_size text not null default '' check (char_length(company_size)<=40),
 website text not null default '' check (char_length(website)<=250),
 country text not null default 'México' check (char_length(country)<=80),
 city text not null default '' check (char_length(city)<=120),
 contact_name text not null check (char_length(contact_name) between 2 and 140),
 contact_title text not null default '' check (char_length(contact_title)<=120),
 contact_email text not null check (char_length(contact_email) between 5 and 254),
 contact_phone text not null default '' check (char_length(contact_phone)<=40),
 authorized_to_contract boolean not null default false,
 privacy_accepted_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(id, owner_user_id)
);
create table public.talent_od_requests (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null,
 owner_user_id uuid not null,
 request_key uuid not null,
 service text not null check (service in ('headhunting_success','talent_per_use')),
 position_title text not null check (char_length(position_title) between 3 and 160),
 openings integer not null default 1 check (openings between 1 and 2),
 confidentiality text not null check (confidentiality in ('public','confidential','strict')),
 salary_min integer check(salary_min >= 0),
 salary_max integer check(salary_max >= 0),
 salary_currency text not null default 'MXN' check (salary_currency ~ '^[A-Z]{3}$'),
 brief jsonb not null check (jsonb_typeof(brief)='object'),
 status text not null default 'submitted' check(status in ('submitted','reviewing','quoted','accepted','sourcing','shortlist','interviews','hired','closed','canceled')),
 intro_terms_version text not null default 'talent-od-intake-v1',
 submitted_at timestamptz not null default now(),
 accepted_at timestamptz,
 target_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint talent_od_salary_range check(salary_max is null or salary_min is null or salary_max>=salary_min),
 foreign key(account_id,owner_user_id) references public.talent_od_accounts(id,owner_user_id),
 unique(id,owner_user_id),
 unique(owner_user_id,request_key)
);
create index talent_od_requests_owner_idx on public.talent_od_requests(owner_user_id,submitted_at desc);
create table public.talent_od_quotes (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique references public.talent_od_requests(id),
 model text not null check(model in ('success_percentage','fixed_per_use')),
 percentage numeric(5,2) check(percentage between 1 and 40),
 amount_cents bigint check(amount_cents >= 0),
 currency text not null default 'MXN' check(currency ~ '^[A-Z]{3}$'),
 replacement_guarantee_days integer not null default 60 check(replacement_guarantee_days between 0 and 180),
 target_profiles_min integer not null default 3 check(target_profiles_min between 0 and 10),
 target_profiles_max integer not null default 5 check(target_profiles_max between 0 and 10),
 delivery_days integer not null default 30 check(delivery_days between 1 and 180),
 special_terms text not null default '' check(char_length(special_terms)<=3500),
 state text not null default 'offered' check(state in ('offered','accepted','withdrawn')),
 offered_at timestamptz not null default now(),
 accepted_at timestamptz,
 accepted_by uuid references auth.users(id),
 constraint talent_od_quote_model check (
 (model='success_percentage' and percentage is not null and amount_cents is null) or
 (model='fixed_per_use' and amount_cents is not null and percentage is null)
 ),
 constraint talent_od_quote_profile_range check(target_profiles_min <= target_profiles_max)
);
create table public.talent_od_profiles (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_od_requests(id),
 display_code text not null check(char_length(display_code) between 2 and 80),
 professional_summary text not null default '' check(char_length(professional_summary)<=2500),
 competency_summary jsonb not null default '{}'::jsonb check(jsonb_typeof(competency_summary)='object'),
 match_score integer check(match_score between 0 and 100),
 -- A consent reference must be recorded before a profile is exposed to a customer.
 consent_reference text not null check(char_length(consent_reference) between 8 and 180),
 consent_verified_at timestamptz not null,
 shared_at timestamptz not null default now(),
 unique(request_id,display_code),
 unique(request_id,id)
);
create table public.talent_od_feedback (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 profile_id uuid not null,
 owner_user_id uuid not null references auth.users(id),
 decision text not null check(decision in ('interview','advance','decline')),
 note text not null default '' check(char_length(note)<=2000),
 created_at timestamptz not null default now(),
 foreign key(request_id,profile_id) references public.talent_od_profiles(request_id,id),
 foreign key(request_id,owner_user_id) references public.talent_od_requests(id,owner_user_id)
);
create table public.talent_od_events (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_od_requests(id),
 event_type text not null check(char_length(event_type) between 2 and 80),
 detail text not null default '' check(char_length(detail)<=1200),
 visibility text not null default 'client' check(visibility in ('client','internal')),
 actor_id uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create table public.talent_od_placements (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique references public.talent_od_requests(id),
 profile_id uuid not null,
 effective_start date not null,
 verified_by uuid not null references auth.users(id),
 verified_at timestamptz not null default now(),
 invoice_status text not null default 'not_requested' check(invoice_status in ('not_requested','review','draft','open','paid','void')),
 stripe_invoice_id text unique,
 foreign key(request_id,profile_id) references public.talent_od_profiles(request_id,id)
);
-- Enforce the two-active-request cap under concurrent submissions, not only at API level.
create function public.talent_od_limit_active_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.owner_user_id::text,52));
 if (select count(*) from public.talent_od_requests r
     where r.owner_user_id=new.owner_user_id
       and r.status in ('submitted','reviewing','quoted','accepted','sourcing','shortlist','interviews','hired')) >= 2
 then raise exception 'TALENT_OD_TWO_ACTIVE_LIMIT'; end if;
 return new;
end $$;
create trigger talent_od_limit_active before insert on public.talent_od_requests
 for each row execute function public.talent_od_limit_active_v1();
revoke all on function public.talent_od_limit_active_v1() from public,anon,authenticated;
-- Service role runs server writes after independently verifying session, ownership and authorization.
-- Authenticated clients receive SELECT only; anon receives nothing, even for metadata.
do $$ declare t text; begin
 foreach t in array array['accounts','requests','quotes','profiles','feedback','events','placements'] loop
  execute format('alter table public.talent_od_%I enable row level security',t);
  execute format('revoke all on public.talent_od_%I from public,anon,authenticated',t);
  execute format('grant select on public.talent_od_%I to authenticated',t);
  execute format('grant all on public.talent_od_%I to service_role',t);
 end loop;
end $$;
create policy talent_od_account_read on public.talent_od_accounts for select to authenticated using(owner_user_id=(select auth.uid()));
create policy talent_od_request_read on public.talent_od_requests for select to authenticated using(owner_user_id=(select auth.uid()));
create policy talent_od_quote_read on public.talent_od_quotes for select to authenticated using(exists(select 1 from public.talent_od_requests r where r.id=request_id and r.owner_user_id=(select auth.uid())));
create policy talent_od_profile_read on public.talent_od_profiles for select to authenticated using(exists(select 1 from public.talent_od_requests r where r.id=request_id and r.owner_user_id=(select auth.uid())));
create policy talent_od_feedback_read on public.talent_od_feedback for select to authenticated using(owner_user_id=(select auth.uid()));
create policy talent_od_events_read on public.talent_od_events for select to authenticated using(visibility='client' and exists(select 1 from public.talent_od_requests r where r.id=request_id and r.owner_user_id=(select auth.uid())));
create policy talent_od_placements_read on public.talent_od_placements for select to authenticated using(exists(select 1 from public.talent_od_requests r where r.id=request_id and r.owner_user_id=(select auth.uid())));
-- Atomic, idempotent acceptance: the client cannot self-approve a quote or pick fee terms.
create function public.talent_od_accept_quote_v1(p_request uuid,p_quote uuid,p_actor uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare q public.talent_od_quotes; r public.talent_od_requests;
begin
 select * into r from public.talent_od_requests where id=p_request and owner_user_id=p_actor for update;
 if not found or r.status not in ('quoted','accepted') then raise exception 'TALENT_OD_NOT_QUOTED'; end if;
 select * into q from public.talent_od_quotes where id=p_quote and request_id=p_request for update;
 if not found or q.state not in ('offered','accepted') then raise exception 'TALENT_OD_QUOTE_UNAVAILABLE'; end if;
 if q.state='accepted' then return true; end if;
 if r.status='accepted' then raise exception 'TALENT_OD_STATE_CONFLICT'; end if;
 update public.talent_od_quotes set state='accepted',accepted_at=now(),accepted_by=p_actor where id=p_quote;
 update public.talent_od_requests set status='accepted',accepted_at=now(),target_at=now()+(q.delivery_days||' days')::interval,updated_at=now() where id=p_request;
 insert into public.talent_od_events(request_id,event_type,detail,actor_id) values(p_request,'quote_accepted','Condiciones del servicio aceptadas; inicio del compromiso de entrega',p_actor);
 return true;
end $$;
revoke all on function public.talent_od_accept_quote_v1(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.talent_od_accept_quote_v1(uuid,uuid,uuid) to service_role;
commit;
