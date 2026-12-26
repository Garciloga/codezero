-- Garciloga Talent B2B: private candidate decision on an employer-approved offer.
-- Apply only after 20261103_talent_employer_operations_end_to_end.sql.
-- This is an auditable offer acknowledgement, NOT an electronic-signature contract.
begin;

alter table public.talent_employer_offers
 add column if not exists candidate_decision text not null default 'pending'
   check (candidate_decision in ('pending','accepted','declined')),
 add column if not exists candidate_responded_by uuid references auth.users(id),
 add column if not exists candidate_responded_at timestamptz,
 add column if not exists candidate_terms_digest text;

alter table public.talent_employer_offers
 drop constraint if exists talent_employer_candidate_response_complete;
alter table public.talent_employer_offers
 add constraint talent_employer_candidate_response_complete check (
  (candidate_decision='pending' and candidate_responded_by is null
   and candidate_responded_at is null and candidate_terms_digest is null)
  or (candidate_decision<>'pending' and candidate_responded_by is not null
   and candidate_responded_at is not null and candidate_terms_digest ~ '^[0-9a-f]{64}$')
 );

create or replace function public.talent_employer_offer_candidate_guard()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if OLD.candidate_decision<>'pending' and (
  NEW.job_title is distinct from OLD.job_title or
  NEW.salary_cents is distinct from OLD.salary_cents or
  NEW.currency is distinct from OLD.currency or
  NEW.salary_period is distinct from OLD.salary_period or
  NEW.proposed_start_date is distinct from OLD.proposed_start_date or
  NEW.guarantee_days is distinct from OLD.guarantee_days or
  NEW.terms is distinct from OLD.terms or
  NEW.link_id is distinct from OLD.link_id or
  NEW.request_id is distinct from OLD.request_id) then
  raise exception 'TALENT_ACCEPTED_OFFER_TERMS_IMMUTABLE';
 end if;
 if NEW.candidate_decision is distinct from OLD.candidate_decision then
  if OLD.candidate_decision<>'pending' or NEW.candidate_decision='pending' or
    OLD.status<>'authorized' or NEW.status<>'authorized' or
    NEW.candidate_responded_by is null or NEW.candidate_responded_at is null or
    NEW.candidate_terms_digest !~ '^[0-9a-f]{64}$' then
   raise exception 'TALENT_CANDIDATE_OFFER_INVALID_TRANSITION';
  end if;
 elsif NEW.candidate_decision<>'pending' and (
   NEW.candidate_responded_by is distinct from OLD.candidate_responded_by or
   NEW.candidate_responded_at is distinct from OLD.candidate_responded_at or
   NEW.candidate_terms_digest is distinct from OLD.candidate_terms_digest) then
   raise exception 'TALENT_CANDIDATE_OFFER_RESPONSE_IMMUTABLE';
 end if;
 return NEW;
end; $$;

drop trigger if exists talent_employer_offer_candidate_guard on public.talent_employer_offers;
create trigger talent_employer_offer_candidate_guard
 before update on public.talent_employer_offers
 for each row execute function public.talent_employer_offer_candidate_guard();

create or replace function public.talent_employer_offer_candidate_audit()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if NEW.candidate_decision is distinct from OLD.candidate_decision then
  insert into public.talent_employer_case_history
   (request_id,actor_id,entity_kind,entity_id,action)
  values (NEW.request_id,NEW.candidate_responded_by,'talent_employer_offers',
   NEW.id,'candidate_'||NEW.candidate_decision);
 end if;
 return NEW;
end; $$;
drop trigger if exists talent_employer_offer_candidate_audit on public.talent_employer_offers;
create trigger talent_employer_offer_candidate_audit
 after update on public.talent_employer_offers
 for each row execute function public.talent_employer_offer_candidate_audit();

create or replace function public.talent_employer_hire_candidate_gate()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if not exists(select 1 from public.talent_employer_offers o
  where o.id=NEW.offer_id and o.request_id=NEW.request_id and
        o.link_id=NEW.link_id and o.status='authorized' and
        o.candidate_decision='accepted') then
   raise exception 'TALENT_CANDIDATE_ACCEPTANCE_REQUIRED';
 end if;
 return NEW;
end; $$;
drop trigger if exists talent_employer_hire_candidate_gate on public.talent_employer_hires;
create trigger talent_employer_hire_candidate_gate
 before insert on public.talent_employer_hires
 for each row execute function public.talent_employer_hire_candidate_gate();

revoke all on function public.talent_employer_offer_candidate_guard() from public,anon,authenticated;
revoke all on function public.talent_employer_offer_candidate_audit() from public,anon,authenticated;
revoke all on function public.talent_employer_hire_candidate_gate() from public,anon,authenticated;
grant execute on function public.talent_employer_offer_candidate_guard() to service_role;
grant execute on function public.talent_employer_offer_candidate_audit() to service_role;
grant execute on function public.talent_employer_hire_candidate_gate() to service_role;
commit;
