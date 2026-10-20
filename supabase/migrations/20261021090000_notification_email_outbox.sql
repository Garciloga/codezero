-- F8 · Garciloga notification emails: opt-in preferences and backend-only outbox.
-- Additive and idempotent. Creating these tables sends nothing: delivery stays off
-- until CODEZERO_NOTIFICATION_EMAIL(_PRODUCTION) and the send-mode flags are set.
-- Apply to QA first (garciloga-qa), then to production with owner approval.
create table if not exists public.notification_email_preferences (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 opted_in boolean not null default false,
 enabled_types text[] not null default '{}',
 locale text not null default 'es' check (locale in ('es','en','pt','fr')),
 updated_at timestamptz not null default now(),
 constraint notification_email_preference_types check (
  enabled_types <@ array['assignment','review','weekly','invitation','ticket','message','mentoring','news']::text[]
 )
);
create table if not exists public.notification_email_outbox (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 event_key text not null check (length(event_key) between 1 and 160),
 category text not null check (category in ('assignment','review','weekly','invitation','ticket','message','mentoring','news')),
 status text not null default 'pending' check (status in ('pending','sending','accepted','simulated','suppressed','dead')),
 attempts integer not null default 0 check (attempts between 0 and 5),
 next_attempt_at timestamptz not null default now(),
 locked_at timestamptz,
 provider_id text,
 last_error_code text,
 accepted_at timestamptz,
 created_at timestamptz not null default now(),
 unique (user_id,event_key)
);
create index if not exists notification_email_outbox_pending_idx
 on public.notification_email_outbox (status,next_attempt_at,created_at);
create index if not exists notification_email_outbox_retention_idx
 on public.notification_email_outbox (created_at);

alter table public.notification_email_preferences enable row level security;
alter table public.notification_email_outbox enable row level security;
revoke all on public.notification_email_preferences, public.notification_email_outbox from public, anon, authenticated;
grant select on public.notification_email_preferences to authenticated;
grant all on public.notification_email_preferences, public.notification_email_outbox to service_role;
drop policy if exists notification_email_preferences_own_read on public.notification_email_preferences;
create policy notification_email_preferences_own_read
 on public.notification_email_preferences for select to authenticated
 using (user_id=(select auth.uid()));
-- No user-facing SELECT, INSERT, UPDATE, DELETE or policy for outbox. Backend only.
create or replace function public.claim_notification_email_batch(p_limit integer default 10)
returns setof public.notification_email_outbox
language sql security invoker set search_path='' as $fn$
 with batch as (
  select id from public.notification_email_outbox
  where attempts < 5 and next_attempt_at <= now() and
   (status='pending' or (status='sending' and locked_at < now()-interval '15 minutes'))
  order by created_at,id
  limit least(greatest(coalesce(p_limit,0),0),20)
  for update skip locked
 )
 update public.notification_email_outbox q
 set status='sending', attempts=attempts+1, locked_at=now(), last_error_code=null
 from batch where q.id=batch.id returning q.*;
$fn$;
revoke all on function public.claim_notification_email_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_notification_email_batch(integer) to service_role;
-- Operator-only retention cleanup after verifying external compliance retention rules:
-- DELETE FROM public.notification_email_outbox
-- WHERE created_at < now()-interval '30 days'
-- AND status IN ('accepted','simulated','suppressed','dead');
