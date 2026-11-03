-- Executable PROPOSAL for 01/12, not an adopted migration. Disposable QA only.
-- Additive extension over foundation 1.0.0 and the existing CRM. No flags/grants provisioned.
begin;
do $$ begin
  if to_regclass('public.crm_accounts') is null or to_regclass('public.talent_vacancies') is null then
    raise exception 'TALENT_PREFLIGHT'; end if;
  if exists(select 1 from public.talent_vacancies where status <> 'draft') then
    raise exception 'TALENT_PREFLIGHT: reconcile existing non-draft vacancies before adoption'; end if;
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname in ('crm_accounts','crm_contacts','crm_activities') and not c.relrowsecurity)
    then raise exception 'TALENT_PREFLIGHT: CRM RLS required'; end if;
end $$;
create schema talent02_private;
revoke all on schema talent02_private from public,anon;
grant usage on schema talent02_private to authenticated,service_role;
create table talent02_private.crm_scopes (
  organization_id uuid not null references public.organizations(id),
  account_id uuid not null references public.crm_accounts(id),
  approved_by uuid not null references auth.users(id),
  approval_reference text not null check(length(approval_reference) between 5 and 500),
  primary key(organization_id,account_id), unique(account_id)
);
create table talent02_private.account_grants (
  organization_id uuid not null, account_id uuid not null, user_id uuid not null,
  operate boolean not null default false, authorize_publication boolean not null default false,
  active boolean not null default false,
  primary key(organization_id,account_id,user_id),
  foreign key(organization_id,account_id) references talent02_private.crm_scopes,
  foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id)
);
alter table talent02_private.crm_scopes enable row level security;
alter table talent02_private.account_grants enable row level security;
grant all on all tables in schema talent02_private to service_role;
grant select on talent02_private.crm_scopes,talent02_private.account_grants to authenticated;
create policy own_grant on talent02_private.account_grants for select to authenticated
  using(user_id=(select auth.uid()));
create function talent02_private.enabled(p_org uuid) returns boolean language sql stable security invoker set search_path='' as $$
  select talent_private.role_in(p_org) is not null and
    (select count(*)=2 from public.talent_feature_flags where organization_id=p_org and enabled and flag in ('talent.core','talent.pipeline'))
$$;
create function talent02_private.account_access(p_org uuid,p_account uuid,p_write boolean default false)
returns boolean language sql stable security invoker set search_path='' as $$
  select talent02_private.enabled(p_org) and exists(select 1 from talent02_private.account_grants g
    where g.organization_id=p_org and g.account_id=p_account and g.user_id=(select auth.uid()) and g.active
      and (not p_write or (g.operate and talent_private.has_role(p_org,array['owner','recruiter']))))
$$;
create policy scoped_binding on talent02_private.crm_scopes for select to authenticated
  using(talent02_private.account_access(organization_id,account_id));
create index talent02_account_grants_member_idx on talent02_private.account_grants(organization_id,user_id);
-- Server-only provisioning: verified platform staff AND explicit business owner/admin approval.
-- It never inserts or upgrades a shared Talent role. No ordinary business reads use service_role.
create function public.talent02_grant_account_v1(p_staff uuid,p_org uuid,p_account uuid,p_user uuid,
  p_operate boolean,p_publish boolean,p_business_approver uuid,p_reference text) returns void
language plpgsql security invoker set search_path='' as $$
declare target_role text; begin
  if not exists(select 1 from public.profiles where id=p_staff and status='active' and role in ('owner','admin'))
    or not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id and p.status='active'
      where m.organization_id=p_org and m.user_id=p_business_approver and m.active and m.role in ('owner','admin'))
    or length(btrim(coalesce(p_reference,''))) not between 5 and 500 then raise exception 'TALENT_FORBIDDEN'; end if;
  select r.role into target_role from talent_private.member_roles r join public.organization_memberships m
    on m.organization_id=r.organization_id and m.user_id=r.user_id and m.active
    join public.profiles p on p.id=r.user_id and p.status='active'
    where r.organization_id=p_org and r.user_id=p_user and r.active;
  if target_role is null or ((p_operate or p_publish) and target_role not in ('owner','recruiter')) then raise exception 'TALENT_FORBIDDEN'; end if;
  insert into talent02_private.crm_scopes(organization_id,account_id,approved_by,approval_reference)
    values(p_org,p_account,p_business_approver,p_reference)
    on conflict(organization_id,account_id) do update set approved_by=excluded.approved_by,approval_reference=excluded.approval_reference;
  insert into talent02_private.account_grants(organization_id,account_id,user_id,operate,authorize_publication,active)
    values(p_org,p_account,p_user,p_operate,p_publish,true)
    on conflict(organization_id,account_id,user_id) do update set operate=excluded.operate,authorize_publication=excluded.authorize_publication,active=true;
