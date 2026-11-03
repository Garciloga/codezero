-- Integration proposal for front 01. NOT an auto-applied migration.
-- Requires foundation 1.0.0 + validated Academy/workspace baseline. Disposable QA only.
begin;
create table public.talent_development_bridges (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 placement_id uuid not null,
 user_id uuid not null,
 position_key text not null,
 profile_version integer not null,
 foreign key(position_key,profile_version) references public.learning_job_profiles(position_key,version),
 start_date date not null,
 state text not null default 'invited' check(state in ('invited','active','withdrawn')),
 skills_shared boolean not null default false,
 mobility_shared boolean not null default false,
 accepted_at timestamptz,
 version integer not null default 1 check(version>0),
 unique(organization_id,id), unique(organization_id,placement_id),
 foreign key(organization_id,placement_id) references public.talent_placements(organization_id,id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id)
);
create index talent_development_user_idx on public.talent_development_bridges(user_id,organization_id);
create table public.talent_development_reviews (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, bridge_id uuid not null,
 phase integer not null check(phase in (30,60,90)), retained boolean not null,
 adaptation text not null check(adaptation in ('on_track','needs_support','adapted')),
 source text not null check(source in ('observed','self_reported')),
 summary text not null check(length(summary) between 1 and 1000),
 next_review_on date not null, recorded_at timestamptz not null default clock_timestamp(),
 actor_id uuid not null references public.profiles(id),
 unique(bridge_id,phase,source), foreign key(organization_id,bridge_id) references public.talent_development_bridges(organization_id,id)
);
create table public.talent_development_events (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, bridge_id uuid not null,
 kind text not null check(kind in ('invited','consent','reviewed','position_changed','promoted')),
 position_key text not null, profile_version integer not null, effective_on date not null,
 recorded_at timestamptz not null default clock_timestamp(), actor_id uuid not null references public.profiles(id),
 version integer not null, vacancy_id uuid,
 foreign key(organization_id,vacancy_id) references public.talent_vacancies(organization_id,id),
 policy_version text, skills_shared boolean, mobility_shared boolean, state text,
 unique(bridge_id,version), foreign key(organization_id,bridge_id) references public.talent_development_bridges(organization_id,id)
);

-- Reads use the caller's RLS session. Owners must also own/admin the Academy tenant.
create function talent_private.development_owner(p_org uuid,p_user uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from talent_private.member_roles r join public.organization_memberships m
 on m.organization_id=r.organization_id and m.user_id=r.user_id
 join public.profiles p on p.id=r.user_id
 where r.organization_id=p_org and r.user_id=p_user and r.role='owner' and r.active
 and m.active and m.role in ('owner','admin') and p.status='active')
$$;
create function talent_private.development_member(p_org uuid,p_user uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
 join public.organizations o on o.id=m.organization_id
 where m.organization_id=p_org and m.user_id=p_user and m.active and p.status='active' and o.active)
$$;
revoke all on function talent_private.development_owner(uuid,uuid),talent_private.development_member(uuid,uuid) from public,anon;
grant execute on function talent_private.development_owner(uuid,uuid),talent_private.development_member(uuid,uuid) to authenticated,service_role;

alter table public.talent_development_bridges enable row level security;
alter table public.talent_development_reviews enable row level security;
alter table public.talent_development_events enable row level security;
create policy development_bridge_read on public.talent_development_bridges for select to authenticated
 using(talent_private.development_member(organization_id,(select auth.uid())) and
 (user_id=(select auth.uid()) or talent_private.development_owner(organization_id,(select auth.uid()))));
create policy development_review_read on public.talent_development_reviews for select to authenticated
 using(exists(select 1 from public.talent_development_bridges b where b.organization_id=talent_development_reviews.organization_id and b.id=bridge_id));
create policy development_event_read on public.talent_development_events for select to authenticated
 using(exists(select 1 from public.talent_development_bridges b where b.organization_id=talent_development_events.organization_id and b.id=bridge_id));
