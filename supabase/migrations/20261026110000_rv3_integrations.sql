-- RV-3 · EXP-ENT-08 Connect avanzado (adelanta EXP-GRW-01): SCIM 2.0, webhooks firmados, BambooHR (HRIS),
-- HubSpot (CRM para Partner Academy), importación opcional de ocupado/libre desde ICS y SSO por dominio
-- verificado. Additive. Secretos de terceros cifrados en la aplicación (AES-256-GCM) y nunca legibles por
-- clientes. Toda escritura pasa por funciones service_role con permisos revalidados y auditoría.

-- ───────────── SCIM 2.0 ─────────────
create table public.scim_tokens(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 prefix text not null check(prefix ~ '^scim_[a-z0-9]{6}$'),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 last_used_at timestamptz,
 revoked_at timestamptz
);
create index scim_tokens_org on public.scim_tokens(organization_id) where revoked_at is null;

create table public.scim_identities(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_name text not null check(user_name=lower(user_name) and length(user_name) between 3 and 200),
 external_id text check(external_id is null or length(external_id)<=200),
 display_name text check(display_name is null or length(display_name)<=200),
 invitation_id uuid references public.organization_invitations(id) on delete set null,
 user_id uuid,
 active boolean not null default true,
 source text not null default 'scim' check(source in('scim','bamboohr')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(organization_id,user_name)
);
create index scim_identities_external on public.scim_identities(organization_id,external_id);

-- ───────────── Webhooks firmados ─────────────
create table public.organization_webhooks(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 label text not null check(length(label) between 2 and 80),
 url text not null check(length(url) between 12 and 600 and url ~ '^https://'),
 secret_enc text not null check(length(secret_enc) between 20 and 400),
 events text[] not null check(cardinality(events) between 1 and 6 and events <@ array['member.joined','member.left','credential.awarded','training.attended','project.completed','compliance.overdue']::text[]),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 revoked_at timestamptz
);
create index organization_webhooks_active on public.organization_webhooks(organization_id) where revoked_at is null;

create table public.webhook_deliveries(
 id uuid primary key default gen_random_uuid(),
 webhook_id uuid not null references public.organization_webhooks(id) on delete cascade,
 organization_id uuid not null,
 event_id uuid not null,
 event text not null,
 status text not null check(status in('sent','failed','skipped')),
 http_status integer,
 detail text check(detail is null or length(detail)<=200),
 created_at timestamptz not null default now()
);
create index webhook_deliveries_org on public.webhook_deliveries(organization_id,created_at desc);

-- ───────────── Integraciones nativas ─────────────
create table public.native_integrations(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 provider text not null check(provider in('bamboohr','hubspot')),
 config jsonb not null default '{}'::jsonb check(octet_length(config::text)<=2000),
 secret_enc text not null check(length(secret_enc) between 20 and 2000),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 last_run_at timestamptz,
 last_status text check(last_status is null or last_status in('ok','partial','failed')),
 last_summary jsonb,
 revoked_at timestamptz
);
create unique index native_integrations_one_active on public.native_integrations(organization_id,provider) where revoked_at is null;

-- ───────────── Calendario personal (ocupado/libre) ─────────────
create table public.calendar_imports(
 organization_id uuid not null,
 user_id uuid not null,
 url_enc text not null check(length(url_enc) between 20 and 2000),
 created_at timestamptz not null default now(),
 last_sync_at timestamptz,
 last_status text check(last_status is null or last_status in('ok','failed')),
 primary key(organization_id,user_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
alter table public.training_unavailability add column if not exists source text not null default 'manual' check(source in('manual','calendar'));

-- ───────────── SSO por dominio ─────────────
create table public.organization_sso_domains(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 domain text not null unique check(domain ~ '^([a-z0-9-]+\.)+[a-z]{2,}$' and length(domain)<=200),
 verification_token text not null check(verification_token ~ '^garciloga-verify=[a-f0-9]{32}$'),
 verified_at timestamptz,
 sso_provider_id text check(sso_provider_id is null or sso_provider_id ~ '^[0-9a-f-]{36}$'),
 enabled boolean not null default false,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 check(not enabled or (verified_at is not null and sso_provider_id is not null))
);

-- ───────────── RLS ─────────────
alter table public.scim_tokens enable row level security;
alter table public.scim_identities enable row level security;
alter table public.organization_webhooks enable row level security;
alter table public.webhook_deliveries enable row level security;
alter table public.native_integrations enable row level security;
alter table public.calendar_imports enable row level security;
alter table public.organization_sso_domains enable row level security;
revoke all on public.scim_tokens,public.scim_identities,public.organization_webhooks,public.webhook_deliveries,public.native_integrations,public.calendar_imports,public.organization_sso_domains from public,anon,authenticated;
grant all on public.scim_tokens,public.scim_identities,public.organization_webhooks,public.webhook_deliveries,public.native_integrations,public.calendar_imports,public.organization_sso_domains to service_role;
-- Solo columnas no secretas para owner/admin de la propia organización.
grant select(id,organization_id,prefix,created_by,created_at,last_used_at,revoked_at) on public.scim_tokens to authenticated;
grant select(id,organization_id,user_name,external_id,display_name,user_id,active,source,created_at,updated_at) on public.scim_identities to authenticated;
grant select(id,organization_id,label,url,events,created_by,created_at,revoked_at) on public.organization_webhooks to authenticated;
grant select on public.webhook_deliveries to authenticated;
grant select(id,organization_id,provider,config,created_by,created_at,last_run_at,last_status,last_summary,revoked_at) on public.native_integrations to authenticated;
grant select(organization_id,user_id,created_at,last_sync_at,last_status) on public.calendar_imports to authenticated;
grant select(id,organization_id,domain,verification_token,verified_at,enabled,created_at) on public.organization_sso_domains to authenticated;
create function codezero_private.is_org_admin(p_org uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=(select auth.uid()) and m.active and m.role in('owner','admin')) $$;
grant execute on function codezero_private.is_org_admin(uuid) to authenticated;
create policy scim_tokens_admin on public.scim_tokens for select to authenticated using(codezero_private.is_org_admin(organization_id));
create policy scim_identities_admin on public.scim_identities for select to authenticated using(codezero_private.is_org_admin(organization_id));
create policy org_webhooks_admin on public.organization_webhooks for select to authenticated using(codezero_private.is_org_admin(organization_id));
create policy webhook_deliveries_admin on public.webhook_deliveries for select to authenticated using(codezero_private.is_org_admin(organization_id));
create policy native_integrations_admin on public.native_integrations for select to authenticated using(codezero_private.is_org_admin(organization_id));
create policy calendar_imports_own on public.calendar_imports for select to authenticated using(user_id=(select auth.uid()));
create policy sso_domains_admin on public.organization_sso_domains for select to authenticated using(codezero_private.is_org_admin(organization_id));

create function codezero_private.require_org_admin(p_org uuid,p_actor uuid) returns void language plpgsql stable security invoker set search_path='' as $$
begin
 if coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin') then raise exception 'FORBIDDEN'; end if;
end $$;

-- ───────────── SCIM: tokens ─────────────
create function public.create_scim_token(p_org uuid,p_actor uuid,p_hash text,p_prefix text) returns uuid language plpgsql security invoker set search_path='' as $$
declare t uuid;
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 if (select count(*) from public.scim_tokens where organization_id=p_org and revoked_at is null)>=2 then raise exception 'LIMIT_REACHED'; end if;
 insert into public.scim_tokens(organization_id,token_hash,prefix,created_by) values(p_org,p_hash,p_prefix,p_actor) returning id into t;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'scim_token_created',jsonb_build_object('token',t,'prefix',p_prefix));
 return t;
end $$;
create function public.revoke_scim_token(p_org uuid,p_actor uuid,p_token uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 update public.scim_tokens set revoked_at=now() where id=p_token and organization_id=p_org and revoked_at is null;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'scim_token_revoked',jsonb_build_object('token',p_token));
end $$;
-- El token actúa en nombre de quien lo creó, que debe seguir siendo owner/admin activo.
create function public.authenticate_scim_token(p_hash text) returns table(organization_id uuid,actor_id uuid) language plpgsql security invoker set search_path='' as $$
begin
 return query update public.scim_tokens t set last_used_at=now()
  from public.organizations o where t.token_hash=p_hash and t.revoked_at is null and o.id=t.organization_id and o.active
   and coalesce(codezero_private.talent_actor_role(t.organization_id,t.created_by),'') in('owner','admin')
  returning t.organization_id,t.created_by;
end $$;

-- Resuelve el usuario vinculado: miembro activo con ese correo verificado o invitación aceptada.
create function codezero_private.scim_resolve(p_org uuid,p_id uuid) returns void language plpgsql security invoker set search_path='' as $$
declare i public.scim_identities; u uuid;
begin
 select * into i from public.scim_identities where id=p_id and organization_id=p_org;
 if i.id is null or i.user_id is not null then return; end if;
 select accepted_user_id into u from public.organization_invitations where id=i.invitation_id and accepted_user_id is not null;
 if u is null then select m.user_id into u from public.organization_memberships m where m.organization_id=p_org and codezero_private.company_verified_email(m.user_id)=i.user_name limit 1; end if;
 if u is not null then update public.scim_identities set user_id=u,updated_at=now() where id=i.id; end if;
end $$;

-- Alta o actualización idempotente por userName. Si la persona no es miembro, crea invitación (respeta
-- contrato y asientos). Si se marca inactiva, da de baja (offboard) o revoca la invitación pendiente.
create function public.scim_upsert_identity(p_org uuid,p_actor uuid,p_user_name text,p_external text,p_display text,p_active boolean,p_source text default 'scim')
returns uuid language plpgsql security invoker set search_path='' as $$
declare i public.scim_identities; v_email text:=lower(trim(p_user_name)); inv uuid; member boolean;
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or length(v_email)>200 then raise exception 'INVALID_INPUT'; end if;
 insert into public.scim_identities(organization_id,user_name,external_id,display_name,active,source) values(p_org,v_email,nullif(p_external,''),nullif(left(p_display,200),''),p_active,p_source)
 on conflict(organization_id,user_name) do update set external_id=coalesce(excluded.external_id,public.scim_identities.external_id),display_name=coalesce(excluded.display_name,public.scim_identities.display_name),active=excluded.active,updated_at=now()
 returning * into i;
 perform codezero_private.scim_resolve(p_org,i.id);
 select * into i from public.scim_identities where id=i.id;
 member:=i.user_id is not null and exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=i.user_id and m.active);
 if p_active then
  if not member and i.user_id is null then
   select id into inv from public.organization_invitations where organization_id=p_org and email=i.user_name and accepted_at is null and revoked_at is null and expires_at>now();
   if inv is null then inv:=public.create_company_invitation(p_org,p_actor,i.user_name,'learner',null,null); end if;
   update public.scim_identities set invitation_id=inv where id=i.id;
  end if;
 else
  if member then perform public.offboard_company_member(p_org,p_actor,i.user_id,null,'left_company');
  elsif i.invitation_id is not null and exists(select 1 from public.organization_invitations where id=i.invitation_id and accepted_at is null and revoked_at is null) then
   perform public.revoke_company_invitation(p_org,p_actor,i.invitation_id);
  end if;
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,i.user_id,case when p_active then 'scim_provisioned' else 'scim_deprovisioned' end,jsonb_build_object('identity',i.id,'source',p_source));
 return i.id;