end $$;
revoke all on function public.talent02_grant_account_v1(uuid,uuid,uuid,uuid,boolean,boolean,uuid,text) from public,anon,authenticated;
grant execute on function public.talent02_grant_account_v1(uuid,uuid,uuid,uuid,boolean,boolean,uuid,text) to service_role;

-- Explicit CRM references: contact must be from that account; account has approved tenant scope.
alter table public.crm_contacts add constraint talent02_contact_account_key unique(account_id,id);
alter table public.talent_clients add column crm_account_id uuid, add column crm_contact_id uuid,
  add constraint talent02_client_account_fk foreign key(organization_id,crm_account_id)
    references talent02_private.crm_scopes(organization_id,account_id),
  add constraint talent02_client_contact_fk foreign key(crm_account_id,crm_contact_id)
    references public.crm_contacts(account_id,id),
  add constraint talent02_client_contact_requires_account check(crm_contact_id is null or crm_account_id is not null),
  add constraint talent02_client_account_unique unique(organization_id,crm_account_id);
create index talent02_client_contact_idx on public.talent_clients(crm_account_id,crm_contact_id);
create function talent02_private.client_access(p_org uuid,p_client uuid,p_write boolean default false)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.talent_clients c where c.organization_id=p_org and c.id=p_client
    and (not p_write or c.status='active') and talent02_private.account_access(p_org,c.crm_account_id,p_write))
$$;
create function talent02_private.vacancy_access(p_org uuid,p_vacancy uuid,p_write boolean default false)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.talent_vacancies v where v.organization_id=p_org and v.id=p_vacancy
    and talent02_private.client_access(p_org,v.client_id,p_write))
$$;
-- Restrictive policies compose with foundation permissions; do not grant owner/recruiter new rights.
create policy talent02_client_scope on public.talent_clients as restrictive for all to authenticated
  using(talent02_private.account_access(organization_id,crm_account_id))
  with check(talent02_private.account_access(organization_id,crm_account_id,true));
create policy talent02_vacancy_scope on public.talent_vacancies as restrictive for all to authenticated
  using(talent02_private.client_access(organization_id,client_id))
  with check(talent02_private.client_access(organization_id,client_id,true));
create policy talent02_member_scope on public.talent_vacancy_members as restrictive for all to authenticated
  using(talent02_private.vacancy_access(organization_id,vacancy_id))
  with check(talent02_private.vacancy_access(organization_id,vacancy_id,true));
create policy talent02_application_scope on public.talent_applications as restrictive for all to authenticated
  using(talent_private.is_candidate(organization_id,candidate_id) or talent02_private.vacancy_access(organization_id,vacancy_id))
  with check(talent02_private.vacancy_access(organization_id,vacancy_id,true));
-- Shared identity, explicit per-client permission to use it. Written by approved identity/consent flow.
create table talent02_private.candidate_assignments (
  organization_id uuid not null,client_id uuid not null,candidate_id uuid not null,
  primary key(organization_id,client_id,candidate_id),
  foreign key(organization_id,client_id) references public.talent_clients(organization_id,id),
  foreign key(organization_id,candidate_id) references public.talent_candidates(organization_id,id)
);
alter table talent02_private.candidate_assignments enable row level security;
grant select on talent02_private.candidate_assignments to authenticated;
grant all on talent02_private.candidate_assignments to service_role;
create policy talent02_candidate_assignment_read on talent02_private.candidate_assignments for select to authenticated
  using(talent02_private.client_access(organization_id,client_id));
create policy talent02_candidate_read on public.talent_candidates as restrictive for select to authenticated
  using(talent_private.is_candidate(organization_id,id) or exists(select 1 from talent02_private.candidate_assignments a
    where a.organization_id=talent_candidates.organization_id and a.candidate_id=id));
create policy talent02_candidate_update on public.talent_candidates as restrictive for update to authenticated
  using(talent_private.is_candidate(organization_id,id) or exists(select 1 from talent02_private.candidate_assignments a
    where a.organization_id=talent_candidates.organization_id and a.candidate_id=id))
  with check(talent_private.is_candidate(organization_id,id) or exists(select 1 from talent02_private.candidate_assignments a
    where a.organization_id=talent_candidates.organization_id and a.candidate_id=id));
create policy talent02_consent_scope on public.talent_consents as restrictive for all to authenticated
  using(talent_private.is_candidate(organization_id,candidate_id) or exists(select 1 from talent02_private.candidate_assignments a
    where a.organization_id=talent_consents.organization_id and a.candidate_id=talent_consents.candidate_id))
  with check(talent_private.is_candidate(organization_id,candidate_id) or exists(select 1 from talent02_private.candidate_assignments a
    where a.organization_id=talent_consents.organization_id and a.candidate_id=talent_consents.candidate_id));
