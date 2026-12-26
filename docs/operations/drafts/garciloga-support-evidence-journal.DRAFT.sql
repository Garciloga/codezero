-- DRAFT ONLY — support-owned journal, not a production migration.
-- Apply only AFTER 20261015120000_support_ticket_module_evidence.sql in
-- a disposable database. No storage deletion or cross-domain mutations.
begin;
create table if not exists public.support_evidence_upload_journal (
  owner_id uuid not null references auth.users(id) on delete cascade,
  evidence_id uuid not null,
  storage_path text not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  primary key(owner_id,evidence_id),
  unique(storage_path),
  constraint support_evidence_journal_path_check check (
    storage_path = owner_id::text || '/' || evidence_id::text || '.webp'
  )
);
create index if not exists support_evidence_journal_age_idx
  on public.support_evidence_upload_journal(created_at,owner_id,evidence_id);
alter table public.support_evidence_upload_journal enable row level security;
revoke all on public.support_evidence_upload_journal from public,anon,authenticated;
grant select,insert on public.support_evidence_upload_journal to service_role;

create or replace function public.register_support_evidence_upload(
  p_actor uuid, p_evidence_id uuid, p_sha256 text
) returns text language plpgsql security invoker set search_path = '' as $$
declare v_path text;
        v_saved public.support_evidence_upload_journal%rowtype;
begin
  if p_actor is null or p_evidence_id is null or p_sha256 is null
     or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_EVIDENCE_REGISTRATION';
  end if;
  if not exists(select 1 from public.profiles
                where id=p_actor and status='active') then
    raise exception 'FORBIDDEN';
  end if;
  v_path := p_actor::text || '/' || p_evidence_id::text || '.webp';
  insert into public.support_evidence_upload_journal(
    owner_id,evidence_id,storage_path,sha256
  ) values(p_actor,p_evidence_id,v_path,p_sha256)
    on conflict (owner_id,evidence_id) do nothing;
  select * into v_saved from public.support_evidence_upload_journal
    where owner_id=p_actor and evidence_id=p_evidence_id;
  if v_saved.storage_path is distinct from v_path
     or v_saved.sha256 is distinct from p_sha256 then
    raise exception 'EVIDENCE_REGISTRATION_CONFLICT';
  end if;
  return v_path;
end;
$$;
revoke all on function public.register_support_evidence_upload(uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function public.register_support_evidence_upload(uuid,uuid,text)
  to service_role;
commit;
