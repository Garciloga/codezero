-- Garciloga Evolution · Frente 9 · SkillProof verificable.
-- Persists the human-review workflow ported from PR #293 (lib/evolution/skillproof/skillproof-review.ts):
-- a proof pins >=2 canonical, person-validated evidence rows (same rule as isValidated: manager/admin
-- review, no critical errors) from >=2 independent cases; an independent leader approves or rejects it,
-- and an approved proof can be revoked. The subject may share it through expiring, revocable links that
-- store only a SHA-256 of the token. A proof is NOT a formal certificate and never changes competency levels.
-- Writes only through these functions (service_role, verified actor). Nothing is applied to production.

create table public.skillproof_proofs (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 subject_id uuid not null,
 competency text not null check(competency ~ '^[a-z_]{1,40}$'),
 evidence_ids uuid[] not null check(cardinality(evidence_ids) between 2 and 50),
 status text not null default 'pending' check(status in ('pending','approved','rejected','revoked')),
 revision integer not null default 1,
 requested_at timestamptz not null default now(),
 decided_at timestamptz, decided_by uuid, decision_reason text check(decision_reason is null or decision_reason ~ '^[a-z0-9_-]{1,40}$'),
 revoked_at timestamptz, revoked_by uuid,
 foreign key(organization_id,subject_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
create unique index skillproof_one_active on public.skillproof_proofs(organization_id,subject_id,competency) where status in ('pending','approved');

create table public.skillproof_events (
 id bigint generated always as identity primary key,
 proof_id uuid not null references public.skillproof_proofs(id) on delete cascade,
 actor_id uuid not null,
 action text not null check(action in ('request','approve','reject','revoke','link_create','link_revoke')),
 from_status text, to_status text, reason text, at timestamptz not null default now()
);

create table public.skillproof_links (
 id uuid primary key default gen_random_uuid(),
 proof_id uuid not null references public.skillproof_proofs(id) on delete cascade,
 subject_id uuid not null,
 token_hash bytea not null unique check(octet_length(token_hash)=32),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 check(expires_at>created_at and expires_at<=created_at+interval '90 days')
);

alter table public.skillproof_proofs enable row level security;
alter table public.skillproof_events enable row level security;
alter table public.skillproof_links enable row level security;
revoke all on public.skillproof_proofs,public.skillproof_events,public.skillproof_links from public,anon,authenticated;
grant select on public.skillproof_proofs,public.skillproof_links to authenticated;
grant all on public.skillproof_proofs,public.skillproof_events,public.skillproof_links to service_role;
-- Proofs: the subject, or a viewer the existing access graph lets see that person. Links: subject only.
create policy skillproof_proof_read on public.skillproof_proofs for select to authenticated using(
 subject_id=(select auth.uid()) or exists(select 1 from codezero_private.organization_access a
  where a.organization_id=skillproof_proofs.organization_id and a.target_id=skillproof_proofs.subject_id and a.viewer_id=(select auth.uid())));
create policy skillproof_link_read on public.skillproof_links for select to authenticated using(subject_id=(select auth.uid()));

create function public.skillproof_member_role(p_org uuid,p_user uuid) returns text language sql stable security invoker set search_path='' as $$
 select m.role from public.organization_memberships m join public.organizations o on o.id=m.organization_id join public.profiles p on p.id=m.user_id
 where m.organization_id=p_org and m.user_id=p_user and m.active and o.active and p.status='active'
$$;
-- Same rule as lib/validated-evidence.ts isValidated, plus an independent reviewer and the competency present.
create function public.skillproof_evidence_ok(p_org uuid,p_subject uuid,p_competency text,p_ids uuid[]) returns boolean language sql stable security invoker set search_path='' as $$
 select cardinality(p_ids)=(select count(distinct x) from unnest(p_ids) x)
  and (select count(*) from public.learning_evidence_history h where h.id=any(p_ids) and h.organization_id=p_org and h.user_id=p_subject
       and h.review_source in ('manager','admin') and cardinality(h.critical_errors)=0 and h.competency_scores ? p_competency
       and h.reviewed_by is not null and h.reviewed_by<>p_subject)=cardinality(p_ids)
  and (select count(distinct h.independent_key) from public.learning_evidence_history h where h.id=any(p_ids))>=2
$$;
create function public.skillproof_may_review(p_org uuid,p_actor uuid,p_subject uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select p_actor<>p_subject and coalesce(public.skillproof_member_role(p_org,p_actor),'') in ('owner','admin','manager','supervisor')
  and (public.skillproof_member_role(p_org,p_actor) in ('owner','admin')
       or exists(select 1 from codezero_private.organization_access a where a.organization_id=p_org and a.viewer_id=p_actor and a.target_id=p_subject))
$$;

create function public.request_skillproof(p_actor uuid,p_org uuid,p_competency text,p_evidence uuid[]) returns uuid language plpgsql security invoker set search_path='' as $$
declare new_id uuid;
begin
 if public.skillproof_member_role(p_org,p_actor) is null then raise exception 'FORBIDDEN';end if;
 if p_evidence is null or cardinality(p_evidence) not between 2 and 50 or not public.skillproof_evidence_ok(p_org,p_actor,p_competency,p_evidence) then raise exception 'INVALID_EVIDENCE';end if;
 begin
  insert into public.skillproof_proofs(organization_id,subject_id,competency,evidence_ids) values(p_org,p_actor,p_competency,(select array_agg(x order by x) from unnest(p_evidence) x)) returning id into new_id;
 exception when unique_violation then raise exception 'PROOF_EXISTS';end;
 insert into public.skillproof_events(proof_id,actor_id,action,to_status) values(new_id,p_actor,'request','pending');
 return new_id;
end $$;

create function public.review_skillproof(p_actor uuid,p_proof uuid,p_expected_revision integer,p_decision text,p_reason text) returns integer language plpgsql security invoker set search_path='' as $$
declare r public.skillproof_proofs; next_status text;
begin
 select * into r from public.skillproof_proofs where id=p_proof for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if not public.skillproof_may_review(r.organization_id,p_actor,r.subject_id) then raise exception 'FORBIDDEN';end if;
 if r.revision<>p_expected_revision then raise exception 'STALE_REVISION';end if;
 if p_reason is null or p_reason !~ '^[a-z0-9_-]{1,40}$' then raise exception 'INVALID_INPUT';end if;
 if r.status='pending' and p_decision in ('approve','reject') then next_status:=case p_decision when 'approve' then 'approved' else 'rejected' end;
 elsif r.status='approved' and p_decision='revoke' then next_status:='revoked';
 else raise exception 'INVALID_TRANSITION';end if;
 if p_decision='approve' then
  -- Re-read pinned evidence; an independent approver cannot have reviewed any of it.
  if not public.skillproof_evidence_ok(r.organization_id,r.subject_id,r.competency,r.evidence_ids) then raise exception 'STALE_EVIDENCE';end if;
  if exists(select 1 from public.learning_evidence_history h where h.id=any(r.evidence_ids) and h.reviewed_by=p_actor) then raise exception 'FORBIDDEN';end if;
 end if;
 if next_status='revoked' then
  update public.skillproof_proofs set status='revoked',revision=revision+1,revoked_at=now(),revoked_by=p_actor where id=p_proof;
  update public.skillproof_links set revoked_at=coalesce(revoked_at,now()) where proof_id=p_proof;
 else
  update public.skillproof_proofs set status=next_status,revision=revision+1,decided_at=now(),decided_by=p_actor,decision_reason=p_reason where id=p_proof;
 end if;
 insert into public.skillproof_events(proof_id,actor_id,action,from_status,to_status,reason) values(p_proof,p_actor,p_decision,r.status,next_status,p_reason);
 return r.revision+1;
end $$;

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

create function public.revoke_skillproof_link(p_actor uuid,p_link uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare l public.skillproof_links;
begin
 select * into l from public.skillproof_links where id=p_link for update;
 if not found or l.subject_id<>p_actor then raise exception 'NOT_FOUND';end if;
 update public.skillproof_links set revoked_at=coalesce(revoked_at,now()) where id=p_link;
 insert into public.skillproof_events(proof_id,actor_id,action) values(l.proof_id,p_actor,'link_revoke');
 return true;
end $$;

-- Public verification by token hash: returns only what the holder chose to share.
create function public.verify_skillproof_link(p_token_hash bytea) returns jsonb language sql stable security invoker set search_path='' as $$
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

revoke all on function public.skillproof_member_role(uuid,uuid),public.skillproof_evidence_ok(uuid,uuid,text,uuid[]),public.skillproof_may_review(uuid,uuid,uuid),
 public.request_skillproof(uuid,uuid,text,uuid[]),public.review_skillproof(uuid,uuid,integer,text,text),
 public.create_skillproof_link(uuid,uuid,bytea,integer),public.revoke_skillproof_link(uuid,uuid),public.verify_skillproof_link(bytea) from public,anon,authenticated;
grant execute on function public.skillproof_member_role(uuid,uuid),public.skillproof_evidence_ok(uuid,uuid,text,uuid[]),public.skillproof_may_review(uuid,uuid,uuid),
 public.request_skillproof(uuid,uuid,text,uuid[]),public.review_skillproof(uuid,uuid,integer,text,text),
 public.create_skillproof_link(uuid,uuid,bytea,integer),public.revoke_skillproof_link(uuid,uuid),public.verify_skillproof_link(bytea) to service_role;
