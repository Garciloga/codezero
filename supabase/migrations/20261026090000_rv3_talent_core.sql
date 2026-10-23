-- RV-3 · Núcleo empresarial. EXP-ENT-03 Training Scheduler, EXP-ENT-04 Compliance Center y
-- EXP-ENT-05 Internal Projects. Additive. Todas las escrituras pasan por funciones con permisos
-- revalidados en SQL; authenticated solo lee lo que RLS permite. No automatiza ascensos, despidos,
-- contratación ni declara cumplimiento legal: un requisito cumplido solo significa credencial vigente.

-- ───────────── EXP-ENT-04 · Compliance Center ─────────────
create table public.compliance_requirements(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check(length(name) between 3 and 120),
 norm_label text check(norm_label is null or length(norm_label) between 2 and 120),
 credential_id uuid not null references public.organization_credentials(id) on delete cascade,
 target_roles text[] not null default '{}' check(target_roles <@ array['owner','admin','manager','supervisor','learner']::text[]),
 target_job_title text check(target_job_title is null or length(target_job_title) between 2 and 120),
 grace_days integer not null default 30 check(grace_days between 0 and 180),
 active boolean not null default true,
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(organization_id,name)
);
create index compliance_requirements_org on public.compliance_requirements(organization_id) where active;

-- ───────────── EXP-ENT-03 · Training Scheduler ─────────────
create table public.training_sessions(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 title text not null check(length(title) between 3 and 160),
 activity_id bigint references public.learning_activity_catalog(id),
 facilitator_id uuid,
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 location text check(location is null or length(location)<=200),
 capacity integer not null check(capacity between 1 and 500),
 status text not null default 'scheduled' check(status in('scheduled','cancelled')),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,facilitator_id) references public.organization_memberships(organization_id,user_id),
 check(ends_at>starts_at and ends_at-starts_at<=interval '12 hours')
);
create index training_sessions_org on public.training_sessions(organization_id,starts_at);

