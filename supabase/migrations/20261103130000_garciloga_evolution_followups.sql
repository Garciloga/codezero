-- Garciloga Evolution · follow-ups (F1, F6, F9, F10). Writes only through service_role functions with the
-- verified actor; authenticated clients read their own rows under RLS. Nothing is applied to production.

-- F1 · Prisma conversacional: owner-only saved attempts. The server replays commands with the canonical
-- engine before saving; stored results are derived on the server, never accepted from a browser.
create table public.prisma_conversation_attempts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 conversation_id text not null check(conversation_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 conversation_version integer not null check(conversation_version>=1),
 difficulty text not null check(difficulty in ('guided','standard')),
 commands jsonb not null check(jsonb_typeof(commands)='array' and jsonb_array_length(commands)<=40 and pg_column_size(commands)<=96000),
 finished boolean not null default false,
 metrics jsonb not null default '{}' check(jsonb_typeof(metrics)='object'),
 positive integer not null default 0 check(positive>=0), negative integer not null default 0 check(negative>=0),
 revision integer not null default 1,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index prisma_conversation_attempts_owner on public.prisma_conversation_attempts(user_id,conversation_id,updated_at desc);
alter table public.prisma_conversation_attempts enable row level security;
revoke all on public.prisma_conversation_attempts from public,anon,authenticated;
grant select on public.prisma_conversation_attempts to authenticated;
grant all on public.prisma_conversation_attempts to service_role;
-- Private practice: only the person who played it. Leaders and admins never read attempts.
create policy conversation_attempt_owner_read on public.prisma_conversation_attempts for select to authenticated using(user_id=(select auth.uid()));

create function public.save_conversation_attempt(p_actor uuid,p_id uuid,p_expected_revision integer,p_conversation text,p_version integer,p_difficulty text,
 p_commands jsonb,p_finished boolean,p_metrics jsonb,p_positive integer,p_negative integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.prisma_conversation_attempts; new_id uuid;
begin
 if not exists(select 1 from public.profiles where id=p_actor and status='active') then raise exception 'FORBIDDEN';end if;
 if p_id is null then
  if (select count(*) from public.prisma_conversation_attempts where user_id=p_actor)>=100 then raise exception 'TOO_MANY_ATTEMPTS';end if;
  insert into public.prisma_conversation_attempts(user_id,conversation_id,conversation_version,difficulty,commands,finished,metrics,positive,negative)
  values(p_actor,p_conversation,p_version,p_difficulty,p_commands,p_finished,p_metrics,p_positive,p_negative) returning id into new_id;
  return jsonb_build_object('id',new_id,'revision',1);
 end if;
 select * into a from public.prisma_conversation_attempts where id=p_id for update;
 if not found or a.user_id<>p_actor then raise exception 'NOT_FOUND';end if;
 if a.revision<>p_expected_revision then raise exception 'STALE_REVISION';end if;
 if a.finished then raise exception 'ATTEMPT_FINISHED';end if;
 if a.conversation_id<>p_conversation or a.conversation_version<>p_version or a.difficulty<>p_difficulty then raise exception 'INVALID_INPUT';end if;
 -- Append-only: saved decisions can never be rewritten.
 if jsonb_array_length(p_commands)<jsonb_array_length(a.commands) or
    exists(select 1 from generate_series(0,jsonb_array_length(a.commands)-1) i where a.commands->i <> p_commands->i) then raise exception 'HISTORY_REWRITE';end if;
 update public.prisma_conversation_attempts set commands=p_commands,finished=p_finished,metrics=p_metrics,positive=p_positive,negative=p_negative,
  revision=revision+1,updated_at=now() where id=p_id;
 return jsonb_build_object('id',p_id,'revision',a.revision+1);
end $$;
create function public.delete_conversation_attempt(p_actor uuid,p_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 delete from public.prisma_conversation_attempts where id=p_id and user_id=p_actor;
 if not found then raise exception 'NOT_FOUND';end if;
 return true;
end $$;

-- F6 · Mi evolución: opt-in share cards. The snapshot holds server-computed counts only; the name is
-- included only when the holder chooses it. Links expire (1–90 days), are revocable and stored as SHA-256.
create table public.evolution_share_cards (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 token_hash bytea not null unique check(octet_length(token_hash)=32),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and pg_column_size(snapshot)<=4000),
 holder_name text check(holder_name is null or char_length(holder_name) between 1 and 120),
 created_at timestamptz not null default now(), expires_at timestamptz not null, revoked_at timestamptz,
 check(expires_at>created_at and expires_at<=created_at+interval '90 days')
);
alter table public.evolution_share_cards enable row level security;
revoke all on public.evolution_share_cards from public,anon,authenticated;
grant select on public.evolution_share_cards to authenticated;
grant all on public.evolution_share_cards to service_role;
create policy evolution_share_owner_read on public.evolution_share_cards for select to authenticated using(user_id=(select auth.uid()));

create function public.create_evolution_share(p_actor uuid,p_token_hash bytea,p_snapshot jsonb,p_days integer,p_show_name boolean) returns uuid language plpgsql security invoker set search_path='' as $$
declare new_id uuid; nm text;
begin
 select case when p_show_name then nullif(trim(full_name),'') end into nm from public.profiles where id=p_actor and status='active';
 if not found then raise exception 'FORBIDDEN';end if;
 if p_days is null or p_days not between 1 and 90 then raise exception 'INVALID_INPUT';end if;
 if (select count(*) from public.evolution_share_cards where user_id=p_actor and revoked_at is null and expires_at>now())>=5 then raise exception 'TOO_MANY_LINKS';end if;
 insert into public.evolution_share_cards(user_id,token_hash,snapshot,holder_name,expires_at) values(p_actor,p_token_hash,p_snapshot,left(nm,120),now()+make_interval(days=>p_days)) returning id into new_id;
 return new_id;
end $$;
create function public.revoke_evolution_share(p_actor uuid,p_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.evolution_share_cards set revoked_at=coalesce(revoked_at,now()) where id=p_id and user_id=p_actor;
 if not found then raise exception 'NOT_FOUND';end if;
 return true;
end $$;
create function public.verify_evolution_share(p_token_hash bytea) returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce((select jsonb_build_object('state',case when c.revoked_at is not null then 'revoked' when c.expires_at<=now() then 'expired' else 'valid' end,
   'snapshot',case when c.revoked_at is null and c.expires_at>now() then c.snapshot end,'holder',case when c.revoked_at is null and c.expires_at>now() then c.holder_name end,
   'created_at',c.created_at,'expires_at',c.expires_at)
  from public.evolution_share_cards c where c.token_hash=p_token_hash), jsonb_build_object('state','not_found'))
$$;

-- F9 · SkillProof: the holder chooses whether a link shows their name (default: no).
alter table public.skillproof_links add column show_holder boolean not null default false;
drop function public.create_skillproof_link(uuid,uuid,bytea,integer);
create function public.create_skillproof_link(p_actor uuid,p_proof uuid,p_token_hash bytea,p_days integer,p_show_holder boolean) returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.skillproof_proofs; new_id uuid;
begin
 select * into r from public.skillproof_proofs where id=p_proof for update;
 if not found or r.subject_id<>p_actor then raise exception 'NOT_FOUND';end if;
 if r.status<>'approved' or public.skillproof_member_role(r.organization_id,p_actor) is null then raise exception 'INVALID_TRANSITION';end if;
 if p_days is null or p_days not between 1 and 90 then raise exception 'INVALID_INPUT';end if;
 if (select count(*) from public.skillproof_links where proof_id=p_proof and revoked_at is null and expires_at>now())>=5 then raise exception 'TOO_MANY_LINKS';end if;
 insert into public.skillproof_links(proof_id,subject_id,token_hash,expires_at,show_holder) values(p_proof,p_actor,p_token_hash,now()+make_interval(days=>p_days),coalesce(p_show_holder,false)) returning id into new_id;
 insert into public.skillproof_events(proof_id,actor_id,action) values(p_proof,p_actor,'link_create');
 return new_id;
end $$;
create or replace function public.verify_skillproof_link(p_token_hash bytea) returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce((
  select jsonb_build_object(
   'state', case when l.revoked_at is not null or p.status='revoked' then 'revoked' when l.expires_at<=now() then 'expired' when p.status='approved' then 'valid' else 'revoked' end,
   'competency', p.competency, 'approved_at', p.decided_at, 'expires_at', l.expires_at, 'evidence_count', cardinality(p.evidence_ids),
   'organization', o.name, 'holder', case when l.show_holder then m.display_name end)
  from public.skillproof_links l join public.skillproof_proofs p on p.id=l.proof_id
  join public.organizations o on o.id=p.organization_id
  left join public.organization_memberships m on m.organization_id=p.organization_id and m.user_id=p.subject_id
  where l.token_hash=p_token_hash), jsonb_build_object('state','not_found'))
$$;

-- F10 · Banco de retos: recognition from a closed list by an independent leader of an accepted participant.
alter table public.organization_challenge_participants
 add column recognition text check(recognition is null or recognition in ('completed','quality_deliverable','collaboration','initiative')),
 add column recognized_by uuid, add column recognized_at timestamptz;
alter table public.organization_challenge_audit drop constraint organization_challenge_audit_action_check;
alter table public.organization_challenge_audit add constraint organization_challenge_audit_action_check
 check(action in ('create','update','open','close','invite','accept','decline','withdraw','recognize'));
create function public.recognize_organization_challenge(p_actor uuid,p_org uuid,p_id uuid,p_user uuid,p_recognition text) returns text language plpgsql security invoker set search_path='' as $$
declare r text; p public.organization_challenge_participants;
begin
 r:=public.challenge_actor_role(p_org,p_actor);
 if r is null or r not in ('owner','admin','manager','supervisor') or p_actor=p_user then raise exception 'FORBIDDEN';end if;
 if r in ('manager','supervisor') and not exists(select 1 from codezero_private.organization_access a where a.organization_id=p_org and a.viewer_id=p_actor and a.target_id=p_user) then raise exception 'FORBIDDEN';end if;
 if p_recognition is null or p_recognition not in ('completed','quality_deliverable','collaboration','initiative') then raise exception 'INVALID_INPUT';end if;
 select * into p from public.organization_challenge_participants where challenge_id=p_id and organization_id=p_org and user_id=p_user for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if p.status<>'accepted' then raise exception 'INVALID_CHALLENGE_TRANSITION';end if;
 update public.organization_challenge_participants set recognition=p_recognition,recognized_by=p_actor,recognized_at=now() where challenge_id=p_id and user_id=p_user;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action,target_id) values(p_id,p_org,p_actor,'recognize',p_user);
 return p_recognition;
end $$;

revoke all on function public.save_conversation_attempt(uuid,uuid,integer,text,integer,text,jsonb,boolean,jsonb,integer,integer),public.delete_conversation_attempt(uuid,uuid),
 public.create_evolution_share(uuid,bytea,jsonb,integer,boolean),public.revoke_evolution_share(uuid,uuid),public.verify_evolution_share(bytea),
 public.create_skillproof_link(uuid,uuid,bytea,integer,boolean),public.recognize_organization_challenge(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.save_conversation_attempt(uuid,uuid,integer,text,integer,text,jsonb,boolean,jsonb,integer,integer),public.delete_conversation_attempt(uuid,uuid),
 public.create_evolution_share(uuid,bytea,jsonb,integer,boolean),public.revoke_evolution_share(uuid,uuid),public.verify_evolution_share(bytea),
 public.create_skillproof_link(uuid,uuid,bytea,integer,boolean),public.recognize_organization_challenge(uuid,uuid,uuid,uuid,text) to service_role;