end $$;

-- ───────────── Webhooks ─────────────
create function public.define_org_webhook(p_org uuid,p_actor uuid,p_label text,p_url text,p_secret_enc text,p_events text[]) returns uuid language plpgsql security invoker set search_path='' as $$
declare w uuid; host text:=lower(substring(p_url from '^https://([^/:?#]+)'));
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 -- Defensa en profundidad; el runner además resuelve DNS y bloquea redes privadas.
 if host is null or p_url ~ '@' or host ~ '^[0-9.]+$' or host ~ ':' or host in('localhost') or host ~ '\.(local|internal|localhost)$' or host !~ '\.[a-z]{2,}$' then raise exception 'INVALID_INPUT'; end if;
 if (select count(*) from public.organization_webhooks where organization_id=p_org and revoked_at is null)>=5 then raise exception 'LIMIT_REACHED'; end if;
 insert into public.organization_webhooks(organization_id,label,url,secret_enc,events,created_by) values(p_org,p_label,p_url,p_secret_enc,p_events,p_actor) returning id into w;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'webhook_authorized',jsonb_build_object('webhook',w,'events',p_events,'host',host));
 return w;
end $$;
create function public.revoke_org_webhook(p_org uuid,p_actor uuid,p_webhook uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 update public.organization_webhooks set revoked_at=now() where id=p_webhook and organization_id=p_org and revoked_at is null;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'webhook_revoked',jsonb_build_object('webhook',p_webhook));
end $$;