create table public.training_session_enrollments(
 session_id uuid not null references public.training_sessions(id) on delete cascade,
 organization_id uuid not null,
 user_id uuid not null,
 enrolled_by uuid not null references public.profiles(id),
 enrolled_at timestamptz not null default now(),
 status text not null default 'enrolled' check(status in('enrolled','attended','absent','withdrawn')),
 primary key(session_id,user_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index training_enrollments_person on public.training_session_enrollments(organization_id,user_id);

-- Disponibilidad declarada por la propia persona. Garciloga no lee calendarios externos.
create table public.training_unavailability(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 user_id uuid not null,
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 note text check(note is null or length(note)<=200),
 created_at timestamptz not null default now(),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 check(ends_at>starts_at and ends_at-starts_at<=interval '60 days')
);
create index training_unavailability_person on public.training_unavailability(organization_id,user_id,starts_at);

-- ───────────── EXP-ENT-05 · Internal Projects ─────────────
create table public.internal_projects(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 title text not null check(length(title) between 3 and 160),
 summary text not null check(length(summary) between 20 and 2000),
 skills text[] not null default '{}' check(cardinality(skills)<=10),
 slots integer not null check(slots between 1 and 50),
 hours_per_week integer not null check(hours_per_week between 1 and 40),
 status text not null default 'open' check(status in('open','in_progress','closed')),
 owner_id uuid not null,
 created_at timestamptz not null default now(),
 foreign key(organization_id,owner_id) references public.organization_memberships(organization_id,user_id)
);
create index internal_projects_org on public.internal_projects(organization_id,status);

create table public.internal_project_participants(
 project_id uuid not null references public.internal_projects(id) on delete cascade,
 organization_id uuid not null,
 user_id uuid not null,
 status text not null default 'applied' check(status in('applied','accepted','declined','withdrawn','completed')),
 motivation text not null check(length(motivation) between 20 and 1000),
 applied_at timestamptz not null default now(),
 decided_by uuid references public.profiles(id), decided_at timestamptz,
 evidence_note text check(evidence_note is null or length(evidence_note) between 20 and 2000),
 evaluation text check(evaluation is null or evaluation in('meets','developing')),
 evaluation_note text check(evaluation_note is null or length(evaluation_note) between 10 and 2000),
 evaluated_by uuid references public.profiles(id), evaluated_at timestamptz,
 primary key(project_id,user_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 check(evaluated_by is null or evaluated_by<>user_id),
 check(decided_by is null or decided_by<>user_id)
);
create index internal_project_participants_person on public.internal_project_participants(organization_id,user_id);

-- ───────────── RLS: solo lectura para authenticated ─────────────
alter table public.compliance_requirements enable row level security;
alter table public.training_sessions enable row level security;
alter table public.training_session_enrollments enable row level security;
alter table public.training_unavailability enable row level security;
alter table public.internal_projects enable row level security;
alter table public.internal_project_participants enable row level security;
revoke all on public.compliance_requirements,public.training_sessions,public.training_session_enrollments,public.training_unavailability,public.internal_projects,public.internal_project_participants from public,anon,authenticated;
grant select on public.compliance_requirements,public.training_sessions,public.training_session_enrollments,public.training_unavailability,public.internal_projects,public.internal_project_participants to authenticated;
grant all on public.compliance_requirements,public.training_sessions,public.training_session_enrollments,public.training_unavailability,public.internal_projects,public.internal_project_participants to service_role;

create policy compliance_member_read on public.compliance_requirements for select to authenticated using(
 exists(select 1 from public.organization_memberships m where m.organization_id=compliance_requirements.organization_id and m.user_id=(select auth.uid()) and m.active));
create policy training_sessions_member_read on public.training_sessions for select to authenticated using(
 exists(select 1 from public.organization_memberships m where m.organization_id=training_sessions.organization_id and m.user_id=(select auth.uid()) and m.active));
create policy training_enrollments_read on public.training_session_enrollments for select to authenticated using(
 user_id=(select auth.uid()) or exists(select 1 from codezero_private.organization_access v where v.organization_id=training_session_enrollments.organization_id and v.viewer_id=(select auth.uid()) and v.target_id=training_session_enrollments.user_id));
create policy training_unavailability_read on public.training_unavailability for select to authenticated using(
 user_id=(select auth.uid()) or exists(select 1 from codezero_private.organization_access v where v.organization_id=training_unavailability.organization_id and v.viewer_id=(select auth.uid()) and v.target_id=training_unavailability.user_id));
create policy internal_projects_member_read on public.internal_projects for select to authenticated using(
 exists(select 1 from public.organization_memberships m where m.organization_id=internal_projects.organization_id and m.user_id=(select auth.uid()) and m.active));
create policy internal_participants_read on public.internal_project_participants for select to authenticated using(
 user_id=(select auth.uid())
 or exists(select 1 from public.internal_projects p where p.id=internal_project_participants.project_id and p.owner_id=(select auth.uid()))
 or exists(select 1 from codezero_private.organization_access v where v.organization_id=internal_project_participants.organization_id and v.viewer_id=(select auth.uid()) and v.target_id=internal_project_participants.user_id));

-- ───────────── Helpers privados ─────────────
create function codezero_private.talent_actor_role(p_org uuid,p_actor uuid) returns text language sql stable security invoker set search_path='' as $$
 select m.role from public.organization_memberships m join public.profiles p on p.id=m.user_id
 where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' $$;
create function codezero_private.talent_can_manage(p_org uuid,p_actor uuid,p_target uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from codezero_private.organization_access v join public.organization_memberships m on m.organization_id=v.organization_id and m.user_id=v.target_id and m.active
  where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=p_target and v.can_manage) $$;

-- ───────────── Compliance: definir y activar/desactivar ─────────────
create function public.define_compliance_requirement(p_org uuid,p_actor uuid,p_name text,p_norm text,p_credential uuid,p_roles text[],p_job_title text,p_grace integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r uuid;
begin
 if coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin') then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.organization_credentials c where c.id=p_credential and c.organization_id=p_org and c.active) then raise exception 'INVALID_CREDENTIAL'; end if;
 insert into public.compliance_requirements(organization_id,name,norm_label,credential_id,target_roles,target_job_title,grace_days,created_by)
 values(p_org,p_name,nullif(trim(p_norm),''),p_credential,coalesce(p_roles,'{}'),nullif(trim(p_job_title),''),p_grace,p_actor) returning id into r;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'compliance_requirement_defined',jsonb_build_object('requirement',r,'credential',p_credential));
 return r;
end $$;

create function public.set_compliance_requirement_active(p_org uuid,p_actor uuid,p_requirement uuid,p_active boolean) returns void language plpgsql security invoker set search_path='' as $$
begin
 if coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin') then raise exception 'FORBIDDEN'; end if;
 update public.compliance_requirements set active=p_active where id=p_requirement and organization_id=p_org;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,case when p_active then 'compliance_requirement_enabled' else 'compliance_requirement_disabled' end,jsonb_build_object('requirement',p_requirement));
end $$;

-- Aviso diario a personas sin credencial vigente para un requisito cuyo plazo ya venció.
-- Clave mensual: como máximo un aviso por persona, requisito y mes.
create function public.compliance_overdue_reminders() returns integer language plpgsql security invoker set search_path='' as $$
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
  if public.notify_in_app(r.user_id,'compliance:'||r.id::text||':'||to_char(now(),'YYYY-MM'),'assignment','Requisito obligatorio pendiente: «'||left(r.name,120)||'»','/teams/'||r.organization_id::text||'/compliance') is not null then n:=n+1; end if;
 end loop;
 return n;
end $$;

-- ───────────── Training Scheduler ─────────────
create function public.schedule_training_session(p_org uuid,p_actor uuid,p_title text,p_activity bigint,p_facilitator uuid,p_starts timestamptz,p_ends timestamptz,p_location text,p_capacity integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare s uuid;
begin
 if coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN'; end if;
 if p_starts<=now() then raise exception 'PAST_DATE'; end if;
 if p_activity is not null and not exists(select 1 from public.learning_activity_catalog a where a.id=p_activity and a.active) then raise exception 'INVALID_ACTIVITIES'; end if;
 if p_facilitator is not null and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_facilitator and m.active) then raise exception 'FORBIDDEN_TARGET'; end if;
 insert into public.training_sessions(organization_id,title,activity_id,facilitator_id,starts_at,ends_at,location,capacity,created_by)
 values(p_org,p_title,p_activity,p_facilitator,p_starts,p_ends,nullif(trim(p_location),''),p_capacity,p_actor) returning id into s;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'training_session_scheduled',jsonb_build_object('session',s));
 return s;
end $$;

-- Reprogramar o cancelar: quien la creó, owner o admin. Avisa a cada persona inscrita.
create function public.reschedule_training_session(p_org uuid,p_actor uuid,p_session uuid,p_starts timestamptz,p_ends timestamptz,p_cancel boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare s public.training_sessions; e record;
begin
 select * into s from public.training_sessions where id=p_session and organization_id=p_org for update;
 if s.id is null then raise exception 'NOT_FOUND'; end if;
 if s.status<>'scheduled' then raise exception 'NOT_CURRENT'; end if;
 if s.created_by<>p_actor and coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin') then raise exception 'FORBIDDEN'; end if;
 if p_cancel then update public.training_sessions set status='cancelled',updated_at=now() where id=s.id;
 else
  if p_starts<=now() then raise exception 'PAST_DATE'; end if;
  update public.training_sessions set starts_at=p_starts,ends_at=p_ends,updated_at=now() where id=s.id;
 end if;
 for e in select user_id from public.training_session_enrollments where session_id=s.id and status='enrolled' loop
  perform public.notify_in_app(e.user_id,'training:'||s.id::text||':'||case when p_cancel then 'cancelled' else 'moved:'||extract(epoch from p_starts)::bigint::text end,'assignment',
   case when p_cancel then 'Se canceló la sesión «' else 'Cambió la fecha de la sesión «' end||left(s.title,120)||'»','/teams/'||p_org::text||'/schedule');
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,case when p_cancel then 'training_session_cancelled' else 'training_session_rescheduled' end,jsonb_build_object('session',s.id));
end $$;

-- Inscribir: gestor con can_manage sobre la persona. Bloquea por cupo y por conflicto de horario
-- (otra sesión inscrita o indisponibilidad declarada que se solape).
create function public.enroll_training_session(p_org uuid,p_actor uuid,p_session uuid,p_user uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare s public.training_sessions;
begin
 if coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN'; end if;
 if not codezero_private.talent_can_manage(p_org,p_actor,p_user) then raise exception 'FORBIDDEN_TARGET'; end if;
 select * into s from public.training_sessions where id=p_session and organization_id=p_org for update;
 if s.id is null then raise exception 'NOT_FOUND'; end if;
 if s.status<>'scheduled' or s.starts_at<=now() then raise exception 'NOT_CURRENT'; end if;
 if exists(select 1 from public.training_session_enrollments where session_id=s.id and user_id=p_user and status='enrolled') then raise exception 'ALREADY_ENROLLED'; end if;
 if (select count(*) from public.training_session_enrollments where session_id=s.id and status='enrolled')>=s.capacity then raise exception 'FULL'; end if;
 if exists(select 1 from public.training_session_enrollments e join public.training_sessions o on o.id=e.session_id
   where e.user_id=p_user and e.organization_id=p_org and e.status='enrolled' and o.status='scheduled' and o.id<>s.id and tstzrange(o.starts_at,o.ends_at)&&tstzrange(s.starts_at,s.ends_at))
  or exists(select 1 from public.training_unavailability u where u.organization_id=p_org and u.user_id=p_user and tstzrange(u.starts_at,u.ends_at)&&tstzrange(s.starts_at,s.ends_at))
  then raise exception 'SCHEDULE_CONFLICT'; end if;
 insert into public.training_session_enrollments(session_id,organization_id,user_id,enrolled_by) values(s.id,p_org,p_user,p_actor)
 on conflict(session_id,user_id) do update set status='enrolled',enrolled_by=excluded.enrolled_by,enrolled_at=now();
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'training_enrolled',jsonb_build_object('session',s.id));
 perform public.notify_in_app(p_user,'training:'||s.id::text||':enrolled','assignment','Te inscribieron en «'||left(s.title,120)||'»','/teams/'||p_org::text||'/schedule');
end $$;

-- Asistencia: gestor de la persona (o quien creó la sesión) después del inicio. La persona puede retirarse antes del inicio.
create function public.set_training_enrollment_status(p_org uuid,p_actor uuid,p_session uuid,p_user uuid,p_status text)
returns void language plpgsql security invoker set search_path='' as $$
declare s public.training_sessions; e public.training_session_enrollments;
begin
 select * into s from public.training_sessions where id=p_session and organization_id=p_org;
 if s.id is null then raise exception 'NOT_FOUND'; end if;
 select * into e from public.training_session_enrollments where session_id=s.id and user_id=p_user for update;
 if e.session_id is null then raise exception 'NOT_FOUND'; end if;
 if p_status='withdrawn' then
  if p_actor<>p_user and not codezero_private.talent_can_manage(p_org,p_actor,p_user) then raise exception 'FORBIDDEN'; end if;
  if e.status<>'enrolled' or s.starts_at<=now() then raise exception 'NOT_CURRENT'; end if;
 elsif p_status in('attended','absent') then
  if p_actor=p_user then raise exception 'SELF_REVIEW'; end if;
  if not codezero_private.talent_can_manage(p_org,p_actor,p_user) and s.created_by<>p_actor then raise exception 'FORBIDDEN'; end if;
  if s.status<>'scheduled' or s.starts_at>now() or e.status='withdrawn' then raise exception 'NOT_CURRENT'; end if;
 else raise exception 'INVALID_STATUS'; end if;
 update public.training_session_enrollments set status=p_status where session_id=s.id and user_id=p_user;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'training_'||p_status,jsonb_build_object('session',s.id));
