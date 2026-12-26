-- Bloque 3 · B3.6 · Mentorías internas y feedback 180°/360° con consentimiento. Additive.
-- Privacidad aplicada en SQL: nadie lee estas tablas directamente; todo pasa por funciones que
-- reciben la identidad verificada en el servidor. Sin puntajes: feedback cualitativo de desarrollo.
-- No es evaluación de desempeño y no se usa para decisiones de contratación, sueldo o ascenso.

create table public.feedback_requests(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 subject_id uuid not null,
 kind text not null check(kind in('180','360')),
 focus text not null check(length(focus) between 10 and 500),
 share_with_manager boolean not null default false,
 closes_at timestamptz not null,
 closed_at timestamptz,
 created_at timestamptz not null default now(),
 foreign key(organization_id,subject_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create index feedback_requests_subject on public.feedback_requests(organization_id,subject_id,created_at desc);

create table public.feedback_reviewers(
 request_id uuid not null references public.feedback_requests(id) on delete cascade,
 reviewer_id uuid not null,
 relation text not null check(relation in('self','manager','peer','report')),
 strengths text check(length(strengths) between 10 and 3000),
 improve text check(length(improve) between 10 and 3000),
 example text check(length(example)<=3000),
 submitted_at timestamptz,
 declined_at timestamptz,
 primary key(request_id,reviewer_id)
);
create index feedback_reviewers_reviewer on public.feedback_reviewers(reviewer_id,submitted_at);

create table public.mentoring_pairs(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 mentor_id uuid not null,
 mentee_id uuid not null,
 goal text not null check(length(goal) between 10 and 1000),
 proposed_by uuid not null,
 mentor_accepted_at timestamptz,
 mentee_accepted_at timestamptz,
 ended_at timestamptz, ended_by uuid,
 created_at timestamptz not null default now(),
 check(mentor_id<>mentee_id),
 check(proposed_by in(mentor_id,mentee_id)),
 foreign key(organization_id,mentor_id) references public.organization_memberships(organization_id,user_id) on delete cascade,
 foreign key(organization_id,mentee_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create unique index mentoring_pairs_one_open on public.mentoring_pairs(organization_id,mentor_id,mentee_id) where ended_at is null;

alter table public.feedback_requests enable row level security;
alter table public.feedback_reviewers enable row level security;
alter table public.mentoring_pairs enable row level security;
revoke all on public.feedback_requests,public.feedback_reviewers,public.mentoring_pairs from public,anon,authenticated;
grant all on public.feedback_requests,public.feedback_reviewers,public.mentoring_pairs to service_role;

create function codezero_private.active_member(p_org uuid,p_user uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id join public.organizations o on o.id=m.organization_id
  where m.organization_id=p_org and m.user_id=p_user and m.active and o.active and p.status='active')
$$;

-- Colegas reales: mismo manager, personas que le reportan o compañeros de equipo. Limita a quién
-- se puede invitar a un 360° o proponer mentoría sin abrir el directorio completo de la empresa.
create function codezero_private.colleagues(p_org uuid,p_user uuid) returns table(user_id uuid,display_name text) language sql stable security invoker set search_path='' as $$
 select distinct m.user_id,m.display_name from public.organization_memberships m
 join public.organization_memberships me on me.organization_id=m.organization_id and me.user_id=p_user
 where m.organization_id=p_org and m.active and m.user_id<>p_user and (
  (me.reports_to is not null and m.reports_to=me.reports_to) or m.reports_to=p_user or m.user_id=me.reports_to
  or exists(select 1 from public.organization_team_members a join public.organization_team_members b on b.organization_id=a.organization_id and b.team_id=a.team_id
   where a.organization_id=p_org and a.user_id=p_user and b.user_id=m.user_id))
$$;
create function public.my_colleagues(p_org uuid,p_actor uuid) returns table(user_id uuid,display_name text) language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.active_member(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 return query select c.user_id,c.display_name from codezero_private.colleagues(p_org,p_actor) c order by c.display_name;
end $$;

-- Solo la persona evaluada inicia su feedback (consentimiento). 180°: ella y su manager directo.
-- 360°: además 3 a 12 colegas o reportes que ella elige. Las relaciones se derivan de reports_to.
create function public.start_feedback(p_org uuid,p_actor uuid,p_kind text,p_focus text,p_reviewers uuid[],p_days integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r uuid; boss uuid; x uuid; rel text;
begin
 if not codezero_private.active_member(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_kind not in('180','360') or p_days not between 7 and 30 then raise exception 'INVALID_REQUEST'; end if;
 if exists(select 1 from public.feedback_requests where organization_id=p_org and subject_id=p_actor and closed_at is null and closes_at>now()) then raise exception 'ALREADY_OPEN'; end if;
 select reports_to into boss from public.organization_memberships where organization_id=p_org and user_id=p_actor;
 if boss is null or not codezero_private.active_member(p_org,boss) then raise exception 'NO_MANAGER'; end if;
 if p_kind='360' and (p_reviewers is null or cardinality(p_reviewers) not between 3 and 12) then raise exception 'REVIEWERS_REQUIRED'; end if;
 insert into public.feedback_requests(organization_id,subject_id,kind,focus,closes_at) values(p_org,p_actor,p_kind,p_focus,now()+make_interval(days=>p_days)) returning id into r;
 insert into public.feedback_reviewers(request_id,reviewer_id,relation) values(r,p_actor,'self'),(r,boss,'manager');
 if p_kind='360' then
  foreach x in array p_reviewers loop
   if x=p_actor or x=boss then continue; end if;
   if not codezero_private.active_member(p_org,x) or not exists(select 1 from codezero_private.colleagues(p_org,p_actor) c where c.user_id=x) then raise exception 'INVALID_REVIEWER'; end if;
   rel:=case when exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=x and reports_to=p_actor) then 'report' else 'peer' end;
   insert into public.feedback_reviewers(request_id,reviewer_id,relation) values(r,x,rel) on conflict do nothing;
   perform public.notify_in_app(x,'feedback:'||r::text||':invite','review','Te pidieron feedback de desarrollo','/teams/'||p_org::text||'/feedback');
  end loop;
  if (select count(*) from public.feedback_reviewers where request_id=r and relation in('peer','report'))<3 then raise exception 'REVIEWERS_REQUIRED'; end if;
 end if;
 perform public.notify_in_app(boss,'feedback:'||r::text||':invite','review','Te pidieron feedback de desarrollo','/teams/'||p_org::text||'/feedback');
 return r;
end $$;

create function public.submit_feedback(p_org uuid,p_actor uuid,p_request uuid,p_strengths text,p_improve text,p_example text,p_decline boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare q public.feedback_requests;
begin
 select * into q from public.feedback_requests where id=p_request and organization_id=p_org;
 if q.id is null or q.closed_at is not null or q.closes_at<=now() then raise exception 'CLOSED'; end if;
 if not codezero_private.active_member(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_decline then
  update public.feedback_reviewers set declined_at=now() where request_id=q.id and reviewer_id=p_actor and relation<>'self' and submitted_at is null;
 else
  update public.feedback_reviewers set strengths=trim(p_strengths),improve=trim(p_improve),example=nullif(trim(p_example),''),submitted_at=now(),declined_at=null
  where request_id=q.id and reviewer_id=p_actor;
 end if;
 if not found then raise exception 'NOT_INVITED'; end if;
end $$;

-- La persona evaluada decide compartir con su manager y puede cerrar antes de tiempo.
create function public.update_feedback_request(p_org uuid,p_actor uuid,p_request uuid,p_share boolean,p_close boolean) returns void language plpgsql security invoker set search_path='' as $$
begin
 update public.feedback_requests set share_with_manager=coalesce(p_share,share_with_manager),closed_at=case when p_close then coalesce(closed_at,now()) else closed_at end
 where id=p_request and organization_id=p_org and subject_id=p_actor;
 if not found then raise exception 'FORBIDDEN'; end if;
end $$;

-- Resultados con anonimato en SQL. Ven: la persona evaluada; su manager solo si ella compartió.
-- Colegas y reportes: solo si su grupo tiene 3+ respuestas, sin nombre y en orden aleatorio.
create function public.feedback_results(p_org uuid,p_actor uuid,p_request uuid)
returns table(relation text,author_visible boolean,reviewer_id uuid,strengths text,improve text,example text) language plpgsql security invoker set search_path='' as $$
declare q public.feedback_requests; boss uuid;
begin
 select * into q from public.feedback_requests where id=p_request and organization_id=p_org;
 if q.id is null then raise exception 'NOT_FOUND'; end if;
 select reports_to into boss from public.organization_memberships where organization_id=p_org and user_id=q.subject_id;
 if not (p_actor=q.subject_id or (q.share_with_manager and p_actor=boss)) then raise exception 'FORBIDDEN'; end if;
 return query
 select f.relation,f.relation in('self','manager'),case when f.relation in('self','manager') then f.reviewer_id else null end,f.strengths,f.improve,f.example
 from public.feedback_reviewers f
 where f.request_id=q.id and f.submitted_at is not null
  and (f.relation in('self','manager') or (select count(*) from public.feedback_reviewers g where g.request_id=q.id and g.relation=f.relation and g.submitted_at is not null)>=3)
 order by f.relation,random();
end $$;

-- Mentorías: cualquiera de los dos propone; la otra parte acepta; cualquiera termina.
create function public.mentoring_pair_action(p_org uuid,p_actor uuid,p_action text,p_pair uuid,p_other uuid,p_role text,p_goal text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare p public.mentoring_pairs; id uuid;
begin
 if not codezero_private.active_member(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if p_action='propose' then
  if p_other is null or p_other=p_actor or not codezero_private.active_member(p_org,p_other) or not exists(select 1 from codezero_private.colleagues(p_org,p_actor) c where c.user_id=p_other) then raise exception 'INVALID_PERSON'; end if;
  if p_role not in('mentor','mentee') then raise exception 'INVALID_ROLE'; end if;
  insert into public.mentoring_pairs(organization_id,mentor_id,mentee_id,goal,proposed_by,mentor_accepted_at,mentee_accepted_at)
  values(p_org,case when p_role='mentor' then p_actor else p_other end,case when p_role='mentee' then p_actor else p_other end,p_goal,p_actor,
   case when p_role='mentor' then now() end,case when p_role='mentee' then now() end) returning mentoring_pairs.id into id;
  perform public.notify_in_app(p_other,'mentoring-pair:'||id::text||':proposed','mentoring','Te propusieron una mentoría interna','/teams/'||p_org::text||'/feedback');
  return id;
 end if;
 select * into p from public.mentoring_pairs where mentoring_pairs.id=p_pair and organization_id=p_org for update;
 if p.id is null or p_actor not in(p.mentor_id,p.mentee_id) then raise exception 'FORBIDDEN'; end if;
 if p.ended_at is not null then raise exception 'ENDED'; end if;
 if p_action='accept' then
  update public.mentoring_pairs set mentor_accepted_at=case when p_actor=p.mentor_id then coalesce(mentor_accepted_at,now()) else mentor_accepted_at end,
   mentee_accepted_at=case when p_actor=p.mentee_id then coalesce(mentee_accepted_at,now()) else mentee_accepted_at end where mentoring_pairs.id=p.id;
 elsif p_action='end' then
  update public.mentoring_pairs set ended_at=now(),ended_by=p_actor where mentoring_pairs.id=p.id;
 else raise exception 'INVALID_ACTION'; end if;
 return p.id;
end $$;

revoke all on function codezero_private.active_member(uuid,uuid),codezero_private.colleagues(uuid,uuid),public.my_colleagues(uuid,uuid),public.start_feedback(uuid,uuid,text,text,uuid[],integer),public.submit_feedback(uuid,uuid,uuid,text,text,text,boolean),public.update_feedback_request(uuid,uuid,uuid,boolean,boolean),public.feedback_results(uuid,uuid,uuid),public.mentoring_pair_action(uuid,uuid,text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function codezero_private.active_member(uuid,uuid),codezero_private.colleagues(uuid,uuid),public.my_colleagues(uuid,uuid),public.start_feedback(uuid,uuid,text,text,uuid[],integer),public.submit_feedback(uuid,uuid,uuid,text,text,text,boolean),public.update_feedback_request(uuid,uuid,uuid,boolean,boolean),public.feedback_results(uuid,uuid,uuid),public.mentoring_pair_action(uuid,uuid,text,uuid,uuid,text,text) to service_role;