-- Datos mínimos de la persona: id interno, correo de alta SCIM si existe e identificador externo.
create function codezero_private.webhook_person(p_org uuid,p_user uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('person_id',p_user,'display_name',(select display_name from public.organization_memberships where organization_id=p_org and user_id=p_user),
  'email',(select user_name from public.scim_identities where organization_id=p_org and user_id=p_user limit 1),
  'external_id',(select external_id from public.scim_identities where organization_id=p_org and user_id=p_user limit 1)) $$;

create function codezero_private.webhook_emit(p_org uuid,p_event text,p_data jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare w record; ev uuid:=gen_random_uuid(); n integer:=0;
begin
 for w in select id from public.organization_webhooks where organization_id=p_org and revoked_at is null and p_event=any(events) loop
  perform public.ops_enqueue('webhook.deliver','webhook:'||w.id::text||':'||ev::text,jsonb_build_object('webhook',w.id,'event_id',ev,'event',p_event,'occurred_at',now(),'data',p_data),150);
  n:=n+1;
 end loop;
 return n;
end $$;

create function codezero_private.webhook_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='organization_memberships' then
  if tg_op='INSERT' and new.active or tg_op='UPDATE' and new.active and not old.active then perform codezero_private.webhook_emit(new.organization_id,'member.joined',codezero_private.webhook_person(new.organization_id,new.user_id)||jsonb_build_object('role',new.role));
  elsif tg_op='UPDATE' and old.active and not new.active then perform codezero_private.webhook_emit(new.organization_id,'member.left',codezero_private.webhook_person(new.organization_id,new.user_id)); end if;
 elsif tg_table_name='organization_credential_awards' then
  perform codezero_private.webhook_emit(new.organization_id,'credential.awarded',codezero_private.webhook_person(new.organization_id,new.user_id)||jsonb_build_object('credential',(select name from public.organization_credentials where id=new.credential_id),'awarded_at',new.awarded_at,'expires_at',new.expires_at));
 elsif tg_table_name='training_session_enrollments' then
  if new.status='attended' and old.status is distinct from 'attended' then perform codezero_private.webhook_emit(new.organization_id,'training.attended',codezero_private.webhook_person(new.organization_id,new.user_id)||jsonb_build_object('session',(select jsonb_build_object('title',title,'starts_at',starts_at) from public.training_sessions where id=new.session_id))); end if;
 elsif tg_table_name='internal_project_participants' then
  if new.status='completed' and old.status is distinct from 'completed' then perform codezero_private.webhook_emit(new.organization_id,'project.completed',codezero_private.webhook_person(new.organization_id,new.user_id)||jsonb_build_object('project',(select title from public.internal_projects where id=new.project_id),'result',new.evaluation)); end if;
 end if;
 return new;
end $$;
create trigger webhook_members after insert or update of active on public.organization_memberships for each row execute function codezero_private.webhook_trigger();
create trigger webhook_credentials after insert on public.organization_credential_awards for each row execute function codezero_private.webhook_trigger();
create trigger webhook_training after update of status on public.training_session_enrollments for each row execute function codezero_private.webhook_trigger();
create trigger webhook_projects after update of status on public.internal_project_participants for each row execute function codezero_private.webhook_trigger();

-- Vencidos de cumplimiento: también por webhook, con persona (es el sistema propio de la empresa).
create or replace function public.compliance_overdue_reminders() returns integer language plpgsql security invoker set search_path='' as $$
declare r record; n integer:=0;
begin
 for r in select q.id,q.organization_id,q.name,m.user_id from public.compliance_requirements q
  join public.organization_memberships m on m.organization_id=q.organization_id and m.active and coalesce(m.member_kind,'employee')='employee'
  where q.active
   and (cardinality(q.target_roles)=0 or m.role=any(q.target_roles))
   and (q.target_job_title is null or lower(coalesce(m.job_title,''))=lower(q.target_job_title))
   and q.created_at+make_interval(days=>q.grace_days)<now()
   and not exists(select 1 from public.organization_credential_awards w where w.credential_id=q.credential_id and w.user_id=m.user_id
    and w.revoked_at is null and w.superseded_at is null and w.expires_at>now()) loop
  if public.notify_in_app(r.user_id,'compliance:'||r.id::text||':'||to_char(now(),'YYYY-MM'),'assignment','Requisito obligatorio pendiente: «'||left(r.name,120)||'»','/teams/'||r.organization_id::text||'/compliance') is not null then
   n:=n+1;
   perform codezero_private.webhook_emit(r.organization_id,'compliance.overdue',codezero_private.webhook_person(r.organization_id,r.user_id)||jsonb_build_object('requirement',r.name));
  end if;
 end loop;
 return n;
end $$;

create function public.record_webhook_delivery(p_webhook uuid,p_event_id uuid,p_event text,p_status text,p_http integer,p_detail text) returns void language plpgsql security invoker set search_path='' as $$
begin
 insert into public.webhook_deliveries(webhook_id,organization_id,event_id,event,status,http_status,detail)
 select w.id,w.organization_id,p_event_id,p_event,p_status,p_http,left(p_detail,200) from public.organization_webhooks w where w.id=p_webhook;
end $$;

-- ───────────── Integraciones nativas ─────────────
create function public.define_native_integration(p_org uuid,p_actor uuid,p_provider text,p_config jsonb,p_secret_enc text) returns uuid language plpgsql security invoker set search_path='' as $$
declare x uuid;
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 update public.native_integrations set revoked_at=now() where organization_id=p_org and provider=p_provider and revoked_at is null;
 insert into public.native_integrations(organization_id,provider,config,secret_enc,created_by) values(p_org,p_provider,coalesce(p_config,'{}'),p_secret_enc,p_actor) returning id into x;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'integration_authorized',jsonb_build_object('integration',x,'provider',p_provider));
 return x;
end $$;
create function public.revoke_native_integration(p_org uuid,p_actor uuid,p_integration uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 -- Revocar también borra el secreto cifrado.
 update public.native_integrations set revoked_at=now(),secret_enc=repeat('0',20) where id=p_integration and organization_id=p_org and revoked_at is null;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'integration_revoked',jsonb_build_object('integration',p_integration));
end $$;
create function public.record_integration_run(p_integration uuid,p_status text,p_summary jsonb) returns void language plpgsql security invoker set search_path='' as $$
begin
 update public.native_integrations set last_run_at=now(),last_status=p_status,last_summary=p_summary where id=p_integration;
end $$;

-- ───────────── Calendario personal ─────────────
create function public.set_calendar_import(p_org uuid,p_user uuid,p_url_enc text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if codezero_private.talent_actor_role(p_org,p_user) is null then raise exception 'FORBIDDEN'; end if;
 if p_url_enc is null then
  delete from public.calendar_imports where organization_id=p_org and user_id=p_user;
  delete from public.training_unavailability where organization_id=p_org and user_id=p_user and source='calendar';
  return;
 end if;
 insert into public.calendar_imports(organization_id,user_id,url_enc) values(p_org,p_user,p_url_enc)
 on conflict(organization_id,user_id) do update set url_enc=excluded.url_enc,created_at=now(),last_sync_at=null,last_status=null;
end $$;
-- Reemplaza los bloques ocupados importados (sin títulos) por los nuevos, en una transacción.
create function public.replace_calendar_busy(p_org uuid,p_user uuid,p_blocks jsonb,p_ok boolean) returns integer language plpgsql security invoker set search_path='' as $$
declare n integer:=0;
begin
 if not exists(select 1 from public.calendar_imports where organization_id=p_org and user_id=p_user) then return 0; end if;
 if p_ok then
  delete from public.training_unavailability where organization_id=p_org and user_id=p_user and source='calendar';
  insert into public.training_unavailability(organization_id,user_id,starts_at,ends_at,note,source)
  select p_org,p_user,(b->>'s')::timestamptz,(b->>'e')::timestamptz,'Ocupado (calendario)','calendar'
  from jsonb_array_elements(coalesce(p_blocks,'[]'::jsonb)) b
  where (b->>'e')::timestamptz>(b->>'s')::timestamptz and (b->>'e')::timestamptz-(b->>'s')::timestamptz<=interval '60 days' limit 500;
  get diagnostics n=row_count;
 end if;
 update public.calendar_imports set last_sync_at=now(),last_status=case when p_ok then 'ok' else 'failed' end where organization_id=p_org and user_id=p_user;
 return n;
end $$;

-- ───────────── SSO ─────────────
create function public.add_sso_domain(p_org uuid,p_actor uuid,p_domain text,p_token text) returns uuid language plpgsql security invoker set search_path='' as $$
declare d uuid;
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 insert into public.organization_sso_domains(organization_id,domain,verification_token,created_by) values(p_org,lower(p_domain),p_token,p_actor) returning id into d;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'sso_domain_added',jsonb_build_object('domain',lower(p_domain)));
 return d;
end $$;
-- La comprobación DNS la hace el servidor; aquí solo se registra el resultado.
create function public.mark_sso_domain_verified(p_org uuid,p_actor uuid,p_domain uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 update public.organization_sso_domains set verified_at=now() where id=p_domain and organization_id=p_org and verified_at is null;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'sso_domain_verified',jsonb_build_object('domain',p_domain));
end $$;
create function public.remove_sso_domain(p_org uuid,p_actor uuid,p_domain uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform codezero_private.require_org_admin(p_org,p_actor);
 delete from public.organization_sso_domains where id=p_domain and organization_id=p_org;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'sso_domain_removed',jsonb_build_object('domain',p_domain));
end $$;
-- Solo la plataforma (Garciloga) vincula el proveedor SAML creado en Supabase y lo habilita.
create function public.link_sso_provider(p_domain text,p_provider text,p_enabled boolean) returns void language plpgsql security invoker set search_path='' as $$
begin
 update public.organization_sso_domains set sso_provider_id=p_provider,enabled=p_enabled where domain=lower(p_domain) and verified_at is not null;
 if not found then raise exception 'NOT_FOUND'; end if;
end $$;
create function public.sso_available(p_domain text) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organization_sso_domains d join public.organizations o on o.id=d.organization_id and o.active where d.domain=lower(p_domain) and d.enabled) $$;

