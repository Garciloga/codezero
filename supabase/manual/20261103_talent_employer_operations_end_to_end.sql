-- Garciloga Talent B2B: owner-operated sourcing -> employer decision -> offers -> onboarding / replacement.
-- No job applications, self sign-up, candidate directory, automatic hiring decision, or live payments.
begin;
alter table public.talent_employer_candidate_links
 add column if not exists pipeline_stage text not null default 'sourced'
 check (pipeline_stage in ('sourced','contacted','screened','evaluating','presented','interviewing','finalist','selected','hired','rejected','withdrawn'));
create unique index if not exists talent_employer_link_request_pair on public.talent_employer_candidate_links(id,request_id);

create table if not exists public.talent_employer_case_activities (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 link_id uuid,
 kind text not null check(kind in ('sourcing','outreach','screening','interview','assessment','roleplay','reference','client_meeting','negotiation','followup')),
 status text not null default 'planned' check(status in ('planned','in_progress','completed','canceled')),
 summary text not null check(length(btrim(summary)) between 8 and 2000),
 private_details text check(private_details is null or length(private_details)<=3000),
 next_step text check(next_step is null or length(next_step)<=350),
 due_at timestamptz,
 completed_at timestamptz,
 created_by uuid not null references auth.users(id),
 updated_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(link_id,request_id) references public.talent_employer_candidate_links(id,request_id)
);
create index if not exists talent_employer_case_activities_case on public.talent_employer_case_activities(request_id,created_at desc);

create table if not exists public.talent_employer_client_feedback (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 link_id uuid not null,
 decision text not null check(decision in ('interview','advance','decline','select','request_details')),
 note text not null check(length(btrim(note)) between 8 and 1500),
 submitted_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 foreign key(link_id,request_id) references public.talent_employer_candidate_links(id,request_id)
);
create index if not exists talent_employer_client_feedback_case on public.talent_employer_client_feedback(request_id,created_at desc);

create table if not exists public.talent_employer_offers (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 link_id uuid not null,
 offer_key uuid not null,
 job_title text not null check(length(btrim(job_title)) between 2 and 160),
 salary_cents bigint not null check(salary_cents between 1 and 999999999999),
 currency text not null check(currency in ('MXN','USD')),
 salary_period text not null check(salary_period in ('month','year')),
 proposed_start_date date,
 guarantee_days integer not null default 0 check(guarantee_days between 0 and 365),
 terms text not null check(length(btrim(terms)) between 15 and 6000),
 status text not null default 'draft' check(status in ('draft','presented','authorized','declined','withdrawn','hired')),
 created_by uuid not null references auth.users(id),
 updated_by uuid references auth.users(id),
 authorized_by uuid references auth.users(id),
 authorized_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(request_id,offer_key),
 foreign key(link_id,request_id) references public.talent_employer_candidate_links(id,request_id)
);
create index if not exists talent_employer_offers_case on public.talent_employer_offers(request_id,status,created_at desc);

create table if not exists public.talent_employer_hires (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 link_id uuid not null unique,
 offer_id uuid not null unique references public.talent_employer_offers(id),
 hired_at timestamptz not null default now(),
 start_date date not null,
 guarantee_end_at date,
 status text not null default 'onboarding' check(status in ('onboarding','active','exited','replacement_requested','replacement_started','replaced','closed')),
 created_by uuid not null references auth.users(id),
 updated_by uuid references auth.users(id),
 updated_at timestamptz not null default now(),
 foreign key(link_id,request_id) references public.talent_employer_candidate_links(id,request_id)
);
create index if not exists talent_employer_hires_case on public.talent_employer_hires(request_id,hired_at desc);

