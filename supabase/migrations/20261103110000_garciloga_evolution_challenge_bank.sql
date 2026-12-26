-- Garciloga Evolution · Frente 10 · Banco de retos profesionales (internal to an organization).
-- NOT a public job board: every row is scoped to one organization and only its active members see it.
-- A challenge wraps an existing published catalog activity of kind deliverable/project/capstone.
-- Deliverables, human review and canonical evidence keep using the existing pipeline
-- (learning_practice_submissions → review_training_practice* → learning_evidence_history), so
-- SkillProof only receives evidence that a person validated. This migration writes no evidence.
-- Writes happen only through the functions below, called by the server (service_role) with the
-- verified actor; authenticated clients get read access governed by RLS.

create table public.organization_challenges (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 title text not null check(char_length(title) between 3 and 120),
 brief text not null check(char_length(brief) between 10 and 2000),
 requirements text not null default '' check(char_length(requirements)<=2000),
 activity_key text not null references public.learning_activity_catalog(content_key),
 competencies text[] not null check(cardinality(competencies) between 1 and 10),
 max_participants integer not null default 10 check(max_participants between 1 and 200),
 team_mode boolean not null default false,
 status text not null default 'draft' check(status in ('draft','open','closed')),
 due_at timestamptz,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 revision integer not null default 1
);
create index organization_challenges_org_status on public.organization_challenges(organization_id,status);

create table public.organization_challenge_participants (
 challenge_id uuid not null references public.organization_challenges(id) on delete cascade,
 organization_id uuid not null,
 user_id uuid not null,
 team_label text check(team_label is null or char_length(team_label) between 1 and 60),
 status text not null default 'invited' check(status in ('invited','accepted','declined','withdrawn')),
 invited_by uuid not null references auth.users(id),
 invited_at timestamptz not null default now(),
 responded_at timestamptz,
 primary key(challenge_id,user_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);

create table public.organization_challenge_audit (
 id bigint generated always as identity primary key,
 challenge_id uuid not null references public.organization_challenges(id) on delete cascade,
 organization_id uuid not null,
 actor_id uuid not null,
 action text not null check(action in ('create','update','open','close','invite','accept','decline','withdraw')),
 target_id uuid,
 at timestamptz not null default now()
);

alter table public.organization_challenges enable row level security;
alter table public.organization_challenge_participants enable row level security;
alter table public.organization_challenge_audit enable row level security;
revoke all on public.organization_challenges,public.organization_challenge_participants,public.organization_challenge_audit from public,anon,authenticated;
grant select on public.organization_challenges,public.organization_challenge_participants to authenticated;
grant all on public.organization_challenges,public.organization_challenge_participants,public.organization_challenge_audit to service_role;

-- Members see non-draft challenges of their active organization; leaders also see drafts.
create policy challenge_read on public.organization_challenges for select to authenticated using(
 exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
  where m.organization_id=organization_challenges.organization_id and m.user_id=(select auth.uid()) and m.active and o.active
   and (organization_challenges.status<>'draft' or m.role in ('owner','admin','manager','supervisor')))
);
-- Participation rows: the participant, or a viewer the existing access graph allows to see that person.
create policy challenge_participant_read on public.organization_challenge_participants for select to authenticated using(
 user_id=(select auth.uid()) or exists(select 1 from codezero_private.organization_access a
  where a.organization_id=organization_challenge_participants.organization_id and a.target_id=organization_challenge_participants.user_id and a.viewer_id=(select auth.uid()))
);

create function public.challenge_actor_role(p_org uuid,p_actor uuid) returns text language sql stable security invoker set search_path='' as $$
 select m.role from public.organization_memberships m join public.organizations o on o.id=m.organization_id join public.profiles p on p.id=m.user_id
 where m.organization_id=p_org and m.user_id=p_actor and m.active and o.active and p.status='active'
$$;

