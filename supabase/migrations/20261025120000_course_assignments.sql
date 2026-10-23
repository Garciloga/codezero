-- Roadmap · «Asignar cursos completos por competencia y equipo» en producción. Additive.
-- Asigna cursos PUBLICADOS (AC-07) a personas o equipos con competencia prioritaria, intensidad y plazo.
-- Tabla propia: los cursos publicados usan uuid y no encajan en learning_assignments (bigint).
-- Quien asigna debe poder gestionar a cada persona (organization_access.can_manage), comprobado en SQL.
-- El avance es lectura de lecciones: no evalúa desempeño, no certifica y no decide ascensos.

create table public.organization_course_assignments(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 user_id uuid not null,
 course_id uuid not null references public.course_drafts(id) on delete cascade,
 team_id uuid,
 competency text not null check(competency in('communication','diagnosis','data','prioritization','documentation','deescalation','negotiation','planning','technical','collaboration')),
 emphasis text not null check(emphasis in('base','focused','intensive')),
 due_at timestamptz not null,
 assigned_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 revoked_at timestamptz,
 revoked_by uuid references public.profiles(id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 foreign key(organization_id,team_id) references public.organization_teams(organization_id,id) on delete set null (team_id)
);
create unique index course_assignments_one_active on public.organization_course_assignments(organization_id,user_id,course_id) where revoked_at is null;
create index course_assignments_org on public.organization_course_assignments(organization_id,due_at) where revoked_at is null;
create index course_assignments_user on public.organization_course_assignments(user_id) where revoked_at is null;

alter table public.organization_course_assignments enable row level security;
revoke all on public.organization_course_assignments from public,anon,authenticated;
grant select on public.organization_course_assignments to authenticated;
grant all on public.organization_course_assignments to service_role;
-- La persona ve solo sus asignaciones, mientras su membresía siga activa. Gestores leen vía servidor.
create policy course_assignments_own_read on public.organization_course_assignments for select to authenticated
 using(user_id=(select auth.uid()) and exists(select 1 from public.organization_memberships m
  where m.organization_id=organization_course_assignments.organization_id and m.user_id=(select auth.uid()) and m.active));

create function public.assign_published_course(p_org uuid,p_actor uuid,p_course uuid,p_targets uuid[],p_team uuid,p_competency text,p_emphasis text,p_due date)
returns integer language plpgsql security invoker set search_path='' as $$
declare v_due timestamptz; v_title text; v_slug text; t uuid; n integer:=0; v_targets uuid[];
begin
 if not codezero_private.can_manage_training(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_due is null or p_due<(now() at time zone 'America/Mexico_City')::date or p_due>(now() at time zone 'America/Mexico_City')::date+365 then raise exception 'INVALID_DUE'; end if;
 if p_competency not in('communication','diagnosis','data','prioritization','documentation','deescalation','negotiation','planning','technical','collaboration')
  or p_emphasis not in('base','focused','intensive') then raise exception 'INVALID_ASSIGNMENT'; end if;
 select d.slug,v.content->>'title' into v_slug,v_title from public.course_drafts d join public.course_draft_versions v on v.course_id=d.id and v.state='published'
  where d.id=p_course and d.archived_at is null;
 if v_slug is null then raise exception 'COURSE_UNAVAILABLE'; end if;
 if p_team is not null and not exists(select 1 from public.organization_teams x where x.id=p_team and x.organization_id=p_org) then raise exception 'UNKNOWN_TEAM'; end if;
 select array_agg(distinct x) into v_targets from (
  select unnest(coalesce(p_targets,'{}'::uuid[])) x
  union select tm.user_id from public.organization_team_members tm where p_team is not null and tm.organization_id=p_org and tm.team_id=p_team
 ) s where x<>p_actor;
 if v_targets is null or cardinality(v_targets)=0 then raise exception 'NO_TARGETS'; end if;
 if cardinality(v_targets)>500 then raise exception 'INVALID_TARGETS'; end if;
 foreach t in array v_targets loop
  if not exists(select 1 from codezero_private.organization_access v join public.organization_memberships m on m.organization_id=v.organization_id and m.user_id=v.target_id and m.active
   where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=t and v.can_manage) then raise exception 'FORBIDDEN_TARGET'; end if;
 end loop;
 v_due:=(p_due::text||' 23:59:59')::timestamp at time zone 'America/Mexico_City';
 -- Repetir no duplica: conserva el plazo más cercano y actualiza competencia e intensidad.
 foreach t in array v_targets loop
  insert into public.organization_course_assignments(organization_id,user_id,course_id,team_id,competency,emphasis,due_at,assigned_by)
  values(p_org,t,p_course,p_team,p_competency,p_emphasis,v_due,p_actor)
  on conflict(organization_id,user_id,course_id) where revoked_at is null do update set competency=excluded.competency,emphasis=excluded.emphasis,
   due_at=least(public.organization_course_assignments.due_at,excluded.due_at),team_id=coalesce(excluded.team_id,public.organization_course_assignments.team_id),updated_at=now();
  perform public.notify_in_app(t,'course-assignment:'||p_org::text||':'||p_course::text,'assignment','Te asignaron el curso «'||left(coalesce(v_title,v_slug),100)||'»','/courses/'||v_slug);
  n:=n+1;
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'course_assigned',
  jsonb_build_object('course',p_course,'targets',n,'team',p_team,'competency',p_competency,'emphasis',p_emphasis,'due',v_due));
 return n;
end $$;

create function public.revoke_course_assignment(p_org uuid,p_actor uuid,p_assignment uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare a public.organization_course_assignments;
begin
 if not codezero_private.can_manage_training(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into a from public.organization_course_assignments where id=p_assignment and organization_id=p_org and revoked_at is null for update;
 if a.id is null then raise exception 'NOT_FOUND'; end if;
 if not exists(select 1 from codezero_private.organization_access v where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=a.user_id and v.can_manage)
  then raise exception 'FORBIDDEN_TARGET'; end if;
 -- Revocar conserva el historial y las lecturas de la persona.
 update public.organization_course_assignments set revoked_at=now(),revoked_by=p_actor,updated_at=now() where id=a.id;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,a.user_id,'course_assignment_revoked',jsonb_build_object('assignment',a.id,'course',a.course_id));
end $$;

revoke all on function public.assign_published_course(uuid,uuid,uuid,uuid[],uuid,text,text,date),public.revoke_course_assignment(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.assign_published_course(uuid,uuid,uuid,uuid[],uuid,text,text,date),public.revoke_course_assignment(uuid,uuid,uuid) to service_role;
