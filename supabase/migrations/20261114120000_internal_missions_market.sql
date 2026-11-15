-- Garciloga · Mercado interno de misiones (idea 1 de Danielo). BORRADOR: no aplicar sin autorización de Isaac.
-- Extiende el Banco de retos (20261103110000 + 20261103130000); no crea un segundo modelo de retos.
--  * Una misión es un reto con application_mode='apply': el colaborador solicita y un líder elige.
--  * La entrega, la revisión humana y la evidencia siguen el pipeline existente
--    (learning_practice_submissions → review_training_practice → learning_evidence_history).
--    Esta migración NO escribe evidencia ni cambia reglas de validación.
--  * "Misión completada" (entrega aceptada como trabajo) es distinto de "evidencia validada" (revisión humana
--    con rúbrica y sin errores críticos). Aceptar una entrega no crea ni modifica evidencia.
-- Requiere 20261107090000 (derechos por módulo): las funciones que crean, solicitan, eligen o aceptan exigen el derecho
-- `internal_missions` (incluido en Enterprise Base, ver 20261114130000) y fallan cerradas con MISSION_MODULE_NOT_INCLUDED.
-- Retirar una solicitud siempre se permite, aunque el derecho caduque.
-- Sin cambios a Auth, RLS existente, Stripe, planes ni cuotas. Escrituras solo vía funciones de service_role
-- con el actor verificado en servidor; los clientes autenticados solo leen bajo RLS.

do $guard$ begin
 if to_regprocedure('codezero_private.org_module_access(uuid,uuid,text)') is null then raise exception 'COMMERCIAL_MODULES_NOT_INSTALLED'; end if;
end $guard$;

alter table public.organization_challenges
 add column application_mode text not null default 'invite' check(application_mode in ('invite','apply')),
 add column real_context text not null default '' check(char_length(real_context)<=2000);
-- Integridad compuesta: una solicitud solo puede apuntar a un reto de su misma organización.
alter table public.organization_challenges add constraint organization_challenges_id_org unique(id,organization_id);

alter table public.organization_challenge_participants
 add column delivery_accepted_at timestamptz,
 add column delivery_accepted_by uuid references auth.users(id),
 add constraint participant_delivery_requires_accepted check(delivery_accepted_at is null or status='accepted'),
 add constraint participant_delivery_pair check((delivery_accepted_at is null)=(delivery_accepted_by is null));

alter table public.organization_challenge_audit drop constraint organization_challenge_audit_action_check;
alter table public.organization_challenge_audit add constraint organization_challenge_audit_action_check
 check(action in ('create','update','open','close','invite','accept','decline','withdraw','recognize',
  'apply','apply_withdraw','select','reject_applicant','accept_delivery'));

create table public.organization_challenge_applications (
 challenge_id uuid not null,
 organization_id uuid not null,
 user_id uuid not null,
 motivation text not null check(char_length(motivation) between 10 and 500),
 status text not null default 'pending' check(status in ('pending','selected','declined','withdrawn')),
 decided_by uuid references auth.users(id),
 decided_at timestamptz,
 created_at timestamptz not null default now(),
 primary key(challenge_id,user_id),
 foreign key(challenge_id,organization_id) references public.organization_challenges(id,organization_id) on delete cascade,
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 check((status in ('selected','declined'))=(decided_at is not null and decided_by is not null))
);
create index organization_challenge_applications_user on public.organization_challenge_applications(organization_id,user_id,status);
-- Cover both foreign keys so deletes/updates on the parent rows do not scan the applications table.
create index organization_challenge_applications_challenge_org on public.organization_challenge_applications(challenge_id,organization_id);
create index organization_challenge_applications_decided_by on public.organization_challenge_applications(decided_by);

alter table public.organization_challenge_applications enable row level security;
revoke all on public.organization_challenge_applications from public,anon,authenticated;
grant select on public.organization_challenge_applications to authenticated;
grant all on public.organization_challenge_applications to service_role;
-- Una solicitud la ve quien la hizo o quien, según el grafo de acceso existente, puede ver a esa persona.
-- Un colaborador nunca ve las solicitudes de otros.
create policy challenge_application_read on public.organization_challenge_applications for select to authenticated using(
 user_id=(select auth.uid()) or exists(select 1 from codezero_private.organization_access a
  where a.organization_id=organization_challenge_applications.organization_id and a.target_id=organization_challenge_applications.user_id and a.viewer_id=(select auth.uid()))
);

