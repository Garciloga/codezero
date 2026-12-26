-- DRAFT ONLY. Apply after the support evidence journal and pagination DRAFTs
-- in a disposable PostgreSQL. Never run against production or shared QA here.
-- Staff observations are append-only and DO NOT confer deletion privileges.
begin;
create table if not exists public.support_evidence_review_events (
  id bigint generated always as identity primary key,
  scan_id bigint not null references public.support_evidence_upload_journal(scan_id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  observation text not null check (observation in
    ('needs_followup','linked_observed','unlinked_observed','storage_unverified','dismissed')),
  note text not null default '' check (char_length(note) <= 800),
  ticket_linked_at_review boolean not null,
  created_at timestamptz not null default now(),
  unique(actor_id,request_id)
);
create index if not exists support_evidence_review_events_scan_idx
  on public.support_evidence_review_events(scan_id,created_at,id);
alter table public.support_evidence_review_events enable row level security;
-- App writers have append-only privileges. Database-owned account-erasure
-- cascades are distinct from application UPDATE/DELETE and require policy review.
revoke all on public.support_evidence_review_events from public,anon,authenticated,service_role;
grant select,insert on public.support_evidence_review_events to service_role;
revoke all on sequence public.support_evidence_review_events_id_seq
  from public,anon,authenticated,service_role;
grant usage,select on sequence public.support_evidence_review_events_id_seq to service_role;

create or replace function public.record_support_evidence_review(
  p_actor uuid, p_scan_id bigint, p_request_id uuid, p_observation text, p_note text
) returns bigint language plpgsql security invoker set search_path = '' as $$
declare
  v_path text;
  v_linked boolean;
  v_existing public.support_evidence_review_events%rowtype;
  v_result bigint;
  v_note text;
begin
  if p_actor is null or p_scan_id is null or p_scan_id < 1 or
     p_request_id is null or p_observation is null or
     p_observation not in
       ('needs_followup','linked_observed','unlinked_observed','storage_unverified','dismissed') or
     p_note is null then
    raise exception 'INVALID_REVIEW_ACTION';
  end if;
  v_note := pg_catalog.btrim(p_note);
  if char_length(v_note) > 800 or
    (p_observation in ('needs_followup','storage_unverified','dismissed')
      and char_length(v_note) < 8) then
    raise exception 'INVALID_REVIEW_NOTE';
  end if;
  if not exists(select 1 from public.profiles
    where id=p_actor and status='active' and role in ('owner','admin')) then
    raise exception 'FORBIDDEN';
  end if;

  -- Replay is checked AFTER actor reauthorization and before live state checks.
  select * into v_existing from public.support_evidence_review_events
    where actor_id=p_actor and request_id=p_request_id;
  if v_existing.id is not null then
    if v_existing.scan_id is distinct from p_scan_id or
       v_existing.observation is distinct from p_observation or
       v_existing.note is distinct from v_note then
      raise exception 'REVIEW_REQUEST_CONFLICT';
    end if;
    return v_existing.id;
  end if;

  select storage_path into v_path from public.support_evidence_upload_journal
    where scan_id=p_scan_id;
  if v_path is null then raise exception 'REVIEW_EVIDENCE_NOT_FOUND'; end if;
  select exists(select 1 from public.support_tickets
    where evidence_path=v_path) into v_linked;
  -- This is an observation at this moment only; the ticket may change later.
  if p_observation='linked_observed' and not v_linked then
    raise exception 'REVIEW_REFERENCE_CHANGED';
  elsif p_observation='unlinked_observed' and v_linked then
    raise exception 'REVIEW_REFERENCE_CHANGED';
  end if;
  insert into public.support_evidence_review_events(
    scan_id,actor_id,request_id,observation,note,ticket_linked_at_review
  ) values(p_scan_id,p_actor,p_request_id,p_observation,v_note,v_linked)
    on conflict (actor_id,request_id) do nothing returning id into v_result;
  if v_result is not null then return v_result; end if;

  -- Handles a second concurrent request that committed the same request key.
  select * into v_existing from public.support_evidence_review_events
    where actor_id=p_actor and request_id=p_request_id;
  if v_existing.id is null or v_existing.scan_id is distinct from p_scan_id or
     v_existing.observation is distinct from p_observation or
     v_existing.note is distinct from v_note then
    raise exception 'REVIEW_REQUEST_CONFLICT';
  end if;
  return v_existing.id;
end;
$$;
revoke all on function public.record_support_evidence_review(uuid,bigint,uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.record_support_evidence_review(uuid,bigint,uuid,text,text)
  to service_role;
commit;
