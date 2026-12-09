-- Bloque 9 · Favoritos móviles sincronizados entre dispositivos (aditiva).
-- Cada persona guarda sus accesos rápidos por contexto (organización o personal).
-- Solo la propia persona puede leer o escribir su fila (RLS por auth.uid()).
create table if not exists public.user_mobile_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null,
  hrefs text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, scope),
  constraint user_mobile_favorites_scope_check check (scope = 'personal' or scope ~ '^[0-9a-f-]{36}$'),
  constraint user_mobile_favorites_size_check check (cardinality(hrefs) <= 4)
);
alter table public.user_mobile_favorites enable row level security;
drop policy if exists user_mobile_favorites_own_select on public.user_mobile_favorites;
create policy user_mobile_favorites_own_select on public.user_mobile_favorites
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists user_mobile_favorites_own_insert on public.user_mobile_favorites;
create policy user_mobile_favorites_own_insert on public.user_mobile_favorites
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists user_mobile_favorites_own_update on public.user_mobile_favorites;
create policy user_mobile_favorites_own_update on public.user_mobile_favorites
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.user_mobile_favorites from anon;
grant select, insert, update on public.user_mobile_favorites to authenticated;