-- Misiones activas = participación aceptada en un reto abierto con entrega aún no aceptada. Tope inicial: 2.
create function public.mission_active_count(p_org uuid,p_user uuid) returns integer language sql stable security invoker set search_path='' as $$
 select count(*)::integer from public.organization_challenge_participants p join public.organization_challenges c on c.id=p.challenge_id
 where p.organization_id=p_org and p.user_id=p_user and p.status='accepted' and p.delivery_accepted_at is null and c.status='open' and c.application_mode='apply'
$$;

-- save_organization_challenge ganó dos parámetros opcionales; los llamadores del Banco de retos siguen funcionando.
drop function public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz);
create function public.save_organization_challenge(p_actor uuid,p_org uuid,p_id uuid,p_expected_revision integer,p_title text,p_brief text,p_requirements text,
 p_activity text,p_competencies text[],p_max integer,p_team_mode boolean,p_due timestamptz,p_application_mode text default 'invite',p_real_context text default '')
returns uuid language plpgsql security invoker set search_path='' as $$
declare r text; a public.learning_activity_catalog; c public.organization_challenges; new_id uuid;
begin
 r:=public.challenge_actor_role(p_org,p_actor);
 if r is null or r not in ('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN';end if;
 if p_application_mode is null or p_application_mode not in ('invite','apply') or char_length(coalesce(p_real_context,''))>2000 then raise exception 'INVALID_MISSION_INPUT';end if;
 -- Las misiones por solicitud exigen el derecho internal_missions; el Banco de retos por invitación no cambia.
 if p_application_mode='apply' and not codezero_private.org_module_access(p_org,p_actor,'internal_missions') then raise exception 'MISSION_MODULE_NOT_INCLUDED';end if;
 select * into a from public.learning_activity_catalog where content_key=p_activity and active;
 if not found or a.kind not in ('deliverable','project','capstone') then raise exception 'INVALID_CHALLENGE_ACTIVITY';end if;
 if not (p_competencies <@ a.competencies) then raise exception 'INVALID_CHALLENGE_COMPETENCIES';end if;
 if p_due is not null and p_due<now() then raise exception 'INVALID_CHALLENGE_DUE';end if;
 if p_id is null then
  insert into public.organization_challenges(organization_id,title,brief,requirements,activity_key,competencies,max_participants,team_mode,due_at,created_by,application_mode,real_context)
  values(p_org,p_title,p_brief,coalesce(p_requirements,''),p_activity,p_competencies,p_max,p_team_mode,p_due,p_actor,p_application_mode,coalesce(p_real_context,'')) returning id into new_id;
  insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(new_id,p_org,p_actor,'create');
  return new_id;
 end if;
 select * into c from public.organization_challenges where id=p_id and organization_id=p_org for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if c.revision<>p_expected_revision then raise exception 'REVISION_CONFLICT';end if;
 if c.status='closed' then raise exception 'CHALLENGE_CLOSED';end if;
 -- La modalidad solo cambia mientras es borrador: nadie debe perder una solicitud porque el reto cambió de reglas.
 if c.status<>'draft' and c.application_mode<>p_application_mode then raise exception 'MISSION_MODE_LOCKED';end if;
 if p_max<(select count(*) from public.organization_challenge_participants where challenge_id=p_id and status in ('invited','accepted')) then raise exception 'CHALLENGE_FULL';end if;
 update public.organization_challenges set title=p_title,brief=p_brief,requirements=coalesce(p_requirements,''),activity_key=p_activity,competencies=p_competencies,
  max_participants=p_max,team_mode=p_team_mode,due_at=p_due,application_mode=p_application_mode,real_context=coalesce(p_real_context,''),updated_at=now(),revision=revision+1 where id=p_id;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(p_id,p_org,p_actor,'update');
 return p_id;
end $$;

-- Solo un colaborador solicita; los líderes publican y eligen. Máximo 5 solicitudes pendientes por persona.
create function public.apply_organization_challenge(p_actor uuid,p_org uuid,p_id uuid,p_motivation text) returns text language plpgsql security invoker set search_path='' as $$
declare r text; c public.organization_challenges; app public.organization_challenge_applications; m text;
begin
 r:=public.challenge_actor_role(p_org,p_actor);
 if r is distinct from 'learner' then raise exception 'FORBIDDEN';end if;
 if not codezero_private.org_module_access(p_org,p_actor,'internal_missions') then raise exception 'MISSION_MODULE_NOT_INCLUDED';end if;
 m:=trim(coalesce(p_motivation,''));
 if char_length(m) not between 10 and 500 then raise exception 'INVALID_MISSION_APPLICATION';end if;
 select * into c from public.organization_challenges where id=p_id and organization_id=p_org for update;
 if not found or c.status<>'open' then raise exception 'CHALLENGE_NOT_OPEN';end if;
 if c.application_mode<>'apply' then raise exception 'MISSION_NOT_ACCEPTING_APPLICATIONS';end if;
 if exists(select 1 from public.organization_challenge_participants where challenge_id=p_id and user_id=p_actor) then raise exception 'MISSION_ALREADY_PARTICIPATING';end if;
 if public.mission_active_count(p_org,p_actor)>=2 then raise exception 'MISSION_ACTIVE_LIMIT';end if;
 if (select count(*) from public.organization_challenge_applications where organization_id=p_org and user_id=p_actor and status='pending')>=5 then raise exception 'MISSION_TOO_MANY_APPLICATIONS';end if;
 select * into app from public.organization_challenge_applications where challenge_id=p_id and user_id=p_actor for update;
 if found then
  if app.status in ('pending','selected') then raise exception 'MISSION_ALREADY_APPLIED';end if;
  if app.status='declined' then raise exception 'MISSION_APPLICATION_DECLINED';end if;
  update public.organization_challenge_applications set status='pending',motivation=m,created_at=now(),decided_by=null,decided_at=null where challenge_id=p_id and user_id=p_actor;
 else
  insert into public.organization_challenge_applications(challenge_id,organization_id,user_id,motivation) values(p_id,p_org,p_actor,m);
 end if;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(p_id,p_org,p_actor,'apply');
 return 'pending';
end $$;

create function public.withdraw_organization_challenge_application(p_actor uuid,p_org uuid,p_id uuid) returns text language plpgsql security invoker set search_path='' as $$
declare app public.organization_challenge_applications;
begin
 if public.challenge_actor_role(p_org,p_actor) is null then raise exception 'FORBIDDEN';end if;
 select * into app from public.organization_challenge_applications where challenge_id=p_id and organization_id=p_org and user_id=p_actor for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if app.status<>'pending' then raise exception 'INVALID_MISSION_TRANSITION';end if;
 update public.organization_challenge_applications set status='withdrawn' where challenge_id=p_id and user_id=p_actor;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(p_id,p_org,p_actor,'apply_withdraw');
 return 'withdrawn';
end $$;

-- Un líder elige o rechaza. Managers/supervisores solo deciden sobre personas de su grafo de acceso.
create function public.decide_organization_challenge_application(p_actor uuid,p_org uuid,p_id uuid,p_user uuid,p_decision text) returns text language plpgsql security invoker set search_path='' as $$
declare r text; c public.organization_challenges; app public.organization_challenge_applications;
begin
 r:=public.challenge_actor_role(p_org,p_actor);
 if r is null or r not in ('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN';end if;
 if p_decision is null or p_decision not in ('select','decline') then raise exception 'INVALID_MISSION_APPLICATION';end if;
 if not codezero_private.org_module_access(p_org,p_actor,'internal_missions') then raise exception 'MISSION_MODULE_NOT_INCLUDED';end if;
 if p_user=p_actor then raise exception 'FORBIDDEN';end if;
 if r in ('manager','supervisor') and not exists(select 1 from codezero_private.organization_access a where a.organization_id=p_org and a.viewer_id=p_actor and a.target_id=p_user) then raise exception 'FORBIDDEN';end if;
 select * into c from public.organization_challenges where id=p_id and organization_id=p_org for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if c.status<>'open' then raise exception 'CHALLENGE_NOT_OPEN';end if;
 select * into app from public.organization_challenge_applications where challenge_id=p_id and organization_id=p_org and user_id=p_user for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if app.status<>'pending' then raise exception 'INVALID_MISSION_TRANSITION';end if;
 if p_decision='decline' then
  update public.organization_challenge_applications set status='declined',decided_by=p_actor,decided_at=now() where challenge_id=p_id and user_id=p_user;
  insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action,target_id) values(p_id,p_org,p_actor,'reject_applicant',p_user);
  return 'declined';
 end if;
 if public.challenge_actor_role(p_org,p_user) is null then raise exception 'INVALID_MISSION_APPLICATION';end if;
 if exists(select 1 from public.organization_challenge_participants where challenge_id=p_id and user_id=p_user) then raise exception 'MISSION_ALREADY_PARTICIPATING';end if;
 if public.mission_active_count(p_org,p_user)>=2 then raise exception 'MISSION_ACTIVE_LIMIT';end if;
 if (select count(*) from public.organization_challenge_participants where challenge_id=p_id and status in ('invited','accepted'))>=c.max_participants then raise exception 'CHALLENGE_FULL';end if;
 insert into public.organization_challenge_participants(challenge_id,organization_id,user_id,status,invited_by,responded_at) values(p_id,p_org,p_user,'accepted',p_actor,now());
 update public.organization_challenge_applications set status='selected',decided_by=p_actor,decided_at=now() where challenge_id=p_id and user_id=p_user;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action,target_id) values(p_id,p_org,p_actor,'select',p_user);
 return 'selected';
