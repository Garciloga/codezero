-- Bloque 5 · 5.4 · API de empresa v1 (solo lectura). Additive y apagada salvo GARCILOGA_PUBLIC_API=1.
-- Las llaves se guardan solo como hash SHA-256; el valor completo se muestra una única vez al crearla.
-- Cada uso queda auditado. No activa proveedores externos ni escritura desde la API.

create table public.organization_api_keys(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 3 and 80),
 prefix text not null check(prefix ~ '^gk_[a-z0-9]{8}$'),
 key_hash text not null unique check(key_hash ~ '^[0-9a-f]{64}$'),
 scopes text[] not null check(cardinality(scopes) between 1 and 5 and scopes <@ array['progress.read','assignments.read']),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 last_used_at timestamptz,
 expires_at timestamptz not null check(expires_at<=created_at+interval '366 days'),
 revoked_at timestamptz, revoked_by uuid references public.profiles(id)
);
create index organization_api_keys_org on public.organization_api_keys(organization_id,created_at desc);

create table public.organization_api_requests(
 id bigint generated always as identity primary key,
 key_id uuid not null references public.organization_api_keys(id) on delete cascade,
 organization_id uuid not null,
 endpoint text not null check(length(endpoint)<=120),
 status integer not null check(status between 100 and 599),
 request_id text check(length(request_id)<=80),
 created_at timestamptz not null default now()
);
create index organization_api_requests_key on public.organization_api_requests(key_id,created_at desc);
create index organization_api_requests_retention on public.organization_api_requests(created_at);

alter table public.organization_api_keys enable row level security;
alter table public.organization_api_requests enable row level security;
revoke all on public.organization_api_keys,public.organization_api_requests from public,anon,authenticated;
grant all on public.organization_api_keys,public.organization_api_requests to service_role;

create function public.create_api_key(p_org uuid,p_actor uuid,p_name text,p_prefix text,p_hash text,p_scopes text[],p_days integer) returns uuid language plpgsql security invoker set search_path='' as $$
declare k uuid;
begin
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in('owner','admin')) then raise exception 'FORBIDDEN'; end if;
 if p_days not between 1 and 365 then raise exception 'INVALID_EXPIRY'; end if;
 if (select count(*) from public.organization_api_keys where organization_id=p_org and revoked_at is null and expires_at>now())>=10 then raise exception 'TOO_MANY_KEYS'; end if;
 insert into public.organization_api_keys(organization_id,name,prefix,key_hash,scopes,created_by,expires_at) values(p_org,p_name,p_prefix,p_hash,p_scopes,p_actor,now()+make_interval(days=>p_days)) returning id into k;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'api_key_created',jsonb_build_object('key',k,'prefix',p_prefix,'scopes',p_scopes));
 return k;
end $$;
create function public.revoke_api_key(p_org uuid,p_actor uuid,p_key uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in('owner','admin')) then raise exception 'FORBIDDEN'; end if;
 update public.organization_api_keys set revoked_at=now(),revoked_by=p_actor where id=p_key and organization_id=p_org and revoked_at is null;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'api_key_revoked',jsonb_build_object('key',p_key));
end $$;
-- Autenticar por hash: solo llaves vigentes de organizaciones activas. Devuelve organización y alcances.
create function public.authenticate_api_key(p_hash text) returns table(key_id uuid,organization_id uuid,scopes text[]) language plpgsql security invoker set search_path='' as $$
begin
 return query update public.organization_api_keys k set last_used_at=now()
  from public.organizations o where k.key_hash=p_hash and k.revoked_at is null and k.expires_at>now() and o.id=k.organization_id and o.active
  returning k.id,k.organization_id,k.scopes;
end $$;
revoke all on function public.create_api_key(uuid,uuid,text,text,text,text[],integer),public.revoke_api_key(uuid,uuid,uuid),public.authenticate_api_key(text) from public,anon,authenticated;
grant execute on function public.create_api_key(uuid,uuid,text,text,text,text[],integer),public.revoke_api_key(uuid,uuid,uuid),public.authenticate_api_key(text) to service_role;
