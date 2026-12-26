-- Owner-controlled, expiring client demo links. This table holds no customer data.
-- Access is server-only: no anon or authenticated Data API permissions.
create table if not exists public.client_demo_share_links (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 2 and 90),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  views integer not null default 0 check (views >= 0),
  last_viewed_at timestamptz,
  constraint client_demo_valid_expiry check (expires_at > created_at)
);
create index if not exists client_demo_share_links_created_idx
  on public.client_demo_share_links (created_at desc);
create index if not exists client_demo_share_links_expiry_idx
  on public.client_demo_share_links (expires_at)
  where revoked_at is null;

alter table public.client_demo_share_links enable row level security;
revoke all on public.client_demo_share_links from anon, authenticated;
grant select, insert, update on public.client_demo_share_links to service_role;

-- Atomic consume: revoked/expired links never increment or grant entry.
-- SECURITY INVOKER + service_role-only EXECUTE; no public function access.
create or replace function public.claim_client_demo_visit(p_id uuid)
returns table(link_id uuid, link_label text, link_expires_at timestamptz)
language sql volatile security invoker set search_path = ''
as $$
  update public.client_demo_share_links as l
  set views = l.views + 1, last_viewed_at = now()
  where l.id = p_id
    and l.revoked_at is null
    and l.expires_at > now()
  returning l.id, l.label, l.expires_at;
$$;
revoke all on function public.claim_client_demo_visit(uuid) from public, anon, authenticated;
grant execute on function public.claim_client_demo_visit(uuid) to service_role;