create table if not exists public.talent_employer_hire_events (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 hire_id uuid not null references public.talent_employer_hires(id) on delete cascade,
 kind text not null check(kind in ('onboarding','checkin','feedback','risk','replacement_requested','replacement_started','replacement_completed','closure')),
 summary text not null check(length(btrim(summary)) between 8 and 2000),
 next_action_at timestamptz,
 actor_id uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create index if not exists talent_employer_hire_events_case on public.talent_employer_hire_events(request_id,created_at desc);

create table if not exists public.talent_employer_case_history (
 id bigint generated always as identity primary key,
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 actor_id uuid not null references auth.users(id),
 entity_kind text not null,
 entity_id uuid not null,
 action text not null,
 created_at timestamptz not null default now()
);
create index if not exists talent_employer_case_history_case on public.talent_employer_case_history(request_id,created_at desc);

create or replace function public.talent_employer_case_audit()
returns trigger language plpgsql security invoker set search_path=public as $$
declare actor uuid;
begin
 actor:=case TG_TABLE_NAME
  when 'talent_employer_case_activities' then coalesce(NEW.updated_by,NEW.created_by)
  when 'talent_employer_client_feedback' then NEW.submitted_by
  when 'talent_employer_offers' then coalesce(NEW.updated_by,NEW.created_by)
  when 'talent_employer_hires' then coalesce(NEW.updated_by,NEW.created_by)
  when 'talent_employer_hire_events' then NEW.actor_id end;
 if TG_OP='INSERT' or (TG_OP='UPDATE' and
   ((to_jsonb(OLD)->>'status') is distinct from (to_jsonb(NEW)->>'status'))) then
  insert into public.talent_employer_case_history(request_id,actor_id,entity_kind,entity_id,action)
   values(NEW.request_id,actor,TG_TABLE_NAME,NEW.id,coalesce(to_jsonb(NEW)->>'status','recorded'));
 end if;
 return NEW;
end;
$$;
do $$
declare item text;
begin
 foreach item in array array['talent_employer_case_activities','talent_employer_client_feedback','talent_employer_offers','talent_employer_hires','talent_employer_hire_events'] loop
  execute format('drop trigger if exists talent_case_audit on public.%I',item);
  execute format('create trigger talent_case_audit after insert or update on public.%I for each row execute function public.talent_employer_case_audit()',item);
 end loop;
end;$$;

create or replace function public.talent_employer_confirm_hire(
 p_request uuid,p_offer uuid,p_actor uuid,p_start date
) returns uuid language plpgsql security invoker set search_path=public as $$
declare req public.talent_employer_requests%rowtype;
 offer_row public.talent_employer_offers%rowtype;
 candidate_row public.talent_employer_candidate_links%rowtype;
 hired_count int; new_id uuid;
begin
 select * into req from public.talent_employer_requests where id=p_request for update;
 if not found or req.status not in ('in_progress','shortlist_ready') then raise exception 'TALENT_CASE_NOT_IN_PROGRESS'; end if;
 select * into offer_row from public.talent_employer_offers
  where request_id=p_request and id=p_offer and status='authorized' for update;
 if not found then raise exception 'TALENT_OFFER_NOT_AUTHORIZED'; end if;
 select * into candidate_row from public.talent_employer_candidate_links
  where id=offer_row.link_id and request_id=p_request and consent_status='accepted'
  and published_at is not null and revoked_at is null for update;
 if not found then raise exception 'TALENT_CONSENT_REQUIRED'; end if;
 select count(*) into hired_count from public.talent_employer_hires
  where request_id=p_request and status<>'replaced';
 if hired_count>=req.openings then raise exception 'TALENT_CAPACITY_REACHED'; end if;
 if p_start is null or p_start<current_date-60 or p_start>current_date+730 then
  raise exception 'TALENT_START_DATE_REQUIRED';
 end if;
 insert into public.talent_employer_hires(request_id,link_id,offer_id,start_date,guarantee_end_at,created_by,updated_by)
  values(p_request,offer_row.link_id,p_offer,p_start,
   case when offer_row.guarantee_days>0 then p_start+offer_row.guarantee_days else null end,
   p_actor,p_actor) returning id into new_id;
 update public.talent_employer_offers set status='hired',updated_by=p_actor,updated_at=now() where id=p_offer;
 update public.talent_employer_candidate_links set pipeline_stage='hired',
  changed_by=p_actor,updated_at=now() where id=offer_row.link_id;
 insert into public.talent_employer_hire_events(request_id,hire_id,kind,summary,actor_id)
  values(p_request,new_id,'onboarding','Contratación confirmada por Garciloga tras autorización expresa empresarial',p_actor);
 return new_id;
end;$$;

-- Append-only event logs and all private case rows remain readable/writable only via authorized service role.
do $$declare item text;begin
 foreach item in array array['talent_employer_case_activities','talent_employer_client_feedback','talent_employer_offers',
  'talent_employer_hires','talent_employer_hire_events','talent_employer_case_history'] loop
  execute format('alter table public.%I enable row level security',item);
  execute format('revoke all on public.%I from public,anon,authenticated',item);
  execute format('grant select,insert,update on public.%I to service_role',item);
 end loop;
end;$$;
revoke all on sequence public.talent_employer_case_history_id_seq from public,anon,authenticated;
grant usage,select on sequence public.talent_employer_case_history_id_seq to service_role;
revoke all on function public.talent_employer_case_audit() from public,anon,authenticated;
revoke all on function public.talent_employer_confirm_hire(uuid,uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.talent_employer_case_audit() to service_role;
grant execute on function public.talent_employer_confirm_hire(uuid,uuid,uuid,date) to service_role;
commit;
