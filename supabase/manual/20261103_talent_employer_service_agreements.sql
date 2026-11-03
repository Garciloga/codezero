-- B2B service agreement versions for owner-operated Garciloga Talent.
-- Acceptance is auditable explicit online consent, not a qualified electronic signature.
begin;
create table if not exists public.talent_employer_service_agreements (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 version integer not null check(version between 1 and 100),
 position_title text not null,
 fee_cents bigint not null check(fee_cents>0),
 currency text not null check(currency in ('MXN','USD')),
 fee_model text not null,
 terms text not null check(length(btrim(terms)) between 30 and 8000),
 terms_sha text not null check(terms_sha ~ '^[0-9a-f]{64}$'),
 status text not null default 'proposed' check(status in ('proposed','accepted','declined')),
 proposed_by uuid not null references auth.users(id),
 proposed_at timestamptz not null default now(),
 resolved_by uuid references auth.users(id),
 resolved_at timestamptz,
 decision_note text check(decision_note is null or length(decision_note)<=2000),
 created_at timestamptz not null default now(),
 unique(request_id,version),
 constraint talent_employer_service_agreement_resolution check(
  (status='proposed' and resolved_by is null and resolved_at is null)
  or (status<>'proposed' and resolved_by is not null and resolved_at is not null)
 )
);
create index if not exists talent_employer_service_agreements_case
 on public.talent_employer_service_agreements(request_id,version desc);
alter table public.talent_employer_service_agreements enable row level security;
revoke all on public.talent_employer_service_agreements from public,anon,authenticated;
grant select,insert,update on public.talent_employer_service_agreements to service_role;

create or replace function public.talent_employer_agreement_guard()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if NEW.request_id is distinct from OLD.request_id or NEW.version is distinct from OLD.version or
  NEW.position_title is distinct from OLD.position_title or NEW.fee_cents is distinct from OLD.fee_cents or
  NEW.currency is distinct from OLD.currency or NEW.fee_model is distinct from OLD.fee_model or
  NEW.terms is distinct from OLD.terms or NEW.terms_sha is distinct from OLD.terms_sha or
  NEW.proposed_by is distinct from OLD.proposed_by or NEW.proposed_at is distinct from OLD.proposed_at then
  raise exception 'TALENT_AGREEMENT_IMMUTABLE';
 end if;
 if OLD.status<>'proposed' or NEW.status not in ('accepted','declined') or
   NEW.resolved_by is null or NEW.resolved_at is null
 then raise exception 'TALENT_AGREEMENT_INVALID_TRANSITION'; end if;
 return NEW;
end; $$;

create or replace function public.talent_employer_agreement_audit()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if TG_OP='INSERT' or (OLD.status is distinct from NEW.status) then
  insert into public.talent_employer_case_history
  (request_id,actor_id,entity_kind,entity_id,action)
  values(NEW.request_id,coalesce(NEW.resolved_by,NEW.proposed_by),
   'talent_employer_service_agreements',NEW.id,'agreement_'||NEW.status);
 end if;
 return NEW;
end; $$;

drop trigger if exists talent_employer_agreement_guard on public.talent_employer_service_agreements;
create trigger talent_employer_agreement_guard
 before update on public.talent_employer_service_agreements
 for each row execute function public.talent_employer_agreement_guard();
drop trigger if exists talent_employer_agreement_audit on public.talent_employer_service_agreements;
create trigger talent_employer_agreement_audit
 after insert or update on public.talent_employer_service_agreements
 for each row execute function public.talent_employer_agreement_audit();

revoke all on function public.talent_employer_agreement_guard() from public,anon,authenticated;
revoke all on function public.talent_employer_agreement_audit() from public,anon,authenticated;
grant execute on function public.talent_employer_agreement_guard() to service_role;
grant execute on function public.talent_employer_agreement_audit() to service_role;
commit;
