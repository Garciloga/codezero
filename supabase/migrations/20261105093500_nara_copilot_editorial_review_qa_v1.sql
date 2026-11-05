-- Nara Copilot Phase 4: QA-only editorial approval in HELD state with append-only audit.
-- No dispatch worker, no external API writes and no production migration.
alter table public.nara_social_post_drafts
  drop constraint if exists nara_social_post_drafts_status_check;
alter table public.nara_social_post_drafts
  add constraint nara_social_post_drafts_status_check
  check (status in ('pending_review','approved_hold','rejected','cancelled'));

create table if not exists public.nara_social_post_draft_events (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.nara_social_post_drafts(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('created','approved_hold','rejected','cancelled')),
  from_status text,
  to_status text not null check (to_status in ('pending_review','approved_hold','rejected','cancelled')),
  review_note text check (review_note is null or char_length(review_note) between 1 and 300),
  idempotency_key uuid not null,
  occurred_at timestamptz not null default now(),
  unique(actor_user_id,idempotency_key)
);
create index if not exists nara_social_post_draft_events_actor_idx
  on public.nara_social_post_draft_events(actor_user_id,occurred_at desc);
create index if not exists nara_social_post_draft_events_draft_idx
  on public.nara_social_post_draft_events(draft_id,occurred_at desc);
alter table public.nara_social_post_draft_events enable row level security;
revoke all on table public.nara_social_post_draft_events from public,anon,authenticated;
grant select,insert on table public.nara_social_post_draft_events to service_role;

-- Service-role has SELECT/INSERT only; regular UPDATE is blocked and account-deletion cascades remain possible.
create or replace function public.nara_guard_editorial_audit_qa()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
 raise exception 'NARA_EDITORIAL_AUDIT_IMMUTABLE';
end;
$$;
revoke all on function public.nara_guard_editorial_audit_qa() from public,anon,authenticated;
drop trigger if exists nara_editorial_audit_immutable on public.nara_social_post_draft_events;
create trigger nara_editorial_audit_immutable
 before update on public.nara_social_post_draft_events
 for each row execute function public.nara_guard_editorial_audit_qa();

-- Creation of any new draft is audited in the same database transaction.
create or replace function public.nara_audit_editorial_draft_created_qa()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
 insert into public.nara_social_post_draft_events(
   draft_id,actor_user_id,action,from_status,to_status,idempotency_key
 ) values (new.id,new.actor_user_id,'created',null,'pending_review',new.idempotency_key);
 return new;
end;
$$;
revoke all on function public.nara_audit_editorial_draft_created_qa() from public,anon,authenticated;
drop trigger if exists nara_editorial_draft_created on public.nara_social_post_drafts;
create trigger nara_editorial_draft_created
 after insert on public.nara_social_post_drafts
 for each row execute function public.nara_audit_editorial_draft_created_qa();

-- Backfill existing owner's first QA draft; does not change its pending status.
insert into public.nara_social_post_draft_events(
 draft_id,actor_user_id,action,from_status,to_status,idempotency_key,occurred_at
)
select d.id,d.actor_user_id,'created',null,d.status,d.idempotency_key,d.created_at
from public.nara_social_post_drafts d
on conflict(actor_user_id,idempotency_key) do nothing;

-- Atomic, replay-safe editorial transitions. This function NEVER sends to Meta.
-- Only server-side service_role may execute after authenticated owner check.
create or replace function public.nara_editorial_transition_qa(
 p_actor uuid,p_draft uuid,p_action text,p_key uuid,p_reason text default null
) returns jsonb language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
 d public.nara_social_post_drafts%rowtype;
 previous_event public.nara_social_post_draft_events%rowtype;
 target_status text;
 clean_reason text;
begin
 if p_actor is null or p_draft is null or p_key is null or
    p_action not in ('approved_hold','rejected','cancelled') then
   return jsonb_build_object('ok',false,'code','INVALID_REVIEW');
 end if;
 clean_reason:=nullif(btrim(coalesce(p_reason,'')),'');
 if clean_reason is not null and char_length(clean_reason)>300 then
   return jsonb_build_object('ok',false,'code','INVALID_REASON');
 end if;
 if p_action='rejected' and (clean_reason is null or char_length(clean_reason)<5) then
   return jsonb_build_object('ok',false,'code','REASON_REQUIRED');
 end if;
 if p_action='approved_hold' and clean_reason is not null then
   return jsonb_build_object('ok',false,'code','INVALID_REASON');
 end if;

 select * into d from public.nara_social_post_drafts
   where id=p_draft and actor_user_id=p_actor for update;
 if not found then
   return jsonb_build_object('ok',false,'code','DRAFT_NOT_FOUND');
 end if;

 select * into previous_event from public.nara_social_post_draft_events
   where actor_user_id=p_actor and idempotency_key=p_key;
 if found then
   if previous_event.draft_id=p_draft and previous_event.action=p_action and
      previous_event.review_note is not distinct from clean_reason then
     return jsonb_build_object('ok',true,'idempotentReplay',true,
       'status',d.status,'action',p_action,'canPublish',false);
   end if;
   return jsonb_build_object('ok',false,'code','IDEMPOTENCY_CONFLICT');
 end if;

 target_status:=p_action;
 if d.status<>'pending_review' and not (d.status='approved_hold' and p_action='cancelled') then
   return jsonb_build_object('ok',false,'code','REVIEW_STATE_CONFLICT');
 end if;
 if p_action='approved_hold' and d.scheduled_at <= now()+interval '15 minutes' then
   return jsonb_build_object('ok',false,'code','TARGET_DATE_TOO_SOON');
 end if;
 update public.nara_social_post_drafts
 set status=target_status,updated_at=now()
 where id=d.id and actor_user_id=p_actor;
 insert into public.nara_social_post_draft_events(
  draft_id,actor_user_id,action,from_status,to_status,review_note,idempotency_key
 ) values(d.id,p_actor,p_action,d.status,target_status,clean_reason,p_key);
 return jsonb_build_object('ok',true,'idempotentReplay',false,
  'status',target_status,'action',p_action,'canPublish',false);
end;
$$;
revoke all on function public.nara_editorial_transition_qa(uuid,uuid,text,uuid,text)
 from public,anon,authenticated;
grant execute on function public.nara_editorial_transition_qa(uuid,uuid,text,uuid,text) to service_role;
-- Deliberately NO "approved for dispatch", "queued", "published" or worker state in SQL.
