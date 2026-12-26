drop function if exists public.recognize_organization_challenge(uuid,uuid,uuid,uuid,text);
delete from public.organization_challenge_audit where action='recognize';
alter table public.organization_challenge_audit drop constraint if exists organization_challenge_audit_action_check;
alter table public.organization_challenge_audit add constraint organization_challenge_audit_action_check check(action in ('create','update','open','close','invite','accept','decline','withdraw'));
alter table public.organization_challenge_participants drop column if exists recognition, drop column if exists recognized_by, drop column if exists recognized_at;
drop function if exists public.create_skillproof_link(uuid,uuid,bytea,integer,boolean);
create function public.create_skillproof_link(p_actor uuid,p_proof uuid,p_token_hash bytea,p_days integer) returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.skillproof_proofs; new_id uuid;
begin
 select * into r from public.skillproof_proofs where id=p_proof for update;
 if not found or r.subject_id<>p_actor then raise exception 'NOT_FOUND';end if;
 if r.status<>'approved' or public.skillproof_member_role(r.organization_id,p_actor) is null then raise exception 'INVALID_TRANSITION';end if;
 if p_days is null or p_days not between 1 and 90 then raise exception 'INVALID_INPUT';end if;
 if (select count(*) from public.skillproof_links where proof_id=p_proof and revoked_at is null and expires_at>now())>=5 then raise exception 'TOO_MANY_LINKS';end if;
 insert into public.skillproof_links(proof_id,subject_id,token_hash,expires_at) values(p_proof,p_actor,p_token_hash,now()+make_interval(days=>p_days)) returning id into new_id;
 insert into public.skillproof_events(proof_id,actor_id,action) values(p_proof,p_actor,'link_create');
 return new_id;
end $$;
revoke all on function public.create_skillproof_link(uuid,uuid,bytea,integer) from public,anon,authenticated;
grant execute on function public.create_skillproof_link(uuid,uuid,bytea,integer) to service_role;
create or replace function public.verify_skillproof_link(p_token_hash bytea) returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce((
  select jsonb_build_object(
   'state', case when l.revoked_at is not null or p.status='revoked' then 'revoked' when l.expires_at<=now() then 'expired' when p.status='approved' then 'valid' else 'revoked' end,
   'competency', p.competency, 'approved_at', p.decided_at, 'expires_at', l.expires_at, 'evidence_count', cardinality(p.evidence_ids),
   'organization', o.name, 'holder', m.display_name)
  from public.skillproof_links l join public.skillproof_proofs p on p.id=l.proof_id
  join public.organizations o on o.id=p.organization_id
  left join public.organization_memberships m on m.organization_id=p.organization_id and m.user_id=p.subject_id
  where l.token_hash=p_token_hash), jsonb_build_object('state','not_found'))
$$;
alter table public.skillproof_links drop column if exists show_holder;
drop function if exists public.verify_evolution_share(bytea);
drop function if exists public.revoke_evolution_share(uuid,uuid);
drop function if exists public.create_evolution_share(uuid,bytea,jsonb,integer,boolean);
drop table if exists public.evolution_share_cards;
drop function if exists public.delete_conversation_attempt(uuid,uuid);
drop function if exists public.save_conversation_attempt(uuid,uuid,integer,text,integer,text,jsonb,boolean,jsonb,integer,integer);
drop table if exists public.prisma_conversation_attempts;