revoke all on function codezero_private.require_org_admin(uuid,uuid),public.create_scim_token(uuid,uuid,text,text),public.revoke_scim_token(uuid,uuid,uuid),public.authenticate_scim_token(text),
 codezero_private.scim_resolve(uuid,uuid),public.scim_upsert_identity(uuid,uuid,text,text,text,boolean,text),public.define_org_webhook(uuid,uuid,text,text,text,text[]),public.revoke_org_webhook(uuid,uuid,uuid),
 codezero_private.webhook_person(uuid,uuid),codezero_private.webhook_emit(uuid,text,jsonb),codezero_private.webhook_trigger(),public.record_webhook_delivery(uuid,uuid,text,text,integer,text),
 public.define_native_integration(uuid,uuid,text,jsonb,text),public.revoke_native_integration(uuid,uuid,uuid),public.record_integration_run(uuid,text,jsonb),
 public.set_calendar_import(uuid,uuid,text),public.replace_calendar_busy(uuid,uuid,jsonb,boolean),
 public.add_sso_domain(uuid,uuid,text,text),public.mark_sso_domain_verified(uuid,uuid,uuid),public.remove_sso_domain(uuid,uuid,uuid),public.link_sso_provider(text,text,boolean),public.sso_available(text) from public,anon,authenticated;
