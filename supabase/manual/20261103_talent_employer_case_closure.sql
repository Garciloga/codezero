-- Talent employer case closure with explicit business outcome; no automatic hire/cash completion.
begin;
alter table public.talent_employer_requests
 add column if not exists closure_kind text
  check(closure_kind in ('filled','partially_filled','unfilled','evaluations_delivered')),
 add column if not exists closure_note text
  check(closure_note is null or length(btrim(closure_note)) between 12 and 2400),
 add column if not exists closed_at timestamptz,
 add column if not exists closed_by uuid references auth.users(id);

create or replace function public.talent_employer_case_closure_guard()
returns trigger language plpgsql security invoker set search_path=public as $$
declare filled_count integer; evidence_count integer;
begin
 if TG_OP='UPDATE' and NEW.status='completed' and OLD.status is distinct from NEW.status then
  if OLD.status<>'shortlist_ready' or NEW.closed_by is null or NEW.closed_at is null or
    NEW.closure_kind is null or NEW.closure_note is null or
    length(btrim(NEW.closure_note)) not between 12 and 2400
  then raise exception 'TALENT_CLOSURE_REASON_REQUIRED'; end if;
  select count(*) into filled_count from public.talent_employer_hires
   where request_id=NEW.id and status<>'replaced';
  if NEW.closure_kind='filled' and filled_count<NEW.openings then
   raise exception 'TALENT_CLOSURE_CAPACITY_NOT_FILLED'; end if;
  if NEW.closure_kind='partially_filled' and
    (filled_count=0 or filled_count>=NEW.openings) then
   raise exception 'TALENT_CLOSURE_PARTIAL_INVALID'; end if;
  if NEW.closure_kind='unfilled' and filled_count<>0 then
   raise exception 'TALENT_CLOSURE_UNFILLED_INVALID'; end if;
  if NEW.closure_kind='evaluations_delivered' then
   if NEW.service_kind not in ('evaluation','both') then
    raise exception 'TALENT_CLOSURE_NOT_EVALUATION'; end if;
   select count(*) into evidence_count from public.talent_employer_case_evidence
    where request_id=NEW.id and share_approved=true;
   if evidence_count=0 then raise exception 'TALENT_CLOSURE_EVIDENCE_REQUIRED'; end if;
  end if;
  if exists(select 1 from public.talent_employer_offers
   where request_id=NEW.id and status in ('draft','presented','authorized')) then
   raise exception 'TALENT_CLOSURE_PENDING_OFFERS'; end if;
 elsif TG_OP='UPDATE' and NEW.status is distinct from OLD.status and
    (NEW.closure_kind is not null or NEW.closure_note is not null or
     NEW.closed_at is not null or NEW.closed_by is not null) then
  raise exception 'TALENT_CLOSURE_ONLY_WHEN_COMPLETED';
 end if;
 return NEW;
end; $$;
drop trigger if exists talent_employer_case_closure_guard on public.talent_employer_requests;
create trigger talent_employer_case_closure_guard
 before update of status on public.talent_employer_requests
 for each row execute function public.talent_employer_case_closure_guard();
revoke all on function public.talent_employer_case_closure_guard() from public,anon,authenticated;
grant execute on function public.talent_employer_case_closure_guard() to service_role;
commit;
