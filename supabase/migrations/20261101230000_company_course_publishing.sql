-- Enterprise-authored courses. Isolated from Garciloga's official course catalog.
-- All reads/writes go through authenticated Next.js server routes; mutations are re-authorized in SQL.
create table public.company_authored_courses(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 created_by uuid not null,
 content jsonb not null check(jsonb_typeof(content)='object' and jsonb_typeof(content->'lessons')='array' and octet_length(content::text)<=150000),
 status text not null default 'draft' check(status in('draft','in_review','changes_requested','published')),
 review_note text,
 published_by uuid references public.profiles(id),
 published_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(organization_id,created_by) references public.organization_memberships(organization_id,user_id)
);
create index company_authored_courses_org on public.company_authored_courses(organization_id,status,updated_at desc);
create table public.company_course_assignments(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 course_id uuid not null references public.company_authored_courses(id) on delete cascade,
 user_id uuid not null,
 team_id uuid,
 due_at timestamptz not null,
 assigned_by uuid not null references public.profiles(id),
 revoked_at timestamptz,
 created_at timestamptz not null default now(),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id),
 foreign key(organization_id,team_id) references public.organization_teams(organization_id,id) on delete set null (team_id)
);
create unique index company_course_one_active on public.company_course_assignments(organization_id,user_id,course_id) where revoked_at is null;
create index company_course_assignments_user on public.company_course_assignments(organization_id,user_id) where revoked_at is null;
create table public.company_course_lesson_reads(
 assignment_id uuid not null references public.company_course_assignments(id) on delete cascade,
 lesson_index integer not null check(lesson_index between 0 and 11),
 marked_at timestamptz not null default now(),
 primary key(assignment_id,lesson_index)
);
alter table public.company_authored_courses enable row level security;
alter table public.company_course_assignments enable row level security;
alter table public.company_course_lesson_reads enable row level security;
revoke all on public.company_authored_courses,public.company_course_assignments,public.company_course_lesson_reads from public,anon,authenticated;
grant all on public.company_authored_courses,public.company_course_assignments,public.company_course_lesson_reads to service_role;