end $$;

create function public.declare_training_unavailability(p_org uuid,p_actor uuid,p_starts timestamptz,p_ends timestamptz,p_note text,p_remove uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare u uuid;
begin
 if codezero_private.talent_actor_role(p_org,p_actor) is null then raise exception 'FORBIDDEN'; end if;
 if p_remove is not null then
  delete from public.training_unavailability where id=p_remove and organization_id=p_org and user_id=p_actor;
  if not found then raise exception 'NOT_FOUND'; end if;
  return p_remove;
 end if;
 if (select count(*) from public.training_unavailability where organization_id=p_org and user_id=p_actor and ends_at>now())>=50 then raise exception 'LIMIT_REACHED'; end if;
 insert into public.training_unavailability(organization_id,user_id,starts_at,ends_at,note) values(p_org,p_actor,p_starts,p_ends,nullif(trim(p_note),'')) returning id into u;
 return u;
end $$;

-- ───────────── Internal Projects ─────────────
create function public.create_internal_project(p_org uuid,p_actor uuid,p_title text,p_summary text,p_skills text[],p_slots integer,p_hours integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare p uuid;
begin
 if coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN'; end if;
 insert into public.internal_projects(organization_id,title,summary,skills,slots,hours_per_week,owner_id) values(p_org,p_title,p_summary,coalesce(p_skills,'{}'),p_slots,p_hours,p_actor) returning id into p;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'internal_project_created',jsonb_build_object('project',p));
 return p;
end $$;

create function public.set_internal_project_status(p_org uuid,p_actor uuid,p_project uuid,p_status text) returns void language plpgsql security invoker set search_path='' as $$
declare p public.internal_projects;
begin
 select * into p from public.internal_projects where id=p_project and organization_id=p_org for update;
 if p.id is null then raise exception 'NOT_FOUND'; end if;
 if p.owner_id<>p_actor and coalesce(codezero_private.talent_actor_role(p_org,p_actor),'') not in('owner','admin') then raise exception 'FORBIDDEN'; end if;
 if p_status not in('open','in_progress','closed') or p.status='closed' then raise exception 'NOT_CURRENT'; end if;
 update public.internal_projects set status=p_status where id=p.id;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'internal_project_'||p_status,jsonb_build_object('project',p.id));
