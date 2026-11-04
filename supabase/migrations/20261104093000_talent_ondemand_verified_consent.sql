-- Garciloga Talent On Demand · verifiable candidate consent and service clock.
-- Additive to 20261104082413; never run the incompatible PR #535 migration on these tables.
begin;
alter table public.talent_od_requests add column if not exists started_at timestamptz;

create table if not exists public.talent_od_candidate_invites (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_od_requests(id) on delete restrict,
 candidate_id uuid not null references public.talent_network_candidates(id) on delete restrict,
 invite_hash text not null unique check(invite_hash ~ '^[a-f0-9]{64}$'),
 status text not null default 'invited' check(status in ('invited','accepted','declined','revoked')),
 invite_expires_at timestamptz not null,
 consent_policy text not null default 'talent-od-client-share-v1',
 consent_expires_at timestamptz,
 accepted_by uuid references auth.users(id),
 accepted_at timestamptz,
 revoked_at timestamptz,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(request_id,candidate_id),
 unique(request_id,id),
 check (
  (status='accepted' and accepted_by is not null and accepted_at is not null
    and consent_expires_at is not null and consent_expires_at>accepted_at and revoked_at is null)
  or (status='revoked' and revoked_at is not null)
  or (status in ('invited','declined') and accepted_at is null and consent_expires_at is null)
 )
);
create index if not exists talent_od_candidate_invites_request_idx
 on public.talent_od_candidate_invites(request_id,status,updated_at desc);
alter table public.talent_od_candidate_invites enable row level security;
revoke all on public.talent_od_candidate_invites from public,anon,authenticated;
grant select,insert,update on public.talent_od_candidate_invites to service_role;

alter table public.talent_od_profiles add column if not exists invitation_id uuid;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='talent_od_profile_invitation_fk') then
  alter table public.talent_od_profiles add constraint talent_od_profile_invitation_fk
   foreign key(request_id,invitation_id) references public.talent_od_candidate_invites(request_id,id)
   on delete restrict;
 end if;
 if not exists(select 1 from pg_constraint where conname='talent_od_profile_invitation_required') then
  alter table public.talent_od_profiles add constraint talent_od_profile_invitation_required
   check(invitation_id is not null) not valid;
 end if;
end $$;

-- Authenticated direct SQL reads cannot bypass a later consent withdrawal.
revoke select on public.talent_od_profiles from authenticated;
drop policy if exists talent_od_profile_read on public.talent_od_profiles;
-- Interview URLs remain private after candidate consent withdrawal as well.
revoke select on public.talent_od_interviews from authenticated;
drop policy if exists talent_od_interviews_owner_read on public.talent_od_interviews;

do $$ begin
 if not exists(select 1 from pg_constraint where conname='talent_od_service_clock_integrity') then
  alter table public.talent_od_requests add constraint talent_od_service_clock_integrity check(
   (started_at is null and target_at is null) or
   (started_at is not null and
    ((service='headhunting_success' and target_at=started_at+interval '30 days') or
     (service='talent_per_use' and target_at is null)))
  ) not valid;
 end if;
end $$;

create or replace function public.talent_od_profile_verified_consent() returns trigger
language plpgsql security invoker set search_path='' as $$
declare i public.talent_od_candidate_invites;
begin
 select * into i from public.talent_od_candidate_invites
  where id=new.invitation_id and request_id=new.request_id for update;
 if not found or i.status<>'accepted' or i.revoked_at is not null
  or i.consent_expires_at is null or i.consent_expires_at<=now() then
  raise exception 'TALENT_OD_VERIFIED_CONSENT_REQUIRED';
 end if;
 return new;
end $$;
drop trigger if exists talent_od_profile_verified_consent on public.talent_od_profiles;
create trigger talent_od_profile_verified_consent
 before insert or update of invitation_id,request_id on public.talent_od_profiles
 for each row execute function public.talent_od_profile_verified_consent();
revoke all on function public.talent_od_profile_verified_consent() from public,anon,authenticated;
grant execute on function public.talent_od_profile_verified_consent() to service_role;

-- The quote agreement and the operational start are different milestones.
create or replace function public.talent_od_accept_quote_v1(p_request uuid,p_quote uuid,p_actor uuid)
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
 update public.talent_od_requests set status='accepted',accepted_at=now(),started_at=null,
  target_at=null,updated_at=now() where id=p_request;
 insert into public.talent_od_events(request_id,event_type,detail,actor_id)
  values(p_request,'quote_accepted','Condiciones aceptadas; espera de inicio operativo',p_actor);
 return true;
end $$;
revoke all on function public.talent_od_accept_quote_v1(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.talent_od_accept_quote_v1(uuid,uuid,uuid) to service_role;
commit;
