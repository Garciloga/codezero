-- Bloque 3 · B3.5 · Credenciales internas con vencimiento y renovación. Additive.
-- Una credencial interna la define la empresa (p. ej. «Atención de incidentes nivel 1») y la otorga
-- una persona gestora distinta de quien la recibe. No es un certificado de Garciloga, no cambia
-- puesto, sueldo ni permisos. Cada renovación es un otorgamiento nuevo: el historial se conserva.

create table public.organization_credentials(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 3 and 120),
 description text not null check(length(description) between 10 and 1500),
 validity_months integer not null check(validity_months between 1 and 60),
 renewal_activity_ids bigint[] not null default '{}' check(cardinality(renewal_activity_ids)<=10),
 active boolean not null default true,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(organization_id,name)
);

create table public.organization_credential_awards(
 id uuid primary key default gen_random_uuid(),
 credential_id uuid not null references public.organization_credentials(id) on delete cascade,
 organization_id uuid not null,
 user_id uuid not null,
 awarded_by uuid not null references public.profiles(id),
 awarded_at timestamptz not null default now(),
 expires_at timestamptz not null,
 evidence_note text not null check(length(evidence_note) between 10 and 2000),
 renewed_from uuid references public.organization_credential_awards(id),
 superseded_at timestamptz,
 revoked_at timestamptz, revoked_by uuid references public.profiles(id), revoke_reason text check(length(revoke_reason)<=500),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 check(expires_at>awarded_at),
 check((revoked_at is null)=(revoked_by is null))
);
create index credential_awards_person on public.organization_credential_awards(organization_id,user_id,expires_at desc);
create index credential_awards_expiry on public.organization_credential_awards(expires_at) where revoked_at is null and superseded_at is null;
-- A lo sumo un otorgamiento vigente por credencial y persona: renovar marca el anterior como reemplazado.
create unique index credential_awards_one_current on public.organization_credential_awards(credential_id,user_id) where revoked_at is null and superseded_at is null;

alter table public.organization_credentials enable row level security;
alter table public.organization_credential_awards enable row level security;
revoke all on public.organization_credentials,public.organization_credential_awards from public,anon,authenticated;
grant select on public.organization_credentials,public.organization_credential_awards to authenticated;
grant all on public.organization_credentials,public.organization_credential_awards to service_role;
-- Cada persona ve sus credenciales; gestores ven las de quienes pueden ver (organization_access).
create policy credentials_member_read on public.organization_credentials for select to authenticated using(
 exists(select 1 from public.organization_memberships m where m.organization_id=organization_credentials.organization_id and m.user_id=(select auth.uid()) and m.active));
create policy credential_awards_read on public.organization_credential_awards for select to authenticated using(
 user_id=(select auth.uid()) or exists(select 1 from codezero_private.organization_access v where v.organization_id=organization_credential_awards.organization_id and v.viewer_id=(select auth.uid()) and v.target_id=organization_credential_awards.user_id));

create function public.define_internal_credential(p_org uuid,p_actor uuid,p_name text,p_description text,p_months integer,p_activities bigint[])
returns uuid language plpgsql security invoker set search_path='' as $$
declare c uuid;
begin
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in('owner','admin')) then raise exception 'FORBIDDEN'; end if;
 if exists(select 1 from unnest(coalesce(p_activities,'{}')) x where not exists(select 1 from public.learning_activity_catalog a where a.id=x and a.active)) then raise exception 'INVALID_ACTIVITIES'; end if;
 insert into public.organization_credentials(organization_id,name,description,validity_months,renewal_activity_ids,created_by)
 values(p_org,p_name,p_description,p_months,coalesce(p_activities,'{}'),p_actor) returning id into c;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'credential_defined',jsonb_build_object('credential',c,'months',p_months));
 return c;
end $$;

