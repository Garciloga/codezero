create table public.private_ticket_evidence_registry (
 owner_id uuid not null references auth.users,evidence_id uuid not null,storage_path text primary key,
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),state text not null default 'staged' check(state in ('staged','linked','cleanup','deleted')),
 created_at timestamptz not null default now(),ticket_id bigint references public.support_tickets,lease uuid,lease_until timestamptz,
 check(storage_path=owner_id::text||'/'||evidence_id::text||'.webp')
);
create index evidence_registry_owner_idx on public.private_ticket_evidence_registry(owner_id);
create index evidence_registry_ticket_idx on public.private_ticket_evidence_registry(ticket_id);
create index evidence_registry_cleanup_idx on public.private_ticket_evidence_registry(created_at) where state in ('staged','cleanup');
alter table public.private_ticket_evidence_registry enable row level security;
revoke all on public.private_ticket_evidence_registry from public,anon,authenticated;
grant all on public.private_ticket_evidence_registry to service_role;
create function public.stage_private_ticket_evidence(p_actor uuid,p_evidence_id uuid,p_sha256 text) returns text language plpgsql security invoker set search_path='' as $$
declare path text=p_actor::text||'/'||p_evidence_id::text||'.webp';
begin
 if not exists(select 1 from public.profiles where id=p_actor and status='active' and deleted_at is null) then raise exception 'FORBIDDEN';end if;
 insert into public.private_ticket_evidence_registry(owner_id,evidence_id,storage_path,sha256) values(p_actor,p_evidence_id,path,p_sha256);return path;
end $$;
alter function public.mutate_support_ticket(uuid,text,bigint,jsonb) rename to mutate_support_ticket_before_registry;
create function public.mutate_support_ticket(p_actor uuid,p_action text,p_ticket bigint default null,p_payload jsonb default '{}'::jsonb)
returns bigint language plpgsql security invoker set search_path='' as $$
declare path text;r public.private_ticket_evidence_registry;ticket bigint;
begin
 if p_action='create' and p_payload ? 'evidence_id' then
  path=p_actor::text||'/'||(p_payload->>'evidence_id')||'.webp';
  select * into r from public.private_ticket_evidence_registry where storage_path=path for update;
  -- In-flight requests from the previous release have no registry and are never auto-collected.
  if r.storage_path is not null and r.state not in ('staged','linked') then raise exception 'EVIDENCE_EXPIRED';end if;
 end if;
 ticket=public.mutate_support_ticket_before_registry(p_actor,p_action,p_ticket,p_payload);
 if r.storage_path is not null and exists(select 1 from public.support_tickets where id=ticket and user_id=p_actor and evidence_path=path) then
  update public.private_ticket_evidence_registry set state='linked',ticket_id=ticket where storage_path=path;
 end if;
 return ticket;
end $$;
create function public.claim_abandoned_ticket_evidence() returns setof public.private_ticket_evidence_registry language plpgsql security invoker set search_path='' as $$
declare r public.private_ticket_evidence_registry;
begin
 select * into r from public.private_ticket_evidence_registry x where (state='staged' and created_at<now()-interval '48 hours' or state='cleanup' and lease_until<now()) and not exists(select 1 from public.support_tickets t where t.evidence_path=x.storage_path) order by created_at for update skip locked limit 1;
 if r.storage_path is null then return;end if;
 update public.private_ticket_evidence_registry set state='cleanup',lease=gen_random_uuid(),lease_until=now()+interval '2 minutes' where storage_path=r.storage_path returning * into r;return next r;