create function talent02_private.application_access(p_org uuid,p_application uuid) returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.talent_applications where organization_id=p_org and id=p_application)
$$;
create policy talent02_interview_scope on public.talent_interviews as restrictive for all to authenticated
  using(talent02_private.application_access(organization_id,application_id)) with check(talent02_private.application_access(organization_id,application_id));
create policy talent02_assessment_scope on public.talent_assessments as restrictive for all to authenticated
  using(talent02_private.application_access(organization_id,application_id)) with check(talent02_private.application_access(organization_id,application_id));
create policy talent02_evidence_scope on public.talent_evidence as restrictive for all to authenticated
  using(talent02_private.application_access(organization_id,application_id)) with check(talent02_private.application_access(organization_id,application_id));
create policy talent02_shortlist_scope on public.talent_shortlists as restrictive for all to authenticated
  using(talent02_private.vacancy_access(organization_id,vacancy_id)) with check(talent02_private.vacancy_access(organization_id,vacancy_id,true));
create policy talent02_shortlist_item_scope on public.talent_shortlist_items as restrictive for all to authenticated
  using(talent02_private.application_access(organization_id,application_id)) with check(talent02_private.application_access(organization_id,application_id));
create policy talent02_placement_scope on public.talent_placements as restrictive for select to authenticated
  using(talent02_private.application_access(organization_id,application_id));
create policy talent02_warranty_scope on public.talent_warranties as restrictive for select to authenticated
  using(exists(select 1 from public.talent_placements p where p.organization_id=talent_warranties.organization_id and p.id=placement_id));
create policy talent02_outcome_scope on public.talent_outcomes as restrictive for select to authenticated
  using(exists(select 1 from public.talent_placements p where p.organization_id=talent_outcomes.organization_id and p.id=placement_id));
create policy talent02_billing_scope on public.talent_billing_events as restrictive for select to authenticated
  using(placement_id is null or exists(select 1 from public.talent_placements p where p.organization_id=talent_billing_events.organization_id and p.id=placement_id));

-- Ordinary CRM reads become scoped user-RLS reads. Commercial stage writes stay server-only.
grant select on public.crm_accounts,public.crm_contacts,public.crm_activities to authenticated;
grant update(next_step,next_step_at,updated_at) on public.crm_accounts to authenticated;
grant insert(account_id,actor_id,kind,body) on public.crm_activities to authenticated;
create policy talent02_crm_account_read on public.crm_accounts for select to authenticated using(
  exists(select 1 from talent02_private.crm_scopes s where s.account_id=id and talent02_private.account_access(s.organization_id,id)));
create policy talent02_crm_account_followup on public.crm_accounts for update to authenticated using(
  exists(select 1 from talent02_private.crm_scopes s where s.account_id=id and talent02_private.account_access(s.organization_id,id,true)))
  with check(exists(select 1 from talent02_private.crm_scopes s where s.account_id=id and talent02_private.account_access(s.organization_id,id,true)));
create policy talent02_crm_contacts_read on public.crm_contacts for select to authenticated using(
  exists(select 1 from public.crm_accounts a where a.id=account_id));
create policy talent02_crm_activities_read on public.crm_activities for select to authenticated using(
  exists(select 1 from public.crm_accounts a where a.id=account_id));
create policy talent02_crm_note on public.crm_activities for insert to authenticated with check(
  actor_id=(select auth.uid()) and kind='note' and exists(select 1 from talent02_private.crm_scopes s
    where s.account_id=crm_activities.account_id and talent02_private.account_access(s.organization_id,s.account_id,true)));
create policy talent02_crm_account_boundary on public.crm_accounts as restrictive for all to authenticated
  using(exists(select 1 from talent02_private.crm_scopes s where s.account_id=id and talent02_private.account_access(s.organization_id,id)))
  with check(exists(select 1 from talent02_private.crm_scopes s where s.account_id=id and talent02_private.account_access(s.organization_id,id,true)));
create policy talent02_crm_contact_boundary on public.crm_contacts as restrictive for select to authenticated
  using(exists(select 1 from public.crm_accounts a where a.id=account_id));
create policy talent02_crm_activity_boundary on public.crm_activities as restrictive for all to authenticated
  using(exists(select 1 from public.crm_accounts a where a.id=account_id))
  with check(actor_id=auth.uid() and kind='note' and exists(select 1 from public.crm_accounts a where a.id=account_id));
grant insert(metadata) on public.crm_activities to authenticated;
create unique index talent02_followup_request_idx on public.crm_activities(account_id,actor_id,(metadata->>'talent02_request'))
  where kind='note' and metadata ? 'talent02_request';