grant execute on function codezero_private.require_org_admin(uuid,uuid),public.create_scim_token(uuid,uuid,text,text),public.revoke_scim_token(uuid,uuid,uuid),public.authenticate_scim_token(text),
 codezero_private.scim_resolve(uuid,uuid),public.scim_upsert_identity(uuid,uuid,text,text,text,boolean,text),public.define_org_webhook(uuid,uuid,text,text,text,text[]),public.revoke_org_webhook(uuid,uuid,uuid),
 codezero_private.webhook_person(uuid,uuid),codezero_private.webhook_emit(uuid,text,jsonb),public.record_webhook_delivery(uuid,uuid,text,text,integer,text),
 public.define_native_integration(uuid,uuid,text,jsonb,text),public.revoke_native_integration(uuid,uuid,uuid),public.record_integration_run(uuid,text,jsonb),
 public.set_calendar_import(uuid,uuid,text),public.replace_calendar_busy(uuid,uuid,jsonb,boolean),
 public.add_sso_domain(uuid,uuid,text,text),public.mark_sso_domain_verified(uuid,uuid,uuid),public.remove_sso_domain(uuid,uuid,uuid),public.link_sso_provider(text,text,boolean),public.sso_available(text) to service_role;

-- Filas para el CRM: solo miembros partner activos (clientes/distribuidores de Partner Academy), con
-- correo verificado y credenciales vigentes. Nunca empleados.
create function public.partner_crm_rows(p_org uuid) returns table(email text,display_name text,credentials text) language sql stable security invoker set search_path='' as $$
 select codezero_private.company_verified_email(m.user_id),m.display_name,
  coalesce((select string_agg(c.name,'; ' order by c.name) from public.organization_credential_awards w join public.organization_credentials c on c.id=w.credential_id
   where w.organization_id=m.organization_id and w.user_id=m.user_id and w.revoked_at is null and w.superseded_at is null and w.expires_at>now()),'')
 from public.organization_memberships m where m.organization_id=p_org and m.active and m.member_kind='partner' and codezero_private.company_verified_email(m.user_id) is not null
 order by m.user_id limit 5000 $$;
revoke all on function public.partner_crm_rows(uuid) from public,anon,authenticated;
grant execute on function public.partner_crm_rows(uuid) to service_role;

insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority,enabled) values('integrations.sync',360,30,200,false),('calendar.import',60,20,200,false) on conflict(kind) do nothing;