end $$;

-- Postulación voluntaria: solo la propia persona, empleada (no partner), con el proyecto abierto.
create function public.apply_internal_project(p_org uuid,p_actor uuid,p_project uuid,p_motivation text) returns void language plpgsql security invoker set search_path='' as $$
declare p public.internal_projects;
begin
 if codezero_private.talent_actor_role(p_org,p_actor) is null
  or exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_actor and coalesce(m.member_kind,'employee')<>'employee') then raise exception 'FORBIDDEN'; end if;
 select * into p from public.internal_projects where id=p_project and organization_id=p_org;
 if p.id is null then raise exception 'NOT_FOUND'; end if;
 if p.status<>'open' then raise exception 'NOT_CURRENT'; end if;
 if p.owner_id=p_actor then raise exception 'SELF_REVIEW'; end if;
 insert into public.internal_project_participants(project_id,organization_id,user_id,motivation) values(p.id,p_org,p_actor,trim(p_motivation))
 on conflict(project_id,user_id) do update set status='applied',motivation=excluded.motivation,applied_at=now(),decided_by=null,decided_at=null
  where public.internal_project_participants.status in('withdrawn','declined');
 if not found then raise exception 'ALREADY_ENROLLED'; end if;
 perform public.notify_in_app(p.owner_id,'project:'||p.id::text||':applied:'||p_actor::text||':'||extract(epoch from now())::bigint::text,'assignment','Nueva postulación a «'||left(p.title,120)||'»','/teams/'||p_org::text||'/projects');