create function public.save_organization_challenge(p_actor uuid,p_org uuid,p_id uuid,p_expected_revision integer,p_title text,p_brief text,p_requirements text,
 p_activity text,p_competencies text[],p_max integer,p_team_mode boolean,p_due timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r text; a public.learning_activity_catalog; c public.organization_challenges; new_id uuid;
begin
 r:=public.challenge_actor_role(p_org,p_actor);
 if r is null or r not in ('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN';end if;
 select * into a from public.learning_activity_catalog where content_key=p_activity and active;
 if not found or a.kind not in ('deliverable','project','capstone') then raise exception 'INVALID_CHALLENGE_ACTIVITY';end if;
 if not (p_competencies <@ a.competencies) then raise exception 'INVALID_CHALLENGE_COMPETENCIES';end if;
 if p_due is not null and p_due<now() then raise exception 'INVALID_CHALLENGE_DUE';end if;
 if p_id is null then
  insert into public.organization_challenges(organization_id,title,brief,requirements,activity_key,competencies,max_participants,team_mode,due_at,created_by)
  values(p_org,p_title,p_brief,coalesce(p_requirements,''),p_activity,p_competencies,p_max,p_team_mode,p_due,p_actor) returning id into new_id;
  insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(new_id,p_org,p_actor,'create');
  return new_id;
 end if;
 select * into c from public.organization_challenges where id=p_id and organization_id=p_org for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if c.revision<>p_expected_revision then raise exception 'REVISION_CONFLICT';end if;
 if c.status='closed' then raise exception 'CHALLENGE_CLOSED';end if;
 if p_max<(select count(*) from public.organization_challenge_participants where challenge_id=p_id and status in ('invited','accepted')) then raise exception 'CHALLENGE_FULL';end if;
 update public.organization_challenges set title=p_title,brief=p_brief,requirements=coalesce(p_requirements,''),activity_key=p_activity,competencies=p_competencies,
  max_participants=p_max,team_mode=p_team_mode,due_at=p_due,updated_at=now(),revision=revision+1 where id=p_id;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(p_id,p_org,p_actor,'update');
 return p_id;
end $$;

create function public.set_organization_challenge_status(p_actor uuid,p_org uuid,p_id uuid,p_expected_revision integer,p_status text)
returns integer language plpgsql security invoker set search_path='' as $$
declare r text; c public.organization_challenges;
begin
 r:=public.challenge_actor_role(p_org,p_actor);
 if r is null or r not in ('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN';end if;
 select * into c from public.organization_challenges where id=p_id and organization_id=p_org for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if c.revision<>p_expected_revision then raise exception 'REVISION_CONFLICT';end if;
 if not ((c.status='draft' and p_status='open') or (c.status='open' and p_status='closed')) then raise exception 'INVALID_CHALLENGE_TRANSITION';end if;
 update public.organization_challenges set status=p_status,updated_at=now(),revision=revision+1 where id=p_id;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(p_id,p_org,p_actor,case p_status when 'open' then 'open' else 'close' end);
 return c.revision+1;
end $$;

-- Invite active members. Managers/supervisors may invite only people the existing access graph lets them see.
create function public.invite_organization_challenge(p_actor uuid,p_org uuid,p_id uuid,p_users uuid[],p_team_label text)
returns integer language plpgsql security invoker set search_path='' as $$
declare r text; c public.organization_challenges; u uuid; n integer:=0;
begin
 r:=public.challenge_actor_role(p_org,p_actor);
 if r is null or r not in ('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN';end if;
 if cardinality(p_users) not between 1 and 50 then raise exception 'INVALID_CHALLENGE_INVITE';end if;
 select * into c from public.organization_challenges where id=p_id and organization_id=p_org for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if c.status<>'open' then raise exception 'CHALLENGE_NOT_OPEN';end if;
 foreach u in array p_users loop
  if u=p_actor then raise exception 'INVALID_CHALLENGE_INVITE';end if;
  if public.challenge_actor_role(p_org,u) is null then raise exception 'INVALID_CHALLENGE_INVITE';end if;
  if r in ('manager','supervisor') and not exists(select 1 from codezero_private.organization_access a where a.organization_id=p_org and a.viewer_id=p_actor and a.target_id=u)
   then raise exception 'FORBIDDEN';end if;
  insert into public.organization_challenge_participants(challenge_id,organization_id,user_id,team_label,invited_by)
  values(p_id,p_org,u,nullif(p_team_label,''),p_actor) on conflict(challenge_id,user_id) do nothing;
  if found then n:=n+1; insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action,target_id) values(p_id,p_org,p_actor,'invite',u); end if;
 end loop;
 if (select count(*) from public.organization_challenge_participants where challenge_id=p_id and status in ('invited','accepted'))>c.max_participants then raise exception 'CHALLENGE_FULL';end if;
 return n;
end $$;

-- Only the invited person answers for themselves.
create function public.respond_organization_challenge(p_actor uuid,p_org uuid,p_id uuid,p_response text)
returns text language plpgsql security invoker set search_path='' as $$
declare p public.organization_challenge_participants; c public.organization_challenges;
begin
 if public.challenge_actor_role(p_org,p_actor) is null then raise exception 'FORBIDDEN';end if;
 select * into c from public.organization_challenges where id=p_id and organization_id=p_org;
 if not found or c.status<>'open' then raise exception 'CHALLENGE_NOT_OPEN';end if;
 select * into p from public.organization_challenge_participants where challenge_id=p_id and user_id=p_actor for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if not ((p.status='invited' and p_response in ('accepted','declined')) or (p.status='accepted' and p_response='withdrawn')) then raise exception 'INVALID_CHALLENGE_TRANSITION';end if;
 update public.organization_challenge_participants set status=p_response,responded_at=now() where challenge_id=p_id and user_id=p_actor;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(p_id,p_org,p_actor,case p_response when 'accepted' then 'accept' when 'declined' then 'decline' else 'withdraw' end);
 return p_response;
end $$;

revoke all on function public.challenge_actor_role(uuid,uuid),
 public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz),
 public.set_organization_challenge_status(uuid,uuid,uuid,integer,text),
 public.invite_organization_challenge(uuid,uuid,uuid,uuid[],text),
 public.respond_organization_challenge(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.challenge_actor_role(uuid,uuid),
 public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz),
 public.set_organization_challenge_status(uuid,uuid,uuid,integer,text),
 public.invite_organization_challenge(uuid,uuid,uuid,uuid[],text),
 public.respond_organization_challenge(uuid,uuid,uuid,text) to service_role;