revoke all on public.talent_development_bridges,public.talent_development_reviews,public.talent_development_events from public,anon,authenticated;
grant select on public.talent_development_bridges,public.talent_development_reviews,public.talent_development_events to authenticated;
grant all on public.talent_development_bridges,public.talent_development_reviews,public.talent_development_events to service_role;

-- Server-only command; actor always comes from auth.getUser(), never request fields.
-- SQL rechecks active permissions, membership, flags, linkage and version inside one transaction.
create function public.talent_development_command_v1(p_org uuid,p_actor uuid,p_action text,p_id uuid,p_version integer,p_data jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare b public.talent_development_bridges; p public.talent_placements; a public.talent_applications;
 owner_ok boolean; kind text; v_phase integer; who uuid; role_key text; event_date date;
begin
 if not talent_private.development_member(p_org,p_actor) then raise exception 'TALENT_FORBIDDEN'; end if;
 if not exists(select 1 from public.talent_feature_flags where organization_id=p_org and flag='talent.core' and enabled)
 or not exists(select 1 from public.talent_feature_flags where organization_id=p_org and flag='talent.outcomes' and enabled)
 then raise exception 'TALENT_DISABLED'; end if;
 owner_ok:=talent_private.development_owner(p_org,p_actor);
 if p_action='invite' then
  if not owner_ok then raise exception 'TALENT_FORBIDDEN'; end if;
  select * into p from public.talent_placements where organization_id=p_org and id=(p_data->>'placement_id')::uuid and status='active' for share;
  if not found then raise exception 'TALENT_NOT_FOUND'; end if;
  select * into a from public.talent_applications where organization_id=p_org and id=p.application_id and stage='hired';
  if not found or not exists(select 1 from public.talent_offers o where o.organization_id=p_org and o.id=p.offer_id and o.application_id=a.id and o.status='accepted')
  then raise exception 'TALENT_HIRE_REQUIRES_ACCEPTED_OFFER'; end if;
  select user_id into who from talent_private.candidate_links where organization_id=p_org and candidate_id=a.candidate_id;
  if who is null or not talent_private.development_member(p_org,who) then raise exception 'TALENT_FORBIDDEN'; end if;
  role_key:=p_data->>'position_key';
  insert into public.talent_development_bridges(id,organization_id,placement_id,user_id,position_key,profile_version,start_date)
  values(p_id,p_org,p.id,who,role_key,(select max(version) from public.learning_job_profiles where position_key=role_key),p.start_date) returning * into b;
  kind:='invited'; event_date:=b.start_date;
 else
  select * into b from public.talent_development_bridges where organization_id=p_org and id=p_id for update;
  if not found then raise exception 'TALENT_NOT_FOUND'; end if;
  if b.version<>p_version then raise exception 'TALENT_VERSION_CONFLICT'; end if;
  if p_action='consent' then
   if b.user_id<>p_actor then raise exception 'TALENT_FORBIDDEN'; end if;
   if p_data->>'policy_version' is distinct from 'talent-development-v1' then raise exception 'TALENT_INVALID_INPUT'; end if;
   b.state:=case when (p_data->>'enroll')::boolean then 'active' else 'withdrawn' end;
   b.skills_shared:=coalesce((p_data->>'skills_shared')::boolean,false) and b.state='active';
   b.mobility_shared:=coalesce((p_data->>'mobility_shared')::boolean,false) and b.skills_shared;
   if b.state='active' then
    if not exists(select 1 from public.talent_placements where organization_id=p_org and id=b.placement_id and status='active') then raise exception 'TALENT_FORBIDDEN'; end if;
    b.accepted_at:=coalesce(b.accepted_at,clock_timestamp());
    update public.organization_memberships set learning_position_key=b.position_key where organization_id=p_org and user_id=p_actor and active;
   end if;
   kind:='consent';
  else
   if b.state<>'active' or not talent_private.development_member(p_org,b.user_id)
   or not exists(select 1 from public.talent_placements where organization_id=p_org and id=b.placement_id and status='active')
   then raise exception 'TALENT_FORBIDDEN'; end if;
   if p_action='review' then
    if not owner_ok and b.user_id<>p_actor then raise exception 'TALENT_FORBIDDEN'; end if;
    v_phase:=(p_data->>'phase')::integer;
    if v_phase is null or v_phase not in(30,60,90) or current_date < b.start_date+v_phase
    or (v_phase>30 and not exists(select 1 from public.talent_development_reviews where bridge_id=b.id and organization_id=p_org and talent_development_reviews.phase=v_phase-30))
    then raise exception 'TALENT_INVALID_TRANSITION'; end if;
    if (p_data->>'next_review_on')::date is null or (p_data->>'next_review_on')::date<=current_date then raise exception 'TALENT_INVALID_INPUT'; end if;
    insert into public.talent_development_reviews(organization_id,bridge_id,phase,retained,adaptation,source,summary,next_review_on,actor_id)
    values(p_org,b.id,v_phase,(p_data->>'retained')::boolean,p_data->>'adaptation',
    case when owner_ok and b.user_id<>p_actor then 'observed' else 'self_reported' end,
    btrim(p_data->>'summary'),(p_data->>'next_review_on')::date,p_actor);
    -- Foundation remains the canonical observed-retention ledger. Self reports never write it.
    if owner_ok and b.user_id<>p_actor then
     insert into public.talent_outcomes(organization_id,placement_id,checkpoint,retained)
     values(p_org,b.placement_id,'day_'||v_phase,(p_data->>'retained')::boolean)
     on conflict(placement_id,checkpoint) do nothing;
     if exists(select 1 from public.talent_outcomes where organization_id=p_org and placement_id=b.placement_id
      and checkpoint='day_'||v_phase and retained is distinct from (p_data->>'retained')::boolean)
     then raise exception 'TALENT_VERSION_CONFLICT'; end if;
    end if;
    kind:='reviewed';
   elsif p_action in('position_changed','promoted') then
    if not owner_ok or b.user_id=p_actor then raise exception 'TALENT_FORBIDDEN'; end if;
    role_key:=p_data->>'position_key';
    if role_key=b.position_key or b.start_date>current_date then raise exception 'TALENT_INVALID_TRANSITION'; end if;
    if not exists(select 1 from public.learning_job_profiles where position_key=role_key) then raise exception 'TALENT_INVALID_INPUT'; end if;
    if not exists(select 1 from public.talent_vacancies where organization_id=p_org and id=(p_data->>'vacancy_id')::uuid and status='open') then raise exception 'TALENT_NOT_FOUND'; end if;
    b.position_key:=role_key;
    select max(version) into b.profile_version from public.learning_job_profiles where position_key=role_key;
    update public.organization_memberships set learning_position_key=role_key where organization_id=p_org and user_id=b.user_id and active;
    kind:=p_action;
   else raise exception 'TALENT_INVALID_INPUT'; end if;
  end if;
  b.version:=b.version+1;
  update public.talent_development_bridges set position_key=b.position_key,profile_version=b.profile_version,state=b.state,skills_shared=b.skills_shared,
   mobility_shared=b.mobility_shared,accepted_at=b.accepted_at,version=b.version where id=b.id and organization_id=p_org;
 end if;
 insert into public.talent_development_events(organization_id,bridge_id,kind,position_key,profile_version,effective_on,actor_id,version,vacancy_id,policy_version,skills_shared,mobility_shared,state)
 values(p_org,b.id,kind,b.position_key,b.profile_version,coalesce(event_date,current_date),p_actor,b.version,
 case when kind in ('position_changed','promoted') then (p_data->>'vacancy_id')::uuid end,
 case when kind='consent' then 'talent-development-v1' end,b.skills_shared,b.mobility_shared,b.state);
 return b.id;
end $$;
revoke all on function public.talent_development_command_v1(uuid,uuid,text,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.talent_development_command_v1(uuid,uuid,text,uuid,integer,jsonb) to service_role;
commit;
