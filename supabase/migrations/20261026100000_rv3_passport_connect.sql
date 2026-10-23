-- RV-3 · EXP-ENT-09 Skill Passport y EXP-ENT-08 Garciloga Connect (básico). Additive.
-- Pasaporte: la persona titular elige qué credenciales y proyectos evaluados comparte, con caducidad y
-- revocación. Solo se guarda el hash del enlace. La vista pública se calcula en vivo: una credencial
-- revocada o vencida deja de mostrarse como vigente.
-- Connect: avisos de la organización a Slack o Microsoft Teams por webhook entrante, con consentimiento
-- de owner/admin, sin datos personales en el mensaje, bitácora de entregas y revocación inmediata.
-- Calendario: feed ICS personal de solo lectura con las sesiones en que la persona está inscrita.

-- ───────────── Skill Passport ─────────────
create table public.skill_passports(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 user_id uuid not null,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 title text not null check(length(title) between 3 and 120),
 award_ids uuid[] not null default '{}' check(cardinality(award_ids)<=50),
 project_ids uuid[] not null default '{}' check(cardinality(project_ids)<=50),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 view_count integer not null default 0,
 last_viewed_at timestamptz,
 created_at timestamptz not null default now(),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 check(expires_at>created_at and expires_at<=created_at+interval '366 days'),
 check(cardinality(award_ids)+cardinality(project_ids)>0)
);
create index skill_passports_owner on public.skill_passports(user_id,organization_id);

-- ───────────── Connect ─────────────
create table public.organization_connectors(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 provider text not null check(provider in('slack','teams')),
 label text not null check(length(label) between 2 and 80),
 webhook_url text not null check(length(webhook_url) between 20 and 600 and webhook_url ~ '^https://'),
 events text[] not null check(cardinality(events) between 1 and 3 and events <@ array['training.scheduled','project.published','compliance.digest']::text[]),
 consent_by uuid not null references public.profiles(id),
 consent_at timestamptz not null default now(),
 revoked_at timestamptz, revoked_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 check((revoked_at is null)=(revoked_by is null))
);
create index organization_connectors_active on public.organization_connectors(organization_id) where revoked_at is null;

create table public.connector_deliveries(
 id uuid primary key default gen_random_uuid(),
 connector_id uuid not null references public.organization_connectors(id) on delete cascade,
 organization_id uuid not null,
 event text not null,
 status text not null check(status in('sent','failed','skipped')),
 http_status integer,
 detail text check(detail is null or length(detail)<=200),
 created_at timestamptz not null default now()
);
create index connector_deliveries_org on public.connector_deliveries(organization_id,created_at desc);