end $$;

-- Decidir, retirarse, registrar evidencia y evaluar. Evaluación humana por responsable del proyecto
-- o gestor de la persona, nunca por la persona misma, y solo con evidencia registrada.
create function public.update_internal_participation(p_org uuid,p_actor uuid,p_project uuid,p_user uuid,p_action text,p_text text,p_evaluation text)
returns void language plpgsql security invoker set search_path='' as $$
declare p public.internal_projects; x public.internal_project_participants; reviewer boolean;
begin
 select * into p from public.internal_projects where id=p_project and organization_id=p_org for update;
 if p.id is null then raise exception 'NOT_FOUND'; end if;
 select * into x from public.internal_project_participants where project_id=p.id and user_id=p_user for update;
 if x.project_id is null then raise exception 'NOT_FOUND'; end if;
 reviewer:=p_actor<>p_user and codezero_private.talent_actor_role(p_org,p_actor) is not null
  and (p.owner_id=p_actor or codezero_private.talent_can_manage(p_org,p_actor,p_user) or codezero_private.talent_actor_role(p_org,p_actor) in('owner','admin'));
 if p_action in('accept','decline') then
  if p_actor=p_user then raise exception 'SELF_REVIEW'; end if;
  if not reviewer then raise exception 'FORBIDDEN'; end if;
  if x.status<>'applied' or p.status='closed' then raise exception 'NOT_CURRENT'; end if;
  if p_action='accept' and (select count(*) from public.internal_project_participants where project_id=p.id and status in('accepted','completed'))>=p.slots then raise exception 'FULL'; end if;
  update public.internal_project_participants set status=case when p_action='accept' then 'accepted' else 'declined' end,decided_by=p_actor,decided_at=now() where project_id=p.id and user_id=p_user;
  perform public.notify_in_app(p_user,'project:'||p.id::text||':'||p_action||':'||extract(epoch from now())::bigint::text,'assignment',
   case when p_action='accept' then 'Te aceptaron en «' else 'No avanzó tu postulación a «' end||left(p.title,120)||'»','/teams/'||p_org::text||'/projects');
 elsif p_action='withdraw' then
  if p_actor<>p_user then raise exception 'FORBIDDEN'; end if;
  if x.status not in('applied','accepted') then raise exception 'NOT_CURRENT'; end if;
  update public.internal_project_participants set status='withdrawn' where project_id=p.id and user_id=p_user;
 elsif p_action='evidence' then
  if p_actor<>p_user then raise exception 'FORBIDDEN'; end if;
  if x.status<>'accepted' then raise exception 'NOT_CURRENT'; end if;
  if coalesce(length(trim(p_text)),0) not between 20 and 2000 then raise exception 'NOTE_REQUIRED'; end if;
  update public.internal_project_participants set evidence_note=trim(p_text) where project_id=p.id and user_id=p_user;
 elsif p_action='evaluate' then
  if p_actor=p_user then raise exception 'SELF_REVIEW'; end if;
  if not reviewer then raise exception 'FORBIDDEN'; end if;
  if x.status<>'accepted' or x.evidence_note is null then raise exception 'EVIDENCE_REQUIRED'; end if;
  if p_evaluation not in('meets','developing') or coalesce(length(trim(p_text)),0) not between 10 and 2000 then raise exception 'NOTE_REQUIRED'; end if;
  update public.internal_project_participants set status='completed',evaluation=p_evaluation,evaluation_note=trim(p_text),evaluated_by=p_actor,evaluated_at=now() where project_id=p.id and user_id=p_user;
  perform public.notify_in_app(p_user,'project:'||p.id::text||':evaluated','assignment','Tu participación en «'||left(p.title,120)||'» fue evaluada','/teams/'||p_org::text||'/projects');
 else raise exception 'INVALID_STATUS'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'internal_project_'||p_action,jsonb_build_object('project',p.id));