end $$;
create function public.finish_abandoned_ticket_evidence(p_path text,p_lease uuid) returns void language sql security invoker set search_path='' as $$
 update public.private_ticket_evidence_registry set state='deleted',lease=null,lease_until=null where storage_path=p_path and lease=p_lease and state='cleanup';
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('private-file-recovery','private-file-recovery',false,2097152,array['image/webp']) on conflict(id) do update set public=false,file_size_limit=2097152,allowed_mime_types=array['image/webp'];
create table public.private_file_recovery (
 id uuid primary key default gen_random_uuid(),source_id uuid not null,source_bucket text not null check(source_bucket in ('profile-photos','company-brand','support-ticket-evidence')),
 source_path text not null,source_updated_at timestamptz not null,sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 archive_path text not null,bytes integer not null check(bytes between 1 and 2097152),
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '30 days',restored_at timestamptz,
 unique(source_id,source_updated_at),check(archive_path=source_id::text||'/'||sha256||'.webp')
);
create index private_file_recovery_archive_idx on public.private_file_recovery(archive_path);
create index private_file_recovery_expiry_idx on public.private_file_recovery(expires_at);
alter table public.private_file_recovery enable row level security;
revoke all on public.private_file_recovery from public,anon,authenticated;
grant all on public.private_file_recovery to service_role;
create function public.private_file_backup_candidates(p_limit integer default 20) returns table(id uuid,bucket_id text,name text,updated_at timestamptz) language sql stable security invoker set search_path='' as $$
 select o.id,o.bucket_id,o.name,o.updated_at from storage.objects o where o.bucket_id in ('profile-photos','company-brand','support-ticket-evidence') and not exists(select 1 from public.private_file_recovery r where r.source_id=o.id and r.source_updated_at=o.updated_at and r.expires_at>now()) order by o.updated_at,o.id limit least(100,greatest(1,p_limit));
$$;
create function public.private_file_source_version(p_id uuid) returns timestamptz language sql stable security invoker set search_path='' as $$select updated_at from storage.objects where id=p_id$$;
revoke all on function public.stage_private_ticket_evidence(uuid,uuid,text),public.mutate_support_ticket(uuid,text,bigint,jsonb),public.claim_abandoned_ticket_evidence(),public.finish_abandoned_ticket_evidence(text,uuid),public.private_file_backup_candidates(integer),public.private_file_source_version(uuid) from public,anon,authenticated;
grant execute on function public.stage_private_ticket_evidence(uuid,uuid,text),public.mutate_support_ticket(uuid,text,bigint,jsonb),public.claim_abandoned_ticket_evidence(),public.finish_abandoned_ticket_evidence(text,uuid),public.private_file_backup_candidates(integer),public.private_file_source_version(uuid) to service_role;
alter table public.private_file_recovery add column state text not null default 'pending' check(state in ('pending','ready'));
create table public.private_file_worker_lease(singleton boolean primary key default true check(singleton),token uuid not null,expires_at timestamptz not null);
alter table public.private_file_worker_lease enable row level security;
revoke all on public.private_file_worker_lease from public,anon,authenticated;
grant all on public.private_file_worker_lease to service_role;
create function public.claim_private_file_worker() returns uuid language plpgsql security invoker set search_path='' as $$
declare claimed uuid;
begin
 insert into public.private_file_worker_lease(singleton,token,expires_at) values(true,gen_random_uuid(),now()+interval '10 minutes') on conflict(singleton) do update set token=excluded.token,expires_at=excluded.expires_at where public.private_file_worker_lease.expires_at<now() returning token into claimed;return claimed;
end $$;
create function public.release_private_file_worker(p_token uuid) returns void language sql security invoker set search_path='' as $$delete from public.private_file_worker_lease where token=p_token$$;
revoke all on function public.claim_private_file_worker(),public.release_private_file_worker(uuid) from public,anon,authenticated;
grant execute on function public.claim_private_file_worker(),public.release_private_file_worker(uuid) to service_role;
create or replace function public.private_file_backup_candidates(p_limit integer default 20) returns table(id uuid,bucket_id text,name text,updated_at timestamptz) language sql stable security invoker set search_path='' as $$
 select o.id,o.bucket_id,o.name,o.updated_at from storage.objects o where o.bucket_id in ('profile-photos','company-brand','support-ticket-evidence') and not exists(select 1 from public.private_file_recovery r where r.source_id=o.id and r.source_updated_at=o.updated_at and r.expires_at>now() and r.state='ready') order by o.updated_at,o.id limit least(100,greatest(1,p_limit));
$$;