create table public.calendar_feeds(
 organization_id uuid not null,
 user_id uuid not null,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 primary key(organization_id,user_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);

alter table public.skill_passports enable row level security;
alter table public.organization_connectors enable row level security;
alter table public.connector_deliveries enable row level security;
alter table public.calendar_feeds enable row level security;
revoke all on public.skill_passports,public.organization_connectors,public.connector_deliveries,public.calendar_feeds from public,anon,authenticated;
grant all on public.skill_passports,public.organization_connectors,public.connector_deliveries,public.calendar_feeds to service_role;
-- La URL del webhook es un secreto: authenticated nunca la lee; solo columnas no sensibles.
grant select(id,organization_id,provider,label,events,consent_by,consent_at,revoked_at,created_at) on public.organization_connectors to authenticated;
grant select on public.connector_deliveries to authenticated;
grant select(id,organization_id,user_id,title,award_ids,project_ids,expires_at,revoked_at,view_count,last_viewed_at,created_at) on public.skill_passports to authenticated;
create policy skill_passports_own_read on public.skill_passports for select to authenticated using(user_id=(select auth.uid()));
create policy connectors_admin_read on public.organization_connectors for select to authenticated using(
 exists(select 1 from public.organization_memberships m where m.organization_id=organization_connectors.organization_id and m.user_id=(select auth.uid()) and m.active and m.role in('owner','admin')));
create policy connector_deliveries_admin_read on public.connector_deliveries for select to authenticated using(
 exists(select 1 from public.organization_memberships m where m.organization_id=connector_deliveries.organization_id and m.user_id=(select auth.uid()) and m.active and m.role in('owner','admin')));
-- calendar_feeds: sin lectura de cliente (solo hash; se gestiona por servidor).

-- ───────────── Funciones del pasaporte ─────────────
create function public.create_skill_passport(p_org uuid,p_user uuid,p_hash text,p_title text,p_awards uuid[],p_projects uuid[],p_days integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare s uuid;
begin
 if codezero_private.talent_actor_role(p_org,p_user) is null then raise exception 'FORBIDDEN'; end if;
 if p_days not between 1 and 365 then raise exception 'INVALID_INPUT'; end if;
 if (select count(*) from public.skill_passports where user_id=p_user and organization_id=p_org and revoked_at is null and expires_at>now())>=10 then raise exception 'LIMIT_REACHED'; end if;
 if exists(select 1 from unnest(coalesce(p_awards,'{}')) x where not exists(select 1 from public.organization_credential_awards w where w.id=x and w.user_id=p_user and w.organization_id=p_org and w.revoked_at is null and w.superseded_at is null and w.expires_at>now()))
  then raise exception 'INVALID_CREDENTIAL'; end if;
 if exists(select 1 from unnest(coalesce(p_projects,'{}')) x where not exists(select 1 from public.internal_project_participants pp where pp.project_id=x and pp.user_id=p_user and pp.organization_id=p_org and pp.status='completed' and pp.evaluation='meets'))
  then raise exception 'NOT_FOUND'; end if;
 insert into public.skill_passports(organization_id,user_id,token_hash,title,award_ids,project_ids,expires_at)
 values(p_org,p_user,p_hash,p_title,(select coalesce(array_agg(distinct x),'{}') from unnest(coalesce(p_awards,'{}')) x),(select coalesce(array_agg(distinct x),'{}') from unnest(coalesce(p_projects,'{}')) x),now()+make_interval(days=>p_days)) returning id into s;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_user,p_user,'skill_passport_created',jsonb_build_object('passport',s,'days',p_days));
 return s;
end $$;

create function public.revoke_skill_passport(p_org uuid,p_user uuid,p_passport uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 update public.skill_passports set revoked_at=now() where id=p_passport and organization_id=p_org and user_id=p_user and revoked_at is null;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_user,p_user,'skill_passport_revoked',jsonb_build_object('passport',p_passport));
end $$;

-- Vista pública por hash. Nulo si no existe, está revocado, vencido o la persona ya no es miembro activo.
-- Solo expone lo elegido y su estado actual; nunca notas de evidencia ni evaluaciones textuales.
create function public.read_skill_passport(p_hash text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.skill_passports; holder text; org text;
begin
 if p_hash !~ '^[a-f0-9]{64}$' then return null; end if;
 select * into s from public.skill_passports where token_hash=p_hash for update;
 if s.id is null or s.revoked_at is not null or s.expires_at<=now() then return null; end if;
 select m.display_name into holder from public.organization_memberships m where m.organization_id=s.organization_id and m.user_id=s.user_id and m.active;
 if holder is null then return null; end if;
 select o.name into org from public.organizations o where o.id=s.organization_id;
 update public.skill_passports set view_count=view_count+1,last_viewed_at=now() where id=s.id;
 return jsonb_build_object('title',s.title,'holder',holder,'organization',org,'expires_at',s.expires_at,'created_at',s.created_at,
  'credentials',coalesce((select jsonb_agg(jsonb_build_object('name',c.name,'description',c.description,'awarded_at',w.awarded_at,'expires_at',w.expires_at,
    'status',case when w.revoked_at is not null then 'revoked' when w.superseded_at is not null then 'renewed' when w.expires_at<=now() then 'expired' else 'valid' end) order by c.name)
   from public.organization_credential_awards w join public.organization_credentials c on c.id=w.credential_id where w.id=any(s.award_ids) and w.user_id=s.user_id),'[]'::jsonb),
  'projects',coalesce((select jsonb_agg(jsonb_build_object('title',p.title,'skills',p.skills,'evaluated_at',pp.evaluated_at) order by pp.evaluated_at)
   from public.internal_project_participants pp join public.internal_projects p on p.id=pp.project_id where pp.project_id=any(s.project_ids) and pp.user_id=s.user_id and pp.status='completed' and pp.evaluation='meets'),'[]'::jsonb));
end $$;

-- ───────────── Connect ─────────────
create function public.define_connector(p_org uuid,p_actor uuid,p_provider text,p_label text,p_url text,p_events text[]) returns uuid language plpgsql security invoker set search_path='' as $$
declare c uuid;
begin
 if coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin') then raise exception 'FORBIDDEN'; end if;
 if not (p_provider='slack' and p_url ~ '^https://hooks\.slack\.com/services/[A-Za-z0-9/_-]+$'
  or p_provider='teams' and p_url ~ '^https://([a-z0-9-]+\.)+(webhook\.office\.com|logic\.azure\.com|environment\.api\.powerplatform\.com)(:443)?/[A-Za-z0-9/@._~%?=&-]+$') then raise exception 'INVALID_INPUT'; end if;
 if (select count(*) from public.organization_connectors where organization_id=p_org and revoked_at is null)>=5 then raise exception 'LIMIT_REACHED'; end if;
 insert into public.organization_connectors(organization_id,provider,label,webhook_url,events,consent_by) values(p_org,p_provider,p_label,p_url,p_events,p_actor) returning id into c;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'connector_authorized',jsonb_build_object('connector',c,'provider',p_provider,'events',p_events));
 return c;
end $$;

create function public.revoke_connector(p_org uuid,p_actor uuid,p_connector uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 if coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin') then raise exception 'FORBIDDEN'; end if;
 update public.organization_connectors set revoked_at=now(),revoked_by=p_actor where id=p_connector and organization_id=p_org and revoked_at is null;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'connector_revoked',jsonb_build_object('connector',p_connector));
end $$;

-- Encola una entrega por conector activo suscrito al evento. El texto no incluye datos personales.
create function codezero_private.connect_fanout(p_org uuid,p_event text,p_ref uuid,p_text text,p_href text) returns integer language plpgsql security invoker set search_path='' as $$
declare c record; n integer:=0;
begin
 for c in select id from public.organization_connectors where organization_id=p_org and revoked_at is null and p_event=any(events) loop
  perform public.ops_enqueue('connect.deliver','connect:'||c.id::text||':'||p_event||':'||p_ref::text,jsonb_build_object('connector',c.id,'event',p_event,'text',left(p_text,500),'href',p_href),150);
  n:=n+1;
 end loop;
 return n;
end $$;

create function codezero_private.connect_training_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform codezero_private.connect_fanout(new.organization_id,'training.scheduled',new.id,'Nueva sesión de formación: «'||left(new.title,160)||'» · '||to_char(new.starts_at at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC','/teams/'||new.organization_id::text||'/schedule');
 return new;
end $$;
create trigger connect_training_scheduled after insert on public.training_sessions for each row execute function codezero_private.connect_training_trigger();

create function codezero_private.connect_project_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform codezero_private.connect_fanout(new.organization_id,'project.published',new.id,'Nuevo proyecto interno abierto a postulaciones: «'||left(new.title,160)||'»','/teams/'||new.organization_id::text||'/projects');
 return new;
end $$;
create trigger connect_project_published after insert on public.internal_projects for each row execute function codezero_private.connect_project_trigger();

-- Resumen semanal agregado (sin nombres): requisitos vencidos por organización.
create function public.compliance_connect_digest() returns integer language plpgsql security invoker set search_path='' as $$
declare r record; n integer:=0;
begin
 for r in select q.organization_id,count(*) overdue from public.compliance_requirements q
  join public.organization_memberships m on m.organization_id=q.organization_id and m.active and coalesce(m.member_kind,'employee')='employee'
  where q.active and (cardinality(q.target_roles)=0 or m.role=any(q.target_roles))
   and (q.target_job_title is null or lower(coalesce(m.job_title,''))=lower(q.target_job_title))
   and q.created_at+make_interval(days=>q.grace_days)<now()
   and not exists(select 1 from public.organization_credential_awards w where w.credential_id=q.credential_id and w.user_id=m.user_id and w.revoked_at is null and w.superseded_at is null and w.expires_at>now())
  group by q.organization_id loop
  n:=n+codezero_private.connect_fanout(r.organization_id,'compliance.digest',md5(r.organization_id::text||to_char(now(),'IYYY-IW'))::uuid,
   'Formación obligatoria: '||r.overdue||' requisitos vencidos en la organización esta semana.','/teams/'||r.organization_id::text||'/compliance');
 end loop;
 return n;
end $$;

-- Registro de entrega (lo llama el runner tras intentar el envío).
create function public.record_connector_delivery(p_connector uuid,p_event text,p_status text,p_http integer,p_detail text) returns boolean language plpgsql security invoker set search_path='' as $$
declare c public.organization_connectors;
begin
 select * into c from public.organization_connectors where id=p_connector;
 if c.id is null then return false; end if;
 insert into public.connector_deliveries(connector_id,organization_id,event,status,http_status,detail) values(c.id,c.organization_id,p_event,p_status,p_http,left(p_detail,200));
 return c.revoked_at is null;
end $$;

-- ───────────── Calendario ─────────────
create function public.rotate_calendar_feed(p_org uuid,p_user uuid,p_hash text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if codezero_private.talent_actor_role(p_org,p_user) is null then raise exception 'FORBIDDEN'; end if;
 if p_hash is null then delete from public.calendar_feeds where organization_id=p_org and user_id=p_user; return; end if;
 insert into public.calendar_feeds(organization_id,user_id,token_hash) values(p_org,p_user,p_hash)
 on conflict(organization_id,user_id) do update set token_hash=excluded.token_hash,created_at=now();
end $$;

create function public.calendar_feed_sessions(p_hash text) returns table(id uuid,title text,starts_at timestamptz,ends_at timestamptz,location text,status text,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select s.id,s.title,s.starts_at,s.ends_at,s.location,s.status,s.updated_at from public.calendar_feeds f
 join public.organization_memberships m on m.organization_id=f.organization_id and m.user_id=f.user_id and m.active
 join public.training_session_enrollments e on e.organization_id=f.organization_id and e.user_id=f.user_id and e.status in('enrolled','attended')
 join public.training_sessions s on s.id=e.session_id
 where f.token_hash=p_hash and s.ends_at>now()-interval '30 days' order by s.starts_at limit 500 $$;

revoke all on function public.create_skill_passport(uuid,uuid,text,text,uuid[],uuid[],integer),public.revoke_skill_passport(uuid,uuid,uuid),public.read_skill_passport(text),
 public.define_connector(uuid,uuid,text,text,text,text[]),public.revoke_connector(uuid,uuid,uuid),codezero_private.connect_fanout(uuid,text,uuid,text,text),
 codezero_private.connect_training_trigger(),codezero_private.connect_project_trigger(),public.compliance_connect_digest(),public.record_connector_delivery(uuid,text,text,integer,text),
 public.rotate_calendar_feed(uuid,uuid,text),public.calendar_feed_sessions(text) from public,anon,authenticated;
grant execute on function public.create_skill_passport(uuid,uuid,text,text,uuid[],uuid[],integer),public.revoke_skill_passport(uuid,uuid,uuid),public.read_skill_passport(text),
 public.define_connector(uuid,uuid,text,text,text,text[]),public.revoke_connector(uuid,uuid,uuid),codezero_private.connect_fanout(uuid,text,uuid,text,text),
 public.compliance_connect_digest(),public.record_connector_delivery(uuid,text,text,integer,text),
 public.rotate_calendar_feed(uuid,uuid,text),public.calendar_feed_sessions(text) to service_role;

insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority,enabled) values('connect.digest',10080,600,200,false) on conflict(kind) do nothing;
