-- Owner-only private artifacts associated with Harkat communication drafts.
-- Installed after the draft-only foundation; does not enable any message sending.
begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values (
 'harkat-communication-attachments',
 'harkat-communication-attachments',
 false,
 3145728,
 array[
  'application/pdf','image/png','image/jpeg','image/gif','image/webp',
  'text/plain','text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
 ]::text[]
) on conflict (id) do nothing;

create table if not exists public.harkat_communication_attachments (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.harkat_communication_campaigns(id) on delete cascade,
 storage_path text not null unique check (length(storage_path) between 20 and 300),
 filename text not null check (length(filename) between 1 and 160),
 mime_type text not null check (length(mime_type) between 1 and 150),
 file_size integer not null check (file_size between 1 and 3145728),
 is_inline boolean not null default false,
 content_id text unique check (content_id is null or content_id ~ '^[a-z0-9-]{1,64}$'),
 created_at timestamptz not null default now(),
 constraint harkat_inline_image_requires_cid
 check ((is_inline and content_id is not null and mime_type like 'image/%') or (not is_inline and content_id is null))
);
create index if not exists harkat_communication_attachments_campaign_idx
 on public.harkat_communication_attachments(campaign_id,created_at);

alter table public.harkat_communication_attachments enable row level security;
revoke all on public.harkat_communication_attachments from public,anon,authenticated;
grant select,insert,delete on public.harkat_communication_attachments to service_role;
-- The storage bucket remains private. There are deliberately no anon or
-- authenticated RLS policies for its objects; server service_role is required.
commit;