-- Otorgar o renovar. Quien otorga debe poder gestionar a la persona y no puede otorgarse a sí mismo.
-- Si ya hay un otorgamiento vigente, el nuevo lo renueva (renewed_from) y el anterior queda reemplazado.
create function public.award_internal_credential(p_org uuid,p_actor uuid,p_credential uuid,p_user uuid,p_note text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare c public.organization_credentials; prev uuid; a uuid;
begin
 if p_actor=p_user then raise exception 'SELF_AWARD'; end if;
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in('owner','admin','manager','supervisor')) then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from codezero_private.organization_access v join public.organization_memberships m on m.organization_id=v.organization_id and m.user_id=v.target_id and m.active
  where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=p_user and v.can_manage) then raise exception 'FORBIDDEN_TARGET'; end if;
 select * into c from public.organization_credentials where id=p_credential and organization_id=p_org and active for update;
 if c.id is null then raise exception 'NOT_FOUND'; end if;
 select id into prev from public.organization_credential_awards where credential_id=c.id and user_id=p_user and revoked_at is null and superseded_at is null for update;
 -- Close the previous one first so the "one current" unique index never sees two.
 if prev is not null then update public.organization_credential_awards set superseded_at=now() where id=prev; end if;
 insert into public.organization_credential_awards(credential_id,organization_id,user_id,awarded_by,expires_at,evidence_note,renewed_from)
 values(c.id,p_org,p_user,p_actor,now()+make_interval(months=>c.validity_months),p_note,prev) returning id into a;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,case when prev is null then 'credential_awarded' else 'credential_renewed' end,jsonb_build_object('credential',c.id,'award',a));
 perform public.notify_in_app(p_user,'credential:'||a::text||':awarded','assignment','Recibiste la credencial interna «'||left(c.name,120)||'»','/teams/'||p_org::text||'/credentials');
 return a;
end $$;

create function public.revoke_internal_credential(p_org uuid,p_actor uuid,p_award uuid,p_reason text) returns void language plpgsql security invoker set search_path='' as $$
declare w public.organization_credential_awards;
begin
 select * into w from public.organization_credential_awards where id=p_award and organization_id=p_org for update;
 if w.id is null then raise exception 'NOT_FOUND'; end if;
 if w.revoked_at is not null or w.superseded_at is not null then raise exception 'NOT_CURRENT'; end if;
 if coalesce(length(trim(p_reason)),0)<10 then raise exception 'REASON_REQUIRED'; end if;
 if not exists(select 1 from codezero_private.organization_access v where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=w.user_id and v.can_manage)
  or not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in('owner','admin','manager','supervisor')) then raise exception 'FORBIDDEN'; end if;
 update public.organization_credential_awards set revoked_at=now(),revoked_by=p_actor,revoke_reason=trim(p_reason) where id=w.id;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,w.user_id,'credential_revoked',jsonb_build_object('award',w.id));
end $$;

-- Recordatorio diario: 30 días antes del vencimiento, una vez por otorgamiento (clave sin duplicados).
-- Si la credencial tiene actividades de renovación, se asignan con plazo igual al vencimiento.
create function public.credential_expiry_reminders() returns integer language plpgsql security invoker set search_path='' as $$
declare r record; n integer:=0;
begin
 for r in select w.id,w.organization_id,w.user_id,w.expires_at,c.name,c.renewal_activity_ids from public.organization_credential_awards w join public.organization_credentials c on c.id=w.credential_id
  join public.organization_memberships m on m.organization_id=w.organization_id and m.user_id=w.user_id and m.active
  where w.revoked_at is null and w.superseded_at is null and w.expires_at between now() and now()+interval '30 days' loop
  if public.notify_in_app(r.user_id,'credential:'||r.id::text||':expiring30','assignment','Tu credencial «'||left(r.name,120)||'» vence pronto','/teams/'||r.organization_id::text||'/credentials') is not null then n:=n+1; end if;
  insert into public.learning_assignments(organization_id,user_id,activity_key,activity_type,activity_id,title,competency,due_at)
  select r.organization_id,r.user_id,'route_unit:'||a.id::text,'route_unit',a.id,a.title,a.competencies[1],r.expires_at
  from public.learning_activity_catalog a where a.id=any(r.renewal_activity_ids) and a.active
  on conflict(organization_id,user_id,activity_key) do update set due_at=least(coalesce(public.learning_assignments.due_at,excluded.due_at),excluded.due_at);
 end loop;
 return n;
end $$;

revoke all on function public.define_internal_credential(uuid,uuid,text,text,integer,bigint[]),public.award_internal_credential(uuid,uuid,uuid,uuid,text),public.revoke_internal_credential(uuid,uuid,uuid,text),public.credential_expiry_reminders() from public,anon,authenticated;
grant execute on function public.define_internal_credential(uuid,uuid,text,text,integer,bigint[]),public.award_internal_credential(uuid,uuid,uuid,uuid,text),public.revoke_internal_credential(uuid,uuid,uuid,text),public.credential_expiry_reminders() to service_role;

insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority) values('credentials.reminders',1440,420,200) on conflict(kind) do nothing;
