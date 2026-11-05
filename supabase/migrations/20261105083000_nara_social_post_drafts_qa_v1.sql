-- Nara Copilot: durable review-only Meta drafts, strictly owner-scoped by server code.
-- QA applied first. NO publishing worker, Meta mutation, cron, or production activation.
create table if not exists public.nara_social_post_drafts (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'meta' check (provider='meta'),
  network text not null check (network in ('facebook','instagram')),
  selected_page_id text not null check (selected_page_id ~ '^[1-9][0-9]{3,29}$'),
  selected_ig_id text check (selected_ig_id is null or selected_ig_id ~ '^[1-9][0-9]{3,29}$'),
  caption text not null check (char_length(btrim(caption)) between 1 and 2200),
  media_url text check (media_url is null or length(media_url) between 12 and 2048),
  scheduled_at timestamptz not null,
  status text not null default 'pending_review' check (status in ('pending_review','cancelled')),
  idempotency_key uuid not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(actor_user_id,idempotency_key),
  constraint nara_draft_instagram_requires_media check (
    network <> 'instagram' or (selected_ig_id is not null and media_url is not null)
  ),
  constraint nara_draft_facebook_no_ig_binding check (
    network <> 'facebook' or selected_ig_id is null
  )
);
create index if not exists nara_social_post_drafts_actor_time_idx
  on public.nara_social_post_drafts(actor_user_id,scheduled_at desc);
create index if not exists nara_social_post_drafts_review_idx
  on public.nara_social_post_drafts(actor_user_id,status,created_at desc);
alter table public.nara_social_post_drafts enable row level security;
revoke all on table public.nara_social_post_drafts from public,anon,authenticated;
grant select,insert,update,delete on table public.nara_social_post_drafts to service_role;
-- No RLS policies. Owner-only routes use the service-role client after verifying auth and role.
-- The only statuses are pending_review/cancelled; an accidental job runner cannot find a publishable status.
