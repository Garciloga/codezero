-- Talent On Demand: private, paid, human-reviewed exercises for candidates invited by each client.
-- Only applied in QA until verification. No open candidate directory or automatic pricing.
begin;

create table if not exists public.talent_od_exercises(
 request_id uuid primary key references public.talent_od_requests(id) on delete restrict,
 owner_user_id uuid not null references auth.users(id),
 prompt text not null check(char_length(btrim(prompt)) between 80 and 6000),
 rubric jsonb not null check(jsonb_typeof(rubric)='array'),
 state text not null default 'published' check(state in ('published','closed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(request_id,owner_user_id) references public.talent_od_requests(id,owner_user_id)
);

create table if not exists public.talent_od_evaluation_invites(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_od_requests(id) on delete restrict,
 owner_user_id uuid not null references auth.users(id),
 candidate_code text not null check(char_length(btrim(candidate_code)) between 2 and 80),
 email_hash text not null check(email_hash ~ '^[a-f0-9]{64}$'),
 invite_hash text not null unique check(invite_hash ~ '^[a-f0-9]{64}$'),
 status text not null default 'invited' check(status in ('invited','accepted','declined','revoked')),
 expires_at timestamptz not null,
 consent_version text not null default 'talent-od-evaluation-v1',
 accepted_by uuid references auth.users(id),
 accepted_at timestamptz,
 consent_expires_at timestamptz,
 revoked_at timestamptz,
 issued_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(request_id,email_hash),
 unique(request_id,id),
 foreign key(request_id,owner_user_id) references public.talent_od_requests(id,owner_user_id),
 check(
  (status='accepted' and accepted_by is not null and accepted_at is not null
    and consent_expires_at is not null and revoked_at is null) or
  (status='revoked' and revoked_at is not null) or
  (status in ('invited','declined') and accepted_by is null and accepted_at is null and consent_expires_at is null)
 )
);
create index if not exists talent_od_eval_invites_owner_idx
 on public.talent_od_evaluation_invites(request_id,status,created_at desc);

create table if not exists public.talent_od_evaluation_responses(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_od_requests(id) on delete restrict,
 invite_id uuid not null unique,
 candidate_user_id uuid not null references auth.users(id),
 answer text not null check(char_length(btrim(answer)) between 100 and 10000),
 submitted_at timestamptz not null default now(),
 unique(request_id,id),
 foreign key(request_id,invite_id) references public.talent_od_evaluation_invites(request_id,id)
);

create table if not exists public.talent_od_evaluation_reviews(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_od_requests(id) on delete restrict,
 response_id uuid not null unique,
 reviewer_user_id uuid not null references auth.users(id),
 rubric jsonb not null check(jsonb_typeof(rubric)='array'),
 ratings jsonb not null check(jsonb_typeof(ratings)='array'),
 weighted_score integer not null check(weighted_score between 0 and 100),
 reviewed_at timestamptz not null default now(),
 foreign key(request_id,response_id) references public.talent_od_evaluation_responses(request_id,id)
);

do $$ declare table_name text; begin
 foreach table_name in array array[
 'talent_od_exercises','talent_od_evaluation_invites',
 'talent_od_evaluation_responses','talent_od_evaluation_reviews'] loop
  execute format('alter table public.%I enable row level security',table_name);
  execute format('revoke all on public.%I from public,anon,authenticated',table_name);
  execute format('grant select,insert,update on public.%I to service_role',table_name);
 end loop;
end $$;

-- Deny direct database writes even by accidentally misconfigured API paths if there was no payment.
create or replace function public.talent_od_evaluation_paid_guard_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
declare request_row public.talent_od_requests;
begin
 select * into request_row from public.talent_od_requests
  where id=new.request_id for update;
 if not found or request_row.service<>'talent_per_use'
    or request_row.status not in ('accepted','sourcing','shortlist','interviews')
    or not exists (
     select 1 from public.talent_od_payments p
      where p.request_id=new.request_id and p.purpose='talent_per_use' and p.status='paid'
    ) then raise exception 'TALENT_OD_PAID_EVALUATION_REQUIRED';end if;
 return new;
end $$;
drop trigger if exists talent_od_exercise_paid_guard on public.talent_od_exercises;
create trigger talent_od_exercise_paid_guard
 before insert or update on public.talent_od_exercises
 for each row execute function public.talent_od_evaluation_paid_guard_v1();
drop trigger if exists talent_od_invite_paid_guard on public.talent_od_evaluation_invites;
create trigger talent_od_invite_paid_guard
 before insert or update on public.talent_od_evaluation_invites
 for each row execute function public.talent_od_evaluation_paid_guard_v1();

create or replace function public.talent_od_evaluation_invite_limit_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.request_id::text,71));
 if (select count(*) from public.talent_od_evaluation_invites where request_id=new.request_id)>=10 then
  raise exception 'TALENT_OD_EVALUATION_LIMIT';end if;
 return new;
