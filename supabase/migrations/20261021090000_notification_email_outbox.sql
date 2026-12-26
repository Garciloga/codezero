-- F8 · Garciloga notification emails (workstream/notification-service): opt-in preferences,
-- tenant-scoped outbox, templates, audit events, receipts, quotas and suppressions.
-- Additive and idempotent. Creating these objects sends nothing: delivery stays off until
-- CODEZERO_NOTIFICATION_EMAIL(_PRODUCTION) and the send-mode flags are set.
-- Requires PostgreSQL 15+ (UNIQUE NULLS NOT DISTINCT). Apply to garciloga-qa first.
create table if not exists public.notification_email_preferences (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 opted_in boolean not null default false,
 enabled_types text[] not null default '{}',
 locale text not null default 'es' check(locale in ('es','en','pt','fr')),
 updated_at timestamptz not null default now(),
 constraint notification_email_preference_types check(
  enabled_types <@ array['assignment','review','weekly','invitation','ticket','message','mentoring','news']::text[]
 )
);
create table if not exists public.notification_email_outbox (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 organization_id uuid references public.organizations(id),
 event_key text not null check(length(event_key) between 1 and 160),
 category text not null check(category in ('assignment','review','weekly','invitation','ticket','message','mentoring','news')),
 status text not null default 'pending' check(status in ('pending','sending','accepted','simulated','suppressed','dead')),
 attempts integer not null default 0 check(attempts between 0 and 5),
 scheduled_for timestamptz not null default now(),
 next_attempt_at timestamptz not null default now(),
 locked_at timestamptz,
 provider_call_started_at timestamptz,
 provider_id text check(provider_id is null or provider_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$'),
 last_error_code text check(last_error_code is null or length(last_error_code)<=64),
 accepted_at timestamptz,
 created_at timestamptz not null default now(),
 constraint notification_email_outbox_tenant_event_key unique nulls not distinct(user_id,organization_id,event_key)
);
create index if not exists notification_email_outbox_pending_idx
 on public.notification_email_outbox(status,next_attempt_at,scheduled_for,created_at);
create index if not exists notification_email_outbox_org_idx
 on public.notification_email_outbox(organization_id,created_at desc);
create index if not exists notification_email_outbox_retention_idx on public.notification_email_outbox(created_at);
create table if not exists public.notification_email_templates (
 organization_id uuid not null references public.organizations(id),
 category text not null check(category in ('assignment','review','weekly','invitation','ticket','message','mentoring','news')),
 locale text not null check(locale in ('es','en','pt','fr')),
 subject text not null check(length(subject) between 4 and 120 and position('<' in subject)=0 and position('>' in subject)=0),
 body text not null check(length(body) between 8 and 600 and position('<' in body)=0 and position('>' in body)=0),
 updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now(),
 primary key(organization_id,category,locale)
);
create table if not exists public.notification_email_events (
 id bigint generated always as identity primary key,
 job_id uuid not null references public.notification_email_outbox(id) on delete cascade,
 attempt_no integer not null check(attempt_no between 1 and 5),
 status text not null check(status in ('sending','pending','accepted','simulated','suppressed','dead')),
 error_code text check(error_code is null or length(error_code)<=64),
 occurred_at timestamptz not null default now(),
 unique(job_id,attempt_no,status)
);
create index if not exists notification_email_events_job_idx on public.notification_email_events(job_id,occurred_at desc);
alter table public.notification_email_preferences enable row level security;
alter table public.notification_email_outbox enable row level security;
alter table public.notification_email_templates enable row level security;
alter table public.notification_email_events enable row level security;
revoke all on public.notification_email_preferences,public.notification_email_outbox,public.notification_email_templates,public.notification_email_events from public,anon,authenticated;
grant select on public.notification_email_preferences to authenticated;
grant all on public.notification_email_preferences,public.notification_email_outbox,public.notification_email_templates,public.notification_email_events to service_role;
grant usage,select on sequence public.notification_email_events_id_seq to service_role;
drop policy if exists notification_email_preferences_own_read on public.notification_email_preferences;
create policy notification_email_preferences_own_read on public.notification_email_preferences
 for select to authenticated using(user_id=(select auth.uid()));
-- Outbox, event log and organization templates are backend-only. Admin authorization is checked server-side.
create or replace function public.claim_notification_email_batch(p_limit integer default 10)
returns setof public.notification_email_outbox
language sql security invoker set search_path='' as $fn$
 with exhausted as (
  update public.notification_email_outbox q
   set status='dead',locked_at=null,
    last_error_code=case when q.provider_call_started_at is not null
     then 'SEND_OUTCOME_UNKNOWN' else 'LEASE_EXPIRED' end
  where q.status='sending'
   and (q.attempts>=5 or q.provider_call_started_at is not null)
   and q.locked_at<now()-interval '15 minutes'
  returning q.id,q.attempts,q.last_error_code
 ), exhaustion_events as (
  insert into public.notification_email_events(job_id,attempt_no,status,error_code)
  select id,attempts,'dead',last_error_code from exhausted on conflict do nothing returning id
 ), batch as (
  select id from public.notification_email_outbox
  where attempts<5 and scheduled_for<=now() and next_attempt_at<=now()
   and (status='pending' or (status='sending' and provider_call_started_at is null
    and locked_at<now()-interval '15 minutes'))
  order by next_attempt_at,created_at,id
  limit least(greatest(coalesce(p_limit,0),0),20)
  for update skip locked
 ), claimed as (
  update public.notification_email_outbox q
   set status='sending',attempts=attempts+1,locked_at=now(),last_error_code=null
  from batch where q.id=batch.id returning q.*
 ), claim_events as (
  insert into public.notification_email_events(job_id,attempt_no,status)
  select id,attempts,'sending' from claimed on conflict do nothing returning id
 )
 select * from claimed;
$fn$;
create or replace function public.finish_notification_email_attempt(
 p_id uuid,p_attempt integer,p_status text,p_error_code text default null,
 p_provider_id text default null,p_next_attempt_at timestamptz default null
) returns boolean language plpgsql security invoker set search_path='' as $fn$
declare updated_id uuid;
begin
 if p_status not in ('pending','accepted','simulated','suppressed','dead')
  or p_attempt not between 1 and 5
  or (p_error_code is not null and (length(p_error_code)>64 or p_error_code !~ '^[A-Z0-9_]+$'))
  or (p_status='accepted' and (p_provider_id is null or p_provider_id !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$'))
  or (p_status='pending' and (p_next_attempt_at is null or p_next_attempt_at<=now() or p_next_attempt_at>now()+interval '7 hours'))
 then raise exception 'INVALID_NOTIFICATION_TRANSITION';end if;
 update public.notification_email_outbox q
  set status=p_status,locked_at=null,last_error_code=p_error_code,
   provider_call_started_at=case when p_status='pending' then null else q.provider_call_started_at end,
   provider_id=case when p_status='accepted' then p_provider_id else q.provider_id end,
   accepted_at=case when p_status='accepted' then now() else q.accepted_at end,
   next_attempt_at=coalesce(p_next_attempt_at,q.next_attempt_at)
 where q.id=p_id and q.status='sending' and q.attempts=p_attempt
  and q.locked_at>now()-interval '15 minutes'
  -- Real provider acceptance requires the durable pre-send marker and quota.
  -- Dry-run completion must never be used to disguise an external call.
  and (p_status<>'accepted' or q.provider_call_started_at is not null)
  and (p_status<>'simulated' or q.provider_call_started_at is null)
  -- A started provider request may be requeued only after an explicit,
  -- retryable 429 response, never when its acceptance is uncertain.
  and (p_status<>'pending' or q.provider_call_started_at is null
   or p_error_code='PROVIDER_TEMPORARY')
 returning q.id into updated_id;
 if updated_id is null then return false;end if;
 insert into public.notification_email_events(job_id,attempt_no,status,error_code)
  values(updated_id,p_attempt,p_status,p_error_code);
 return true;
end $fn$;
revoke all on function public.claim_notification_email_batch(integer),
 public.finish_notification_email_attempt(uuid,integer,text,text,text,timestamptz)
 from public,anon,authenticated;
grant execute on function public.claim_notification_email_batch(integer),
 public.finish_notification_email_attempt(uuid,integer,text,text,text,timestamptz) to service_role;
-- Retention pending privacy approval. Keep terminal rows for >=30d in local QA only.
-- No network calls or external message delivery are performed by this DRAFT.

-- Offline QA receipts: NOT a provider webhook handler. Only the local signed internal QA API may invoke.
alter table public.notification_email_outbox drop constraint if exists notification_email_outbox_status_check;
alter table public.notification_email_outbox add constraint notification_email_outbox_status_check
 check(status in ('pending','sending','accepted','simulated','suppressed','dead','delivered','bounced','complained'));
alter table public.notification_email_events drop constraint if exists notification_email_events_status_check;
alter table public.notification_email_events add constraint notification_email_events_status_check
 check(status in ('sending','pending','accepted','simulated','suppressed','dead','delivered','bounced','complained'));
-- A provider message ID must resolve to at most one job, even under concurrent receipts.
create unique index if not exists notification_email_outbox_provider_unique_idx
 on public.notification_email_outbox(provider_id) where provider_id is not null;
create table if not exists public.notification_email_receipts(
 event_id text primary key check(event_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$'),
 job_id uuid not null references public.notification_email_outbox(id) on delete cascade,
 status text not null check(status in ('delivered','bounced','complained')),
 received_at timestamptz not null default now()
);
create index if not exists notification_email_receipts_job_idx on public.notification_email_receipts(job_id,received_at desc);
alter table public.notification_email_receipts enable row level security;
revoke all on public.notification_email_receipts from public,anon,authenticated;
grant all on public.notification_email_receipts to service_role;

create or replace function public.record_notification_email_receipt(
 p_event_id text,p_provider_id text,p_status text
) returns boolean language plpgsql security invoker set search_path='' as $fn$
declare current_id uuid; current_status text; current_attempt integer; current_user_id uuid; inserted_event text;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'FORBIDDEN';end if;
 if p_status not in ('delivered','bounced','complained')
  or p_provider_id is null or p_provider_id !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$'
  or p_event_id is null or p_event_id !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$'
 then raise exception 'INVALID_RECEIPT';end if;
 select id,status,attempts,user_id into current_id,current_status,current_attempt,current_user_id
 from public.notification_email_outbox
 where provider_id=p_provider_id and status in ('accepted','delivered','bounced','complained')
 for update;
 if current_id is null then return false;end if;
 insert into public.notification_email_receipts(event_id,job_id,status)
 values(p_event_id,current_id,p_status) on conflict(event_id) do nothing
 returning event_id into inserted_event;
 if inserted_event is null then return false;end if;
 if (case current_status when 'accepted' then 0 when 'delivered' then 1 when 'bounced' then 2 else 3 end)
    >= (case p_status when 'delivered' then 1 when 'bounced' then 2 else 3 end) then return false;end if;
 update public.notification_email_outbox set status=p_status where id=current_id;
 insert into public.notification_email_events(job_id,attempt_no,status)
 values(current_id,current_attempt,p_status) on conflict do nothing;
 if p_status in ('bounced','complained') then
  insert into public.notification_email_suppressions(user_id,reason)
  values(current_user_id,p_status)
  on conflict(user_id) do update set
   reason=case when public.notification_email_suppressions.reason='complained' or excluded.reason='complained'
    then 'complained' else 'bounced' end;
 end if;
 return true;
end $fn$;
revoke all on function public.record_notification_email_receipt(text,text,text) from public,anon,authenticated;
grant execute on function public.record_notification_email_receipt(text,text,text) to service_role;

-- Atomic per-user UTC daily attempt quota. Each retry is a new outbound attempt;
-- repeating the SAME claim does not consume quota twice.
create table if not exists public.notification_email_daily_quota(
 user_id uuid not null references public.profiles(id) on delete cascade,
 quota_day date not null,
 reserved_count integer not null check(reserved_count between 0 and 10),
 primary key(user_id,quota_day)
);
create table if not exists public.notification_email_quota_reservations(
 job_id uuid not null references public.notification_email_outbox(id) on delete cascade,
 attempt_no integer not null check(attempt_no between 1 and 5),
 user_id uuid not null references public.profiles(id) on delete cascade,
 quota_day date not null,
 created_at timestamptz not null default now(),
 primary key(job_id,attempt_no)
);
create index if not exists notification_email_quota_reservations_retention_idx
 on public.notification_email_quota_reservations(quota_day,user_id);
alter table public.notification_email_daily_quota enable row level security;
alter table public.notification_email_quota_reservations enable row level security;
revoke all on public.notification_email_daily_quota,public.notification_email_quota_reservations
 from public,anon,authenticated;
grant all on public.notification_email_daily_quota,public.notification_email_quota_reservations to service_role;
create or replace function public.reserve_notification_email_quota(
 p_id uuid,p_attempt integer
) returns text language plpgsql security invoker set search_path='' as $fn$
declare actor_id uuid; utc_day date; tally integer; lease_started timestamptz;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'FORBIDDEN';end if;
 if p_id is null or p_attempt not between 1 and 5 then raise exception 'INVALID_QUOTA_REQUEST';end if;
 -- Lock the exact attempt first. The worker must NOT contact the provider when
 -- its 15-minute lease has expired or another worker has reclaimed this job.
 select q.locked_at into lease_started
 from public.notification_email_outbox q
 where q.id=p_id and q.attempts=p_attempt and q.status='sending'
 for update;
 if lease_started is null or lease_started<=now()-interval '15 minutes'
 then return 'stale_claim';end if;
 -- Recheck consent, activity, tenant membership and suppression inside the quota
 -- transaction, not only in application-level snapshots before rendering.
 select q.user_id into actor_id
 from public.notification_email_outbox q
 join public.notification_email_preferences pref on pref.user_id=q.user_id
 join public.profiles profile on profile.id=q.user_id
 where q.id=p_id and q.attempts=p_attempt and q.status='sending'
  and pref.opted_in and q.category=any(pref.enabled_types)
  and profile.status='active'
  and not exists (
   select 1 from public.notification_email_suppressions blocked
   where blocked.user_id=q.user_id
  )
  and (q.organization_id is null or exists (
   select 1 from public.organization_memberships m
   join public.organizations o on o.id=m.organization_id
   where m.organization_id=q.organization_id and m.user_id=q.user_id
    and m.active and o.active
  ))
 for update of q;
 if actor_id is null then return 'ineligible';end if;
 if exists(
  select 1 from public.notification_email_quota_reservations
  where job_id=p_id and attempt_no=p_attempt
 ) then return 'reserved';end if;
 utc_day := (now() at time zone 'UTC')::date;
 -- ON CONFLICT's row lock guarantees atomicity across different jobs for one user.
 insert into public.notification_email_daily_quota(user_id,quota_day,reserved_count)
 values(actor_id,utc_day,1)
 on conflict(user_id,quota_day) do update
 set reserved_count=public.notification_email_daily_quota.reserved_count+1
 where public.notification_email_daily_quota.reserved_count<10
 returning reserved_count into tally;
 if tally is null then return 'quota_exhausted';end if;
 insert into public.notification_email_quota_reservations(job_id,attempt_no,user_id,quota_day)
 values(p_id,p_attempt,actor_id,utc_day);
 return 'reserved';
end $fn$;
revoke all on function public.reserve_notification_email_quota(uuid,integer) from public,anon,authenticated;
grant execute on function public.reserve_notification_email_quota(uuid,integer) to service_role;
-- Daily counters and reservations require an approved retention schedule.

-- Suppress future mail for a user after a known bounce or complaint.
-- The block is not removed by re-consenting; requires an independently audited remediation workflow.
create table if not exists public.notification_email_suppressions(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 reason text not null check(reason in ('bounced','complained')),
 created_at timestamptz not null default now()
);
alter table public.notification_email_suppressions enable row level security;
revoke all on public.notification_email_suppressions from public,anon,authenticated;
grant all on public.notification_email_suppressions to service_role;

-- Cancel undelivered, never-claimed scheduled emails. No cross-user cancellation.
-- A job already claimed (including an expired lease) must be handled by the worker.
alter table public.notification_email_outbox drop constraint if exists notification_email_outbox_status_check;
alter table public.notification_email_outbox add constraint notification_email_outbox_status_check
 check(status in ('pending','sending','accepted','simulated','suppressed','dead','delivered','bounced','complained','cancelled'));
alter table public.notification_email_events drop constraint if exists notification_email_events_status_check;
alter table public.notification_email_events add constraint notification_email_events_status_check
 check(status in ('sending','pending','accepted','simulated','suppressed','dead','delivered','bounced','complained','cancelled'));
alter table public.notification_email_events drop constraint if exists notification_email_events_attempt_no_check;
alter table public.notification_email_events add constraint notification_email_events_attempt_no_check
 check((attempt_no=0 and status='cancelled')
   or (attempt_no between 1 and 5 and status<>'cancelled'));
create or replace function public.cancel_notification_email_job(p_user uuid,p_job uuid)
returns boolean language plpgsql security invoker set search_path='' as $fn$
declare cancelled_id uuid;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'FORBIDDEN';end if;
 if p_user is null or p_job is null then return false;end if;
 update public.notification_email_outbox
 set status='cancelled',locked_at=null,last_error_code=null
 where id=p_job and user_id=p_user and status='pending' and attempts=0
  and scheduled_for>now()
 returning id into cancelled_id;
 if cancelled_id is null then return false;end if;
 insert into public.notification_email_events(job_id,attempt_no,status)
 values(cancelled_id,0,'cancelled');
 return true;
end $fn$;
revoke all on function public.cancel_notification_email_job(uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.cancel_notification_email_job(uuid,uuid) to service_role;

-- A sent-but-unacknowledged provider call is NOT automatically eligible for replay.
-- The first worker marks the attempt immediately before touching external mail.
-- After a crashed/expired worker, claim_notification_email_batch sends that work to
-- dead-letter with SEND_OUTCOME_UNKNOWN for manual reconciliation, not a second email.
create or replace function public.begin_notification_email_provider_call(
 p_id uuid,p_attempt integer
) returns text language plpgsql security invoker set search_path='' as $fn$
declare updated_id uuid;
begin
 if current_setting('role',true) is distinct from 'service_role' then
  raise exception 'FORBIDDEN';end if;
 if p_id is null or p_attempt not between 1 and 5 then return 'stale_claim';end if;
 -- Recheck revocation AFTER the daily quota reservation, immediately before
 -- allowing the irreversible provider call. This does not guarantee that a
 -- concurrent opt-out cannot occur after this transaction commits.
 update public.notification_email_outbox q
 set provider_call_started_at=now()
 where q.id=p_id and q.attempts=p_attempt and q.status='sending'
  and q.provider_call_started_at is null
  and q.locked_at>now()-interval '15 minutes'
  and exists(
   select 1 from public.notification_email_quota_reservations r
   where r.job_id=q.id and r.attempt_no=p_attempt and r.user_id=q.user_id
  )
  and exists(
   select 1 from public.notification_email_preferences pref
   join public.profiles p on p.id=pref.user_id
   where pref.user_id=q.user_id and pref.opted_in
    and q.category=any(pref.enabled_types) and p.status='active'
  )
  and not exists(
   select 1 from public.notification_email_suppressions blocked
   where blocked.user_id=q.user_id
  )
  and (q.organization_id is null or exists(
   select 1 from public.organization_memberships m
   join public.organizations o on o.id=m.organization_id
   where m.organization_id=q.organization_id and m.user_id=q.user_id
    and m.active and o.active
  ))
 returning q.id into updated_id;
 if updated_id is not null then return 'started';end if;
 -- If this is still the same valid, unstarted claim, consent or membership
 -- must have changed after quota reservation. Do not call the provider.
 if exists(
  select 1 from public.notification_email_outbox q
  where q.id=p_id and q.attempts=p_attempt and q.status='sending'
   and q.provider_call_started_at is null
   and q.locked_at>now()-interval '15 minutes'
   and exists(
    select 1 from public.notification_email_quota_reservations r
    where r.job_id=q.id and r.attempt_no=p_attempt and r.user_id=q.user_id
   )
 ) then return 'ineligible';end if;
 return 'stale_claim';
end $fn$;
revoke all on function public.begin_notification_email_provider_call(uuid,integer)
 from public,anon,authenticated;
grant execute on function public.begin_notification_email_provider_call(uuid,integer) to service_role;
