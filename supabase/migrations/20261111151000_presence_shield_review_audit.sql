-- Immutable Presence Shield evidence and one-time manager review audit.
create table public.tt_presence_shield_reviews (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 evidence_id uuid not null unique references public.tt_presence_shield_evidence(id),
 actor_id uuid not null,
 decision text not null check(decision in ('CONFIRMED','DISPUTED')),
 reason text check(length(reason)<=1500),
 created_at timestamptz not null default now()
);
create index tt_presence_shield_reviews_tenant_idx on public.tt_presence_shield_reviews(organization_id,created_at desc);
alter table public.tt_presence_shield_reviews enable row level security;
revoke all on public.tt_presence_shield_reviews from public,anon,authenticated;
grant select,insert on public.tt_presence_shield_reviews to service_role;
create or replace function codezero_private.tt_presence_shield_review_guard()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if row(new.organization_id,new.branch_id,new.employee_id,new.client_punch_id,new.challenge_token,
   new.result,new.reason,new.radius_meters,new.distance_meters,new.accuracy_meters,
   new.recorded_at_utc,new.created_at)
  is distinct from
  row(old.organization_id,old.branch_id,old.employee_id,old.client_punch_id,old.challenge_token,
   old.result,old.reason,old.radius_meters,old.distance_meters,old.accuracy_meters,
   old.recorded_at_utc,old.created_at)
 then raise exception 'PRESENCE_EVIDENCE_IMMUTABLE' using errcode='42501';end if;
 if old.review_status<>'PENDING' or new.review_status not in ('CONFIRMED','DISPUTED')
   or new.reviewed_by is null or new.reviewed_at is null
 then raise exception 'PRESENCE_REVIEW_INVALID_TRANSITION' using errcode='23514';end if;
 insert into public.tt_presence_shield_reviews(organization_id,evidence_id,actor_id,decision,reason)
 values(new.organization_id,new.id,new.reviewed_by,new.review_status,new.review_reason);
 return new;
end $$;
revoke all on function codezero_private.tt_presence_shield_review_guard() from public,anon,authenticated,service_role;
create trigger tt_presence_shield_review_guard
 before update on public.tt_presence_shield_evidence
 for each row execute function codezero_private.tt_presence_shield_review_guard();
