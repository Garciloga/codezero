-- Garciloga Talent B2B QA: link verified candidate identity and human-reviewed evidence to a private employer case.
-- Only server-side owner writes; candidate must independently consent to sharing evaluation summaries.
begin;
alter table public.talent_employer_candidate_links
 add column if not exists consented_by uuid references auth.users(id),
 add column if not exists evidence_sharing_granted_at timestamptz,
 add column if not exists evidence_sharing_revoked_at timestamptz;
create table if not exists public.talent_employer_case_evidence (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 link_id uuid not null references public.talent_employer_candidate_links(id) on delete cascade,
 kind text not null check(kind in ('interview','assessment','roleplay')),
 source text not null check(source in ('manual','talent05','talent06','talent_interview')),
 native_application_id uuid,
 source_id uuid,
 title text not null check(length(title) between 3 and 180),
 summary text not null check(length(summary) between 12 and 2400),
 human_reviewer uuid not null references auth.users(id),
 reviewed_at timestamptz not null default now(),
 share_approved boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint talent_employer_evidence_source_shape check(
   (source='manual' and source_id is null and native_application_id is null)
   or (source<>'manual' and source_id is not null and native_application_id is not null)),
 constraint talent_employer_evidence_kind_source check(
   (source='talent05' and kind='assessment') or
   (source='talent06' and kind='roleplay') or
   (source='talent_interview' and kind='interview') or source='manual'
 ),
 unique(link_id,source,source_id)
);
create index if not exists talent_employer_case_evidence_case on public.talent_employer_case_evidence(request_id,link_id,share_approved);
alter table public.talent_employer_case_evidence enable row level security;
revoke all on public.talent_employer_case_evidence from public,anon,authenticated;
grant select,insert,update on public.talent_employer_case_evidence to service_role;

create table if not exists public.talent_employer_case_evidence_events(
 id bigint generated always as identity primary key,
 evidence_id uuid not null references public.talent_employer_case_evidence(id) on delete cascade,
 actor_id uuid not null references auth.users(id),
 operation text not null check(operation in ('recorded','share','withdraw')),
 created_at timestamptz not null default now()
);
create index if not exists talent_employer_case_evidence_events_ref on public.talent_employer_case_evidence_events(evidence_id,created_at desc);
alter table public.talent_employer_case_evidence_events enable row level security;
revoke all on public.talent_employer_case_evidence_events from public,anon,authenticated;
revoke all on sequence public.talent_employer_case_evidence_events_id_seq from public,anon,authenticated;
grant select,insert on public.talent_employer_case_evidence_events to service_role;
grant usage,select on sequence public.talent_employer_case_evidence_events_id_seq to service_role;

create or replace function public.talent_employer_case_evidence_audit()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if TG_OP='INSERT' then
   insert into public.talent_employer_case_evidence_events(evidence_id,actor_id,operation)
   values(NEW.id,NEW.human_reviewer,'recorded');
 elsif OLD.share_approved is distinct from NEW.share_approved then
   insert into public.talent_employer_case_evidence_events(evidence_id,actor_id,operation)
   values(NEW.id,NEW.human_reviewer,case when NEW.share_approved then 'share' else 'withdraw' end);
 end if;
 return NEW;
end;
$$;
drop trigger if exists talent_employer_case_evidence_audit_trg on public.talent_employer_case_evidence;
create trigger talent_employer_case_evidence_audit_trg after insert or update of share_approved
on public.talent_employer_case_evidence for each row execute function public.talent_employer_case_evidence_audit();
revoke all on function public.talent_employer_case_evidence_audit() from public,anon,authenticated;
grant execute on function public.talent_employer_case_evidence_audit() to service_role;
commit;