create function public.talent02_followup_v1(p_org uuid,p_account uuid,p_request uuid,p_body text,p_next text,p_at timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare result uuid; prior_hash text; h text; begin
  if p_request is null or not talent02_private.account_access(p_org,p_account,true) then raise exception 'TALENT_FORBIDDEN'; end if;
  if length(btrim(coalesce(p_body,''))) not between 1 and 2000 or length(coalesce(p_next,''))>300 then raise exception 'TALENT_INVALID_INPUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_account::text||auth.uid()::text||p_request::text,2));
  h=md5(jsonb_build_array(p_body,p_next,p_at)::text);
  select id,metadata->>'talent02_hash' into result,prior_hash from public.crm_activities
    where account_id=p_account and actor_id=auth.uid() and metadata->>'talent02_request'=p_request::text;
  if found then
    if h<>prior_hash then raise exception 'TALENT_IDEMPOTENCY_CONFLICT'; end if;
    return result;
  end if;
  update public.crm_accounts set next_step=nullif(btrim(p_next),''),next_step_at=p_at,updated_at=now()
    where id=p_account and stage not in ('won','lost');
  if not found then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
    values(p_account,auth.uid(),'note',btrim(p_body),jsonb_build_object('talent02_request',p_request,'talent02_hash',h)) returning id into result;
  return result;
end $$;

create table public.talent02_briefs (
  organization_id uuid not null, vacancy_id uuid not null,
  revision integer not null default 1 check(revision>0),
  spec jsonb not null,
  program_key text,
  responsible_id uuid not null,
  phase text not null default 'draft' check(phase in ('draft','review','authorized','published','closed')),
  reviewed_by uuid references auth.users(id), reviewed_at timestamptz,
  authorized_by uuid references auth.users(id), authorized_at timestamptz,
  authorization_evidence text,
  last_request_id uuid not null, last_request_hash text not null,
  primary key(organization_id,vacancy_id),
  foreign key(organization_id,vacancy_id) references public.talent_vacancies(organization_id,id),
  foreign key(organization_id,responsible_id) references public.organization_memberships(organization_id,user_id)
);
create index talent02_briefs_responsible_idx on public.talent02_briefs(organization_id,responsible_id);
alter table public.talent02_briefs enable row level security;
revoke all on public.talent02_briefs from public,anon,authenticated;
grant select,insert,update on public.talent02_briefs to authenticated;
grant all on public.talent02_briefs to service_role;
create policy talent02_briefs_read on public.talent02_briefs for select to authenticated
  using(talent02_private.vacancy_access(organization_id,vacancy_id));
create policy talent02_briefs_insert on public.talent02_briefs for insert to authenticated
  with check(talent02_private.vacancy_access(organization_id,vacancy_id,true));
create policy talent02_briefs_update on public.talent02_briefs for update to authenticated
  using(talent02_private.vacancy_access(organization_id,vacancy_id,true))
  with check(talent02_private.vacancy_access(organization_id,vacancy_id,true));

-- Narrow authorization-only lookup. Needed to recheck a DIFFERENT approver after revocation;
-- returns a boolean, never business rows. Caller must itself have the account scope.
create function talent02_private.publication_authority(p_org uuid,p_account uuid,p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from talent02_private.account_grants caller
    where caller.organization_id=p_org and caller.account_id=p_account and caller.user_id=auth.uid() and caller.active)
  and exists(select 1 from talent02_private.account_grants g
    join talent_private.member_roles r on r.organization_id=g.organization_id and r.user_id=g.user_id and r.active
    join public.organization_memberships m on m.organization_id=g.organization_id and m.user_id=g.user_id and m.active
    join public.profiles p on p.id=g.user_id and p.status='active'
    where g.organization_id=p_org and g.account_id=p_account and g.user_id=p_actor and g.active
      and g.authorize_publication and r.role in ('owner','recruiter'))
$$;
create function talent02_private.valid_spec(p_spec jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare k text; item jsonb; begin
  if jsonb_typeof(p_spec)<>'object' then return false; end if;
  if (select count(*) from jsonb_object_keys(p_spec))<>4 then return false; end if;
  foreach k in array array['requirements','competencies','responsibilities','observableCriteria'] loop
    if jsonb_typeof(p_spec->k) is distinct from 'array' then return false; end if;
    if jsonb_array_length(p_spec->k) not between 1 and 40 then return false; end if;
    for item in select value from jsonb_array_elements(p_spec->k) loop
      if jsonb_typeof(item)<>'string' or length(btrim(item#>>'{}')) not between 1 and 500 then return false; end if;
    end loop;
    if (select count(distinct btrim(value#>>'{}')) from jsonb_array_elements(p_spec->k)) <> jsonb_array_length(p_spec->k) then return false; end if;
  end loop;
  return true;
end $$;
create function talent02_private.guard_brief() returns trigger language plpgsql security invoker set search_path='' as $$
declare v public.talent_vacancies; account uuid; begin
  select * into v from public.talent_vacancies where organization_id=new.organization_id and id=new.vacancy_id for update;
  if not found then raise exception 'TALENT_NOT_FOUND'; end if;
  select crm_account_id into account from public.talent_clients where organization_id=v.organization_id and id=v.client_id;
  if not talent02_private.account_access(v.organization_id,account,true) then raise exception 'TALENT_FORBIDDEN'; end if;
  if not talent02_private.valid_spec(new.spec) then raise exception 'TALENT_INVALID_INPUT'; end if;
  if (tg_op='INSERT' or new.responsible_id is distinct from old.responsible_id) and not exists(
    select 1 from talent02_private.account_grants where organization_id=new.organization_id and account_id=account
      and user_id=new.responsible_id and active and operate) then
    -- This intentionally restricts assignment to a grant visible to the caller: self-assignment.
    raise exception 'TALENT_FORBIDDEN'; end if;
  if tg_op='INSERT' then
    if new.phase<>'draft' or new.revision<>1 or new.reviewed_by is not null or new.authorized_by is not null
      or new.authorized_at is not null or new.reviewed_at is not null or new.authorization_evidence is not null then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  else
    if (new.organization_id,new.vacancy_id) is distinct from (old.organization_id,old.vacancy_id) then raise exception 'TALENT_IMMUTABLE_OWNERSHIP'; end if;
    if new.revision<>old.revision+1 then raise exception 'TALENT_VERSION_CONFLICT'; end if;
    if old.phase='closed' then raise exception 'TALENT_INVALID_TRANSITION'; end if;
    if new.spec is distinct from old.spec or new.responsible_id<>old.responsible_id or new.program_key is distinct from old.program_key then
      if new.phase<>'draft' or v.status<>'draft' then raise exception 'TALENT_INVALID_TRANSITION'; end if;
      new.reviewed_by=null; new.reviewed_at=null; new.authorized_by=null; new.authorized_at=null; new.authorization_evidence=null;
    elsif new.phase='draft' and old.phase in ('draft','review','authorized','published') then
      new.reviewed_by=null; new.reviewed_at=null; new.authorized_by=null; new.authorized_at=null; new.authorization_evidence=null;
    elsif old.phase='draft' and new.phase='review' then
      new.reviewed_by=null; new.reviewed_at=null; new.authorized_by=null; new.authorized_at=null; new.authorization_evidence=null;
    elsif old.phase='review' and new.phase='review' then
      new.reviewed_by=auth.uid(); new.reviewed_at=now(); new.authorized_by=null; new.authorized_at=null; new.authorization_evidence=null;
    elsif old.phase='review' and new.phase='authorized' then
      if old.reviewed_at is null or not talent02_private.publication_authority(v.organization_id,account,auth.uid())
        or length(btrim(coalesce(new.authorization_evidence,''))) not between 5 and 500 then raise exception 'TALENT_FORBIDDEN'; end if;
      new.reviewed_by=old.reviewed_by; new.reviewed_at=old.reviewed_at;
      new.authorized_by=auth.uid(); new.authorized_at=now();
    elsif old.phase='authorized' and new.phase='published' then
      if not talent02_private.publication_authority(v.organization_id,account,old.authorized_by) then raise exception 'TALENT_FORBIDDEN'; end if;
      new.reviewed_by=old.reviewed_by; new.reviewed_at=old.reviewed_at;
      new.authorized_by=old.authorized_by; new.authorized_at=old.authorized_at; new.authorization_evidence=old.authorization_evidence;
    elsif new.phase='closed' then
      new.reviewed_by=old.reviewed_by; new.reviewed_at=old.reviewed_at;
      new.authorized_by=old.authorized_by; new.authorized_at=old.authorized_at; new.authorization_evidence=old.authorization_evidence;
    else raise exception 'TALENT_INVALID_TRANSITION'; end if;
  end if;
  return new;
end $$;
create trigger talent02_brief_guard before insert or update on public.talent02_briefs for each row execute function talent02_private.guard_brief();

create function talent02_private.guard_vacancy() returns trigger language plpgsql security invoker set search_path='' as $$
declare b public.talent02_briefs; account uuid; begin
  if tg_op='INSERT' then
    if new.status<>'draft' then raise exception 'TALENT_FORBIDDEN'; end if;
  else
    if (new.organization_id,new.client_id,new.created_by) is distinct from (old.organization_id,old.client_id,old.created_by) then raise exception 'TALENT_IMMUTABLE_OWNERSHIP'; end if;
    if old.status='draft' and new.status='draft' and
      (new.title,new.openings,new.salary_min_cents,new.salary_max_cents,new.currency) is distinct from
      (old.title,old.openings,old.salary_min_cents,old.salary_max_cents,old.currency) then
      update public.talent02_briefs set phase='draft',revision=revision+1,last_request_id=gen_random_uuid(),last_request_hash='invalidated'
        where organization_id=new.organization_id and vacancy_id=new.id and phase<>'draft';
    end if;
    -- Published content is immutable. Close first and create a new reviewed vacancy to change it.
    if old.status<>'draft' and (to_jsonb(new)-array['status','version','updated_at']) is distinct from
       (to_jsonb(old)-array['status','version','updated_at']) then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  end if;
  if new.status in ('open','on_hold') then
    select * into b from public.talent02_briefs where organization_id=new.organization_id and vacancy_id=new.id;
    select crm_account_id into account from public.talent_clients where organization_id=new.organization_id and id=new.client_id;
    if b.phase is distinct from 'published' or b.authorized_by is null or b.reviewed_at is null
      or not talent02_private.publication_authority(new.organization_id,account,b.authorized_by) then raise exception 'TALENT_FORBIDDEN'; end if;
    if tg_op='UPDATE' and (new.title,new.openings,new.salary_min_cents,new.salary_max_cents,new.currency) is distinct from
      (old.title,old.openings,old.salary_min_cents,old.salary_max_cents,old.currency) then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  end if;
  if new.status in ('filled','cancelled') then
    if not exists(select 1 from public.talent02_briefs where organization_id=new.organization_id and vacancy_id=new.id and phase='closed') then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  end if;
  return new;
end $$;
create trigger talent02_vacancy_guard before insert or update on public.talent_vacancies for each row execute function talent02_private.guard_vacancy();
-- Keep the base status consistent even for direct sidecar DML, in the same transaction.
create function talent02_private.sync_vacancy_status() returns trigger language plpgsql security invoker set search_path='' as $$
declare target text; begin
  target=case new.phase when 'published' then 'open' when 'closed' then 'cancelled' else 'draft' end;
  update public.talent_vacancies set status=target where organization_id=new.organization_id and id=new.vacancy_id
    and status is distinct from target;
  return null;
end $$;
create trigger talent02_brief_sync after insert or update on public.talent02_briefs for each row execute function talent02_private.sync_vacancy_status();
create function talent02_private.guard_client() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' and old.crm_account_id is not null and
    (new.organization_id,new.crm_account_id,new.crm_contact_id,new.created_by) is distinct from
    (old.organization_id,old.crm_account_id,old.crm_contact_id,old.created_by) then raise exception 'TALENT_IMMUTABLE_OWNERSHIP'; end if;
  if not talent02_private.account_access(new.organization_id,new.crm_account_id,true) then raise exception 'TALENT_FORBIDDEN'; end if;
  return new;
end $$;
create trigger talent02_client_guard before insert or update on public.talent_clients for each row execute function talent02_private.guard_client();
create function talent02_private.guard_application() returns trigger language plpgsql security invoker set search_path='' as $$
declare v public.talent_vacancies; begin
  select * into v from public.talent_vacancies where organization_id=new.organization_id and id=new.vacancy_id for update;
  if not found or v.status<>'open' or not talent02_private.client_access(v.organization_id,v.client_id,true) then raise exception 'TALENT_FORBIDDEN'; end if;
  if not exists(select 1 from talent02_private.candidate_assignments where organization_id=new.organization_id
    and client_id=v.client_id and candidate_id=new.candidate_id) then raise exception 'TALENT_FORBIDDEN'; end if;
  return new;
end $$;
create trigger talent02_application_guard before insert on public.talent_applications for each row execute function talent02_private.guard_application();

create table public.talent02_audit (
  id bigint generated always as identity primary key, organization_id uuid not null, client_id uuid not null,
  entity_id uuid not null, actor_id uuid, entity text not null, action text not null,
  summary jsonb not null, occurred_at timestamptz not null default now(),
  foreign key(organization_id,client_id) references public.talent_clients(organization_id,id)
);
create index talent02_audit_client_idx on public.talent02_audit(organization_id,client_id,id);
alter table public.talent02_audit enable row level security;
revoke all on public.talent02_audit from public,anon,authenticated;
grant select on public.talent02_audit to authenticated;
grant all on public.talent02_audit to service_role;
create policy talent02_audit_read on public.talent02_audit for select to authenticated using(talent02_private.client_access(organization_id,client_id));
create table public.talent02_brief_versions (
  organization_id uuid not null,vacancy_id uuid not null,revision integer not null,definition jsonb not null,
  recorded_at timestamptz not null default now(),primary key(organization_id,vacancy_id,revision),
  foreign key(organization_id,vacancy_id) references public.talent02_briefs(organization_id,vacancy_id)
);
alter table public.talent02_brief_versions enable row level security;
revoke all on public.talent02_brief_versions from public,anon,authenticated;
grant select on public.talent02_brief_versions to authenticated;
grant all on public.talent02_brief_versions to service_role;
create policy talent02_versions_read on public.talent02_brief_versions for select to authenticated
  using(talent02_private.vacancy_access(organization_id,vacancy_id));
-- Trigger-only definer is justified: authenticated may NEVER insert/edit their own audit trail.
create function talent02_private.audit() returns trigger language plpgsql security definer set search_path='' as $$
declare c uuid; e uuid; begin
  if tg_table_name='talent_clients' then c=new.id; e=new.id;
  elsif tg_table_name='talent_vacancies' then c=new.client_id; e=new.id;
  else
    select client_id into c from public.talent_vacancies where organization_id=new.organization_id and id=new.vacancy_id; e=new.vacancy_id;
    insert into public.talent02_brief_versions(organization_id,vacancy_id,revision,definition)
      select new.organization_id,new.vacancy_id,new.revision,jsonb_build_object('brief',to_jsonb(new),'vacancy',to_jsonb(v))
        from public.talent_vacancies v where v.organization_id=new.organization_id and v.id=new.vacancy_id;
  end if;
  insert into public.talent02_audit(organization_id,client_id,entity_id,actor_id,entity,action,summary)
    values(new.organization_id,c,e,auth.uid(),tg_table_name,tg_op,
      jsonb_strip_nulls(jsonb_build_object('phase',to_jsonb(new)->>'phase','status',to_jsonb(new)->>'status',
        'revision',to_jsonb(new)->'revision','version',to_jsonb(new)->'version','content_digest',md5(to_jsonb(new)::text),
        'authorized_by',to_jsonb(new)->'authorized_by','authorized_at',to_jsonb(new)->'authorized_at',
        'authorization_evidence',to_jsonb(new)->'authorization_evidence','reviewed_by',to_jsonb(new)->'reviewed_by',
        'request_id',to_jsonb(new)->'last_request_id')));
  return null;
end $$;
create trigger talent02_client_audit after insert or update on public.talent_clients for each row execute function talent02_private.audit();
create trigger talent02_vacancy_audit after insert or update on public.talent_vacancies for each row execute function talent02_private.audit();
create trigger talent02_brief_audit after insert or update on public.talent02_briefs for each row execute function talent02_private.audit();
create view public.talent02_candidate_scope with(security_invoker=true) as
  select a.organization_id,a.client_id,a.candidate_id,c.full_name from talent02_private.candidate_assignments a
    join public.talent_candidates c on c.organization_id=a.organization_id and c.id=a.candidate_id;
grant select on public.talent02_candidate_scope to authenticated;
create view public.talent02_crm_accounts with(security_invoker=true) as
  select s.organization_id,a.id,a.name,a.stage,a.next_step,a.next_step_at from talent02_private.crm_scopes s
    join public.crm_accounts a on a.id=s.account_id;
create view public.talent02_crm_contacts with(security_invoker=true) as
  select s.organization_id,c.id,c.account_id,c.full_name from talent02_private.crm_scopes s
    join public.crm_contacts c on c.account_id=s.account_id;
grant select on public.talent02_crm_accounts,public.talent02_crm_contacts to authenticated;
create view public.talent02_permissions with(security_invoker=true) as
  select organization_id,account_id,
    (active and operate and talent02_private.enabled(organization_id) and talent_private.has_role(organization_id,array['owner','recruiter'])) as can_operate,
    (active and authorize_publication and talent02_private.enabled(organization_id) and talent_private.has_role(organization_id,array['owner','recruiter'])) as can_authorize
  from talent02_private.account_grants where user_id=auth.uid();
grant select on public.talent02_permissions to authenticated;

create function public.talent02_client_v1(p_org uuid,p_account uuid,p_contact uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare result uuid; account_name text; existing_contact uuid; begin
  if not talent02_private.account_access(p_org,p_account,true) then raise exception 'TALENT_FORBIDDEN'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_org::text||p_account::text,2));
  select id,crm_contact_id into result,existing_contact from public.talent_clients where organization_id=p_org and crm_account_id=p_account;
  if found then
    if existing_contact is distinct from p_contact then raise exception 'TALENT_IDEMPOTENCY_CONFLICT'; end if;
    return result;
  end if;
  select name into account_name from public.crm_accounts where id=p_account;
  if not found then raise exception 'TALENT_NOT_FOUND'; end if;
  insert into public.talent_clients(organization_id,name,created_by,crm_account_id,crm_contact_id)
    values(p_org,account_name,auth.uid(),p_account,p_contact) returning id into result;
  return result;
end $$;
create function public.talent02_vacancy_v1(p_org uuid,p_client uuid,p_id uuid,p_expected integer,p_request uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v public.talent_vacancies; b public.talent02_briefs; result uuid; h text; begin
  if p_expected is null or p_action is null or p_action not in ('create','save','submit','review','authorize','publish','close','revoke')
    or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'TALENT_INVALID_INPUT'; end if;
  if p_request is null or not talent02_private.client_access(p_org,p_client,true) then raise exception 'TALENT_FORBIDDEN'; end if;
  h=md5(jsonb_build_object('action',p_action,'payload',p_payload,'expected',p_expected)::text);
  if p_action='create' then
    -- Client chooses a UUID for this operation; retry finds the same vacancy and checks the hash.
    perform pg_advisory_xact_lock(hashtextextended(p_id::text,2));
  end if;
  select * into v from public.talent_vacancies where organization_id=p_org and client_id=p_client and id=p_id for update;
  if found then
    select * into b from public.talent02_briefs where organization_id=p_org and vacancy_id=p_id for update;
    if b.last_request_id=p_request then
      if b.last_request_hash<>h then raise exception 'TALENT_IDEMPOTENCY_CONFLICT'; end if;
      return jsonb_build_object('id',p_id,'version',v.version,'revision',b.revision,'phase',b.phase,'replay',true);
    end if;
    if p_action='create' then raise exception 'TALENT_IDEMPOTENCY_CONFLICT'; end if;
    if v.version<>p_expected then raise exception 'TALENT_VERSION_CONFLICT'; end if;
  elsif p_action<>'create' then raise exception 'TALENT_NOT_FOUND';
  else
    if p_id is null or p_expected<>0 then raise exception 'TALENT_INVALID_INPUT'; end if;
    insert into public.talent_vacancies(id,organization_id,client_id,title,openings,salary_min_cents,salary_max_cents,currency,created_by)
      values(p_id,p_org,p_client,p_payload->>'title',(p_payload->>'openings')::integer,
       (p_payload->>'salary_min_cents')::bigint,(p_payload->>'salary_max_cents')::bigint,p_payload->>'currency',auth.uid());
    insert into public.talent02_briefs(organization_id,vacancy_id,spec,program_key,responsible_id,last_request_id,last_request_hash)
      values(p_org,p_id,p_payload->'spec',p_payload->>'program_key',auth.uid(),p_request,h);
    return jsonb_build_object('id',p_id,'version',1,'revision',1,'phase','draft','replay',false);
  end if;
  if b.vacancy_id is null then raise exception 'TALENT_PREFLIGHT'; end if;
  if p_action='save' then
    if v.status<>'draft' then raise exception 'TALENT_INVALID_TRANSITION'; end if;
    update public.talent_vacancies set title=p_payload->>'title',openings=(p_payload->>'openings')::integer,
      salary_min_cents=(p_payload->>'salary_min_cents')::bigint,salary_max_cents=(p_payload->>'salary_max_cents')::bigint,
      currency=p_payload->>'currency' where organization_id=p_org and id=p_id;
    update public.talent02_briefs set spec=p_payload->'spec',program_key=p_payload->>'program_key',phase='draft',revision=revision+1,
      last_request_id=p_request,last_request_hash=h where organization_id=p_org and vacancy_id=p_id;
  elsif p_action in ('submit','review','authorize','publish','close','revoke') then
    update public.talent02_briefs set phase=case p_action when 'submit' then 'review' when 'review' then 'review'
      when 'authorize' then 'authorized' when 'publish' then 'published' when 'revoke' then 'draft' else 'closed' end,
      authorization_evidence=case when p_action='authorize' then p_payload->>'evidence' else authorization_evidence end,
      revision=revision+1,last_request_id=p_request,last_request_hash=h where organization_id=p_org and vacancy_id=p_id;
    -- Status-changing transitions were already synchronized by the trigger. Other transitions
    -- still advance the shared vacancy version so concurrent API commands see a CAS conflict.
    update public.talent_vacancies set status=status where organization_id=p_org and id=p_id and version=v.version;
  else raise exception 'TALENT_INVALID_INPUT'; end if;
  select * into v from public.talent_vacancies where organization_id=p_org and id=p_id;
  select * into b from public.talent02_briefs where organization_id=p_org and vacancy_id=p_id;
  return jsonb_build_object('id',p_id,'version',v.version,'revision',b.revision,'phase',b.phase,'replay',false);
end $$;
revoke all on all functions in schema talent02_private from public,anon;
grant execute on all functions in schema talent02_private to authenticated,service_role;
revoke execute on function talent02_private.audit() from authenticated,service_role;
revoke all on function public.talent02_client_v1(uuid,uuid,uuid),public.talent02_vacancy_v1(uuid,uuid,uuid,integer,uuid,text,jsonb) from public,anon;
grant execute on function public.talent02_client_v1(uuid,uuid,uuid),public.talent02_vacancy_v1(uuid,uuid,uuid,integer,uuid,text,jsonb) to authenticated;
revoke all on function public.talent02_followup_v1(uuid,uuid,uuid,text,text,timestamptz) from public,anon;
grant execute on function public.talent02_followup_v1(uuid,uuid,uuid,text,text,timestamptz) to authenticated;
commit;