-- Server supplies p_actor from an authenticated session. RPCs are callable only by service_role;
-- SQL independently checks membership, role, ownership, review separation, and organization.
create function public.company_course_mutate(
 p_org uuid,p_actor uuid,p_course uuid,p_action text,p_content jsonb,p_note text
) returns uuid language plpgsql security invoker set search_path='' as $$
declare c public.company_authored_courses; v_role text; l jsonb; v_id uuid;
begin
 if not codezero_private.can_manage_training(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 select m.role into v_role from public.organization_memberships m
  where m.organization_id=p_org and m.user_id=p_actor and m.active;
 if p_action='create' then
  if p_course is not null then raise exception 'INVALID_COURSE'; end if;
  if p_content is null then raise exception 'INVALID_CONTENT'; end if;
  insert into public.company_authored_courses(organization_id,created_by,content)
   values(p_org,p_actor,p_content) returning id into v_id;
  insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
   values(p_org,p_actor,'company_course_created',jsonb_build_object('course',v_id));
  return v_id;
 end if;
 select * into c from public.company_authored_courses
  where id=p_course and organization_id=p_org for update;
 if c.id is null then raise exception 'NOT_FOUND'; end if;
 if p_action='save' then
  if c.created_by<>p_actor or c.status not in('draft','changes_requested') then raise exception 'FORBIDDEN'; end if;
  if p_content is null then raise exception 'INVALID_CONTENT'; end if;
  update public.company_authored_courses set content=p_content,status='draft',review_note=null,updated_at=now() where id=c.id;
 elsif p_action='submit' then
  if c.created_by<>p_actor or c.status<>'draft' then raise exception 'INVALID_TRANSITION'; end if;
  if jsonb_array_length(c.content->'lessons')<1 then raise exception 'NO_LESSONS'; end if;
  for l in select value from jsonb_array_elements(c.content->'lessons') loop
   if jsonb_typeof(l)<>'object' or length(trim(coalesce(l->>'title','')))<3
    or length(trim(coalesce(l->>'body','')))<20 or (l->>'minutes') is null
    or coalesce((l->>'minutes')~'^[0-9]{1,3}$',false)=false
    or (l->>'minutes')::integer not between 1 and 240
   then raise exception 'INVALID_CONTENT'; end if;
  end loop;
  update public.company_authored_courses set status='in_review',review_note=null,updated_at=now() where id=c.id;
 elsif p_action in('publish','reject') then
  if v_role not in('owner','admin') or c.created_by=p_actor then raise exception 'FOUR_EYES'; end if;
  if c.status<>'in_review' then raise exception 'INVALID_TRANSITION'; end if;
  if p_action='reject' then
   if length(trim(coalesce(p_note,'')))<20 then raise exception 'NOTE_REQUIRED'; end if;
   update public.company_authored_courses set status='changes_requested',review_note=left(trim(p_note),2000),updated_at=now() where id=c.id;
  else
   update public.company_authored_courses set status='published',published_by=p_actor,published_at=now(),updated_at=now() where id=c.id;
  end if;
 else raise exception 'INVALID_ACTION';
 end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
  values(p_org,p_actor,'company_course_'||p_action,jsonb_build_object('course',c.id));
 return c.id;
end $$;

-- A manager may assign only to active direct/authorized reports; the org/team are rechecked.
create function public.company_course_assign(
 p_org uuid,p_actor uuid,p_course uuid,p_targets uuid[],p_team uuid,p_due date
) returns integer language plpgsql security invoker set search_path='' as $$
declare targets uuid[]; target uuid; n integer:=0; deadline timestamptz;
begin
 if not codezero_private.can_manage_training(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.company_authored_courses where id=p_course and organization_id=p_org and status='published')
  then raise exception 'COURSE_UNAVAILABLE'; end if;
 if p_due is null or p_due<(now() at time zone 'America/Mexico_City')::date
  or p_due>(now() at time zone 'America/Mexico_City')::date+365 then raise exception 'INVALID_DUE'; end if;
 if p_team is not null and not exists(select 1 from public.organization_teams where organization_id=p_org and id=p_team)
  then raise exception 'UNKNOWN_TEAM'; end if;
 select array_agg(distinct x) into targets from (
  select unnest(coalesce(p_targets,'{}'::uuid[])) x
  union select t.user_id from public.organization_team_members t where p_team is not null and t.organization_id=p_org and t.team_id=p_team
 ) people where x<>p_actor;
 if targets is null or cardinality(targets)=0 then raise exception 'NO_TARGETS'; end if;
 if cardinality(targets)>500 then raise exception 'INVALID_TARGETS'; end if;
 foreach target in array targets loop
  if not exists(select 1 from codezero_private.organization_access a
   join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=a.target_id and m.active
   where a.organization_id=p_org and a.viewer_id=p_actor and a.target_id=target and a.can_manage)
   then raise exception 'FORBIDDEN_TARGET'; end if;
 end loop;
 deadline:=(p_due::text||' 23:59:59')::timestamp at time zone 'America/Mexico_City';
 foreach target in array targets loop
  insert into public.company_course_assignments(organization_id,course_id,user_id,team_id,due_at,assigned_by)
   values(p_org,p_course,target,p_team,deadline,p_actor)
   on conflict(organization_id,user_id,course_id) where revoked_at is null
    do update set due_at=least(public.company_course_assignments.due_at,excluded.due_at),
      team_id=coalesce(excluded.team_id,public.company_course_assignments.team_id);
  n:=n+1;
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
  values(p_org,p_actor,'company_course_assigned',jsonb_build_object('course',p_course,'count',n,'team',p_team));
 return n;
end $$;

create function public.company_course_mark(
 p_org uuid,p_actor uuid,p_assignment uuid,p_lesson integer,p_mark boolean
) returns void language plpgsql security invoker set search_path='' as $$
declare a public.company_course_assignments; c public.company_authored_courses;
begin
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
   join public.organizations o on o.id=m.organization_id where m.organization_id=p_org and m.user_id=p_actor
   and m.active and o.active and p.status='active') then raise exception 'FORBIDDEN'; end if;
 select * into a from public.company_course_assignments
  where id=p_assignment and organization_id=p_org and user_id=p_actor and revoked_at is null;
 if a.id is null then raise exception 'FORBIDDEN'; end if;
 select * into c from public.company_authored_courses where id=a.course_id and organization_id=p_org and status='published';
 if c.id is null or p_lesson is null or p_lesson<0 or p_lesson>=jsonb_array_length(c.content->'lessons')
  then raise exception 'INVALID_LESSON'; end if;
 if p_mark then
  insert into public.company_course_lesson_reads(assignment_id,lesson_index) values(p_assignment,p_lesson) on conflict do nothing;
 else
  delete from public.company_course_lesson_reads where assignment_id=p_assignment and lesson_index=p_lesson;
 end if;
end $$;

create function public.company_course_revoke(
 p_org uuid,p_actor uuid,p_assignment uuid
) returns void language plpgsql security invoker set search_path='' as $$
declare a public.company_course_assignments;
begin
 if not codezero_private.can_manage_training(p_org,p_actor) then raise exception 'FORBIDDEN'; end if;
 select * into a from public.company_course_assignments
  where organization_id=p_org and id=p_assignment and revoked_at is null for update;
 if a.id is null then raise exception 'NOT_FOUND'; end if;
 if not exists(select 1 from codezero_private.organization_access v where v.organization_id=p_org
  and v.viewer_id=p_actor and v.target_id=a.user_id and v.can_manage) then raise exception 'FORBIDDEN_TARGET'; end if;
 update public.company_course_assignments set revoked_at=now() where id=a.id;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata)
  values(p_org,p_actor,a.user_id,'company_course_revoked',jsonb_build_object('assignment',a.id));
end $$;

revoke all on function public.company_course_mutate(uuid,uuid,uuid,text,jsonb,text),
 public.company_course_assign(uuid,uuid,uuid,uuid[],uuid,date),
 public.company_course_mark(uuid,uuid,uuid,integer,boolean),
 public.company_course_revoke(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.company_course_mutate(uuid,uuid,uuid,text,jsonb,text),
 public.company_course_assign(uuid,uuid,uuid,uuid[],uuid,date),
 public.company_course_mark(uuid,uuid,uuid,integer,boolean),
 public.company_course_revoke(uuid,uuid,uuid) to service_role;