end $$;
drop trigger if exists talent_od_evaluation_invite_limit on public.talent_od_evaluation_invites;
create trigger talent_od_evaluation_invite_limit
 before insert on public.talent_od_evaluation_invites
 for each row execute function public.talent_od_evaluation_invite_limit_v1();

create or replace function public.talent_od_evaluation_response_guard_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
declare i public.talent_od_evaluation_invites;
begin
 perform public.talent_od_evaluation_paid_guard_v1();
 select * into i from public.talent_od_evaluation_invites
  where id=new.invite_id and request_id=new.request_id for update;
 if not found or i.status<>'accepted' or i.accepted_by is distinct from new.candidate_user_id
    or i.consent_expires_at<=now() or
    not exists(select 1 from public.talent_od_exercises e where e.request_id=new.request_id and e.state='published')
 then raise exception 'TALENT_OD_EVALUATION_CONSENT_REQUIRED';end if;
 return new;
end $$;
drop trigger if exists talent_od_evaluation_response_guard on public.talent_od_evaluation_responses;
create trigger talent_od_evaluation_response_guard
 before insert on public.talent_od_evaluation_responses
 for each row execute function public.talent_od_evaluation_response_guard_v1();

create or replace function public.talent_od_evaluation_review_guard_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform public.talent_od_evaluation_paid_guard_v1();
 if not exists(
  select 1 from public.talent_od_evaluation_responses r
   join public.talent_od_evaluation_invites i on i.id=r.invite_id and i.request_id=r.request_id
   where r.id=new.response_id and r.request_id=new.request_id
    and i.status='accepted' and i.revoked_at is null and i.consent_expires_at>now()
 ) then raise exception 'TALENT_OD_EVALUATION_REVOKED';end if;
 return new;
end $$;
drop trigger if exists talent_od_evaluation_review_guard on public.talent_od_evaluation_reviews;
create trigger talent_od_evaluation_review_guard
 before insert on public.talent_od_evaluation_reviews
 for each row execute function public.talent_od_evaluation_review_guard_v1();

-- Freeze the rubric once a candidate has accepted an evaluation to prevent retrospective rescoring.
create or replace function public.talent_od_exercise_freeze_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (old.prompt is distinct from new.prompt or old.rubric is distinct from new.rubric)
  and exists(select 1 from public.talent_od_evaluation_invites
     where request_id=new.request_id and status in ('accepted','revoked')) then
   raise exception 'TALENT_OD_EXERCISE_LOCKED';end if;
 return new;
end $$;
drop trigger if exists talent_od_exercise_freeze on public.talent_od_exercises;
create trigger talent_od_exercise_freeze
 before update on public.talent_od_exercises
 for each row execute function public.talent_od_exercise_freeze_v1();

revoke all on function public.talent_od_evaluation_paid_guard_v1() from public,anon,authenticated;
revoke all on function public.talent_od_evaluation_invite_limit_v1() from public,anon,authenticated;
revoke all on function public.talent_od_evaluation_response_guard_v1() from public,anon,authenticated;
revoke all on function public.talent_od_evaluation_review_guard_v1() from public,anon,authenticated;
revoke all on function public.talent_od_exercise_freeze_v1() from public,anon,authenticated;
grant execute on function public.talent_od_evaluation_paid_guard_v1() to service_role;
grant execute on function public.talent_od_evaluation_invite_limit_v1() to service_role;
grant execute on function public.talent_od_evaluation_response_guard_v1() to service_role;
grant execute on function public.talent_od_evaluation_review_guard_v1() to service_role;
grant execute on function public.talent_od_exercise_freeze_v1() to service_role;
commit;