end $$;

-- "Misión completada": un líder acepta la entrega como trabajo. Exige una entrega real posterior a la asignación,
-- no la acepta quien la hizo, y NO crea ni modifica evidencia (eso solo lo hace la revisión con rúbrica).
create function public.accept_mission_delivery(p_actor uuid,p_org uuid,p_id uuid,p_user uuid) returns text language plpgsql security invoker set search_path='' as $$
declare r text; c public.organization_challenges; p public.organization_challenge_participants;
begin
 r:=public.challenge_actor_role(p_org,p_actor);
 if r is null or r not in ('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN';end if;
 if p_user=p_actor then raise exception 'SELF_ACCEPT_FORBIDDEN';end if;
 if not codezero_private.org_module_access(p_org,p_actor,'internal_missions') then raise exception 'MISSION_MODULE_NOT_INCLUDED';end if;
 if r in ('manager','supervisor') and not exists(select 1 from codezero_private.organization_access a where a.organization_id=p_org and a.viewer_id=p_actor and a.target_id=p_user) then raise exception 'FORBIDDEN';end if;
 select * into c from public.organization_challenges where id=p_id and organization_id=p_org for update;
 if not found then raise exception 'NOT_FOUND';end if;
 select * into p from public.organization_challenge_participants where challenge_id=p_id and organization_id=p_org and user_id=p_user for update;
 if not found or p.status<>'accepted' then raise exception 'NOT_FOUND';end if;
 if p.delivery_accepted_at is not null then raise exception 'MISSION_ALREADY_ACCEPTED';end if;
 if not exists(select 1 from public.learning_practice_submissions s join public.learning_activity_catalog a on a.id=s.activity_id
  where s.user_id=p_user and s.organization_id=p_org and a.content_key=c.activity_key and s.created_at>=p.responded_at) then raise exception 'MISSION_NO_DELIVERY';end if;
 update public.organization_challenge_participants set delivery_accepted_at=now(),delivery_accepted_by=p_actor where challenge_id=p_id and user_id=p_user;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action,target_id) values(p_id,p_org,p_actor,'accept_delivery',p_user);
 return 'accepted';
end $$;

revoke all on function public.mission_active_count(uuid,uuid),
 public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz,text,text),
 public.apply_organization_challenge(uuid,uuid,uuid,text),
 public.withdraw_organization_challenge_application(uuid,uuid,uuid),
 public.decide_organization_challenge_application(uuid,uuid,uuid,uuid,text),
 public.accept_mission_delivery(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.mission_active_count(uuid,uuid),
 public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz,text,text),
 public.apply_organization_challenge(uuid,uuid,uuid,text),
 public.withdraw_organization_challenge_application(uuid,uuid,uuid),
 public.decide_organization_challenge_application(uuid,uuid,uuid,uuid,text),
 public.accept_mission_delivery(uuid,uuid,uuid,uuid) to service_role;