end $$;

revoke all on function codezero_private.talent_actor_role(uuid,uuid),codezero_private.talent_can_manage(uuid,uuid,uuid),
 public.define_compliance_requirement(uuid,uuid,text,text,uuid,text[],text,integer),public.set_compliance_requirement_active(uuid,uuid,uuid,boolean),public.compliance_overdue_reminders(),
 public.schedule_training_session(uuid,uuid,text,bigint,uuid,timestamptz,timestamptz,text,integer),public.reschedule_training_session(uuid,uuid,uuid,timestamptz,timestamptz,boolean),
 public.enroll_training_session(uuid,uuid,uuid,uuid),public.set_training_enrollment_status(uuid,uuid,uuid,uuid,text),public.declare_training_unavailability(uuid,uuid,timestamptz,timestamptz,text,uuid),
 public.create_internal_project(uuid,uuid,text,text,text[],integer,integer),public.set_internal_project_status(uuid,uuid,uuid,text),public.apply_internal_project(uuid,uuid,uuid,text),
 public.update_internal_participation(uuid,uuid,uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function codezero_private.talent_actor_role(uuid,uuid),codezero_private.talent_can_manage(uuid,uuid,uuid),
 public.define_compliance_requirement(uuid,uuid,text,text,uuid,text[],text,integer),public.set_compliance_requirement_active(uuid,uuid,uuid,boolean),public.compliance_overdue_reminders(),
 public.schedule_training_session(uuid,uuid,text,bigint,uuid,timestamptz,timestamptz,text,integer),public.reschedule_training_session(uuid,uuid,uuid,timestamptz,timestamptz,boolean),
 public.enroll_training_session(uuid,uuid,uuid,uuid),public.set_training_enrollment_status(uuid,uuid,uuid,uuid,text),public.declare_training_unavailability(uuid,uuid,timestamptz,timestamptz,text,uuid),
 public.create_internal_project(uuid,uuid,text,text,text[],integer,integer),public.set_internal_project_status(uuid,uuid,uuid,text),public.apply_internal_project(uuid,uuid,uuid,text),
 public.update_internal_participation(uuid,uuid,uuid,uuid,text,text,text) to service_role;

-- Desactivado hasta encender GARCILOGA_TALENT_CORE_ENABLED; el runner ignora tipos sin manejador.
insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority,enabled) values('compliance.reminders',1440,450,200,false) on conflict(kind) do nothing;
