-- PROPOSAL ONLY: foundation 1.0.0 + front 05 schema required. Disposable QA only.
-- Not a production migration. Fronts 01/12 must adopt/version and run DB tests.
begin;
do $$ begin
 if to_regclass('public.talent05_committee') is null then raise exception 'TALENT07_REQUIRES_05'; end if;
 if exists(select 1 from public.talent_offers where status<>'draft') then
  raise exception 'TALENT07_LEGACY_OFFERS_REQUIRE_RECONCILIATION';
 end if;
end $$;

alter table public.talent_offers add column version integer not null default 0,
 add column terms_version integer not null default 0,
 add column review_status text not null default 'draft' check(review_status in ('draft','review','authorized')),
 add column drafted_by uuid references auth.users(id),
 add column authorized_by uuid references auth.users(id);
-- Foundation statuses remain unchanged. Never expose draft/review/authorized conditions to candidates.

create table public.talent07_offer_terms (
 organization_id uuid not null, offer_id uuid not null, version integer not null check(version>0),
 terms jsonb not null, created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 primary key(organization_id,offer_id,version),
 foreign key(organization_id,offer_id) references public.talent_offers(organization_id,id)
);
create table public.talent07_offer_events (
 organization_id uuid not null, offer_id uuid not null, request_id uuid not null,
 actor_id uuid not null references auth.users(id), command jsonb not null, result jsonb not null,
 reason text not null check(length(trim(reason)) between 1 and 4000), created_at timestamptz not null default now(),
 primary key(organization_id,request_id),
 foreign key(organization_id,offer_id) references public.talent_offers(organization_id,id)
);
create table public.talent07_accepted_outbox (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, offer_id uuid not null,
 terms_version integer not null, payload jsonb not null, created_at timestamptz not null default now(),
 unique(organization_id,offer_id),
 foreign key(organization_id,offer_id,terms_version) references public.talent07_offer_terms(organization_id,offer_id,version)
);
-- Hiring Room is the existing shortlist, with explicit access and one room per vacancy.
alter table public.talent_shortlists add column hiring_room boolean not null default false;
create unique index talent07_one_room on public.talent_shortlists(organization_id,vacancy_id) where hiring_room;
create table public.talent07_room_access (
 organization_id uuid not null, shortlist_id uuid not null, user_id uuid not null,
 primary key(organization_id,shortlist_id,user_id),
 foreign key(organization_id,shortlist_id) references public.talent_shortlists(organization_id,id),
 foreign key(organization_id,user_id) references talent_private.member_roles(organization_id,user_id)
);
-- References only: no new evidence repository. A granular grant expires and is bound to
-- the current sharing-consent ledger timestamp. A withdrawal+regrant never resurrects it.
alter table public.talent_shortlist_items add unique(organization_id,shortlist_id,application_id);
create table public.talent07_presentations (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null,
 shortlist_id uuid not null, application_id uuid not null, client_id uuid not null,
 source text not null check(source in ('05','06')), source_id uuid not null,
 consent_recorded_at timestamptz not null, processing_recorded_at timestamptz not null,
 assessments_recorded_at timestamptz not null, expires_at timestamptz not null,
 granted_by uuid not null references auth.users(id), revoked_at timestamptz,
 unique(organization_id,id),
 foreign key(organization_id,client_id) references public.talent_clients(organization_id,id),
 foreign key(organization_id,shortlist_id,application_id)
 references public.talent_shortlist_items(organization_id,shortlist_id,application_id)
);
create table public.talent07_decisions (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null,
 shortlist_id uuid not null, application_id uuid not null, committee_id uuid not null,
 decision text not null check(decision in ('advance','hold','decline')),
 reason text not null check(length(trim(reason)) between 1 and 4000),
 actor_id uuid not null references auth.users(id), created_at timestamptz not null default now(),
 foreign key(organization_id,shortlist_id,application_id) references public.talent_shortlist_items(organization_id,shortlist_id,application_id),
 foreign key(organization_id,committee_id) references public.talent05_committee(organization_id,id)
);

-- No new authenticated table grants. Foundation RLS is retained; new tables are
-- deny-by-default and mutations use service-only INVOKER RPC after fresh actor checks.
do $$ declare t text; begin
 foreach t in array array['offer_terms','offer_events','accepted_outbox','room_access','presentations','decisions'] loop
  execute format('alter table public.%I enable row level security','talent07_'||t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role','talent07_'||t);
  if t in ('room_access','presentations') then
   execute format('grant select,insert,update,delete on public.%I to service_role','talent07_'||t);
  else
   execute format('grant select,insert on public.%I to service_role','talent07_'||t);
  end if;
 end loop;
end $$;

-- Keep ordinary shortlists working; Hiring Room access requires an explicit live grant.
grant select on public.talent07_room_access to authenticated;
-- Only the narrow server adapter reads source rows after room/granular checks.
grant select on public.talent05_revisions,public.talent05_runs,public.talent05_rubrics,public.talent05_committee to service_role;
create policy t07_own_access on public.talent07_room_access for select to authenticated
 using(user_id=(select auth.uid()));
drop policy shortlists_read on public.talent_shortlists;
create policy shortlists_read on public.talent_shortlists for select to authenticated
 using(talent_private.can_view_vacancy(organization_id,vacancy_id) and
  (not hiring_room or exists(select 1 from public.talent07_room_access x where x.organization_id=talent_shortlists.organization_id
   and x.shortlist_id=talent_shortlists.id and x.user_id=(select auth.uid()))));
-- Prevent direct client writes of the new room marker or unaudited human decisions.
revoke insert,update on public.talent_shortlists from authenticated;
grant insert(organization_id,vacancy_id,status,sent_at,created_by),update(status,sent_at) on public.talent_shortlists to authenticated;
revoke update on public.talent_shortlist_items from authenticated;
grant update(position) on public.talent_shortlist_items to authenticated;

create function talent_private.talent07_item_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.talent_shortlists s join public.talent_applications a
  on a.organization_id=s.organization_id and a.vacancy_id=s.vacancy_id
  where s.organization_id=new.organization_id and s.id=new.shortlist_id and a.id=new.application_id)
 then raise exception 'TALENT_FORBIDDEN'; end if;
 return new;
end $$;
revoke all on function talent_private.talent07_item_guard() from public,anon;
grant execute on function talent_private.talent07_item_guard() to authenticated,service_role;
create trigger talent07_item_guard before insert or update on public.talent_shortlist_items
 for each row execute function talent_private.talent07_item_guard();

-- Fail closed on ambiguous foundation ledger timestamps: a random UUID tie-break
-- must not revive sharing after a later withdrawal in the same transaction.
create view public.talent07_consent_state with (security_invoker=true) as
 select cs.* from public.talent_consent_state cs
 where (select count(*) from public.talent_consents ledger
  where ledger.organization_id=cs.organization_id and ledger.candidate_id=cs.candidate_id
   and ledger.purpose=cs.purpose and ledger.recorded_at=cs.recorded_at)=1;
revoke all on public.talent07_consent_state from public,anon,authenticated,service_role;
grant select on public.talent07_consent_state to service_role;

create function talent_private.talent07_actor(p_org uuid,p_actor uuid)
returns text language sql stable security invoker set search_path='' as $$
 select r.role from talent_private.member_roles r
 join public.organization_memberships m on m.organization_id=r.organization_id and m.user_id=r.user_id
 join public.profiles p on p.id=r.user_id
 where r.organization_id=p_org and r.user_id=p_actor and r.active and m.active and p.status='active'
$$;
revoke all on function talent_private.talent07_actor(uuid,uuid) from public,anon,authenticated;
grant execute on function talent_private.talent07_actor(uuid,uuid) to service_role;

create function public.talent07_offer_command(p_org uuid,p_actor uuid,p_command jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 o public.talent_offers; a public.talent_applications; previous public.talent07_offer_events;
 actor_role text; action text:=p_command->>'action'; terms jsonb:=p_command->'terms';
 v_offer_id uuid:=(p_command->>'offerId')::uuid; v_request_id uuid:=(p_command->>'requestId')::uuid;
 expected integer:=(p_command->>'expectedVersion')::integer;
 presented integer:=(p_command->>'termsVersion')::integer;
 why text:=p_command->>'reason'; result jsonb; event_id uuid; ts timestamptz;
begin
 if p_actor is null or why is null or length(trim(why)) not between 1 and 4000 or
  action not in ('revise','review','authorize','publish','accept','decline','withdraw','expire') or
  expected is null or presented is null then raise exception 'TALENT_INVALID_INPUT'; end if;
 if not exists(select 1 from public.profiles where id=p_actor and status='active') then raise exception 'TALENT_FORBIDDEN'; end if;
 if (select count(*) from public.talent_feature_flags where organization_id=p_org and enabled
  and flag in ('talent.core','talent.offers'))<>2 then raise exception 'TALENT_DISABLED'; end if;
 -- Same lock order for every offer of this application: serialize double acceptance.
 select * into a from public.talent_applications where organization_id=p_org
  and id=(p_command->>'applicationId')::uuid for update;
 if not found then raise exception 'TALENT_NOT_FOUND'; end if;
 actor_role:=talent_private.talent07_actor(p_org,p_actor);
 if action in ('accept','decline') then
  if not exists(select 1 from talent_private.candidate_links where organization_id=p_org
   and candidate_id=a.candidate_id and user_id=p_actor) then raise exception 'TALENT_FORBIDDEN'; end if;
 elsif actor_role is null or actor_role not in ('owner','recruiter') then raise exception 'TALENT_FORBIDDEN';
 end if;
 if a.stage in ('withdrawn','rejected') or not exists(select 1 from public.talent07_consent_state
  where organization_id=p_org and candidate_id=a.candidate_id and purpose='processing' and granted)
 then raise exception 'TALENT_FORBIDDEN'; end if;
 -- Fresh authorization precedes replay, so revocation also fences retries.
 select * into previous from public.talent07_offer_events where organization_id=p_org and request_id=v_request_id;
 if found then
  if previous.actor_id<>p_actor or previous.command<>p_command then raise exception 'TALENT_IDEMPOTENCY_CONFLICT'; end if;
  return previous.result;
 end if;
 select * into o from public.talent_offers where organization_id=p_org and id=v_offer_id for update;
 if not found then
  if action<>'revise' or expected<>0 or presented<>0 then raise exception 'TALENT_NOT_FOUND'; end if;
  insert into public.talent_offers(id,organization_id,application_id,salary_cents,drafted_by)
   values(v_offer_id,p_org,a.id,0,p_actor) returning * into o;
 end if;
 if o.application_id<>a.id then raise exception 'TALENT_FORBIDDEN'; end if;
 if o.version<>expected or o.terms_version<>presented then raise exception 'TALENT_VERSION_CONFLICT'; end if;
 if o.status in ('accepted','declined','expired','withdrawn') then raise exception 'TALENT_INVALID_TRANSITION'; end if;
 -- Evaluate time AFTER locks: a waiting acceptance cannot use a stale clock snapshot.
 ts:=clock_timestamp();
 if o.status='sent' and o.expires_at<=ts then
  update public.talent_offers set status='expired',version=version+1 where id=o.id returning * into o;
 elsif action='revise' then
  if o.status<>'draft' then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  if terms is null or jsonb_typeof(terms)<>'object' or
   (terms->>'salary_cents')::numeric<0 or (terms->>'salary_cents')::numeric>9007199254740991 or
   (terms->>'salary_cents')::numeric<>trunc((terms->>'salary_cents')::numeric) or
   coalesce(terms->>'currency','') !~ '^[A-Z]{3}$' or
   coalesce(length(trim(terms->>'legal_version')),0) not between 1 and 120 or
   coalesce(length(terms->>'conditions'),12001)>12000 or
   (terms->>'expires_at')::timestamptz<=ts or terms->>'start_date' is null or terms->>'salary_cents' is null or terms->>'expires_at' is null
  then raise exception 'TALENT_INVALID_INPUT'; end if;
  update public.talent_offers set salary_cents=(terms->>'salary_cents')::bigint,
   currency=terms->>'currency',start_date=(terms->>'start_date')::date,expires_at=(terms->>'expires_at')::timestamptz,
   terms_version=terms_version+1,version=version+1,review_status='draft',authorized_by=null,drafted_by=p_actor
   where id=o.id returning * into o;
  insert into public.talent07_offer_terms values(p_org,o.id,o.terms_version,terms,p_actor,ts);
 elsif action='review' then
  if o.status<>'draft' or o.review_status<>'draft' or o.terms_version=0 then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  update public.talent_offers set review_status='review',version=version+1 where id=o.id returning * into o;
 elsif action='authorize' then
  if actor_role<>'owner' or p_actor=o.drafted_by then raise exception 'TALENT_FORBIDDEN'; end if;
  if o.status<>'draft' or o.review_status<>'review' then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  update public.talent_offers set review_status='authorized',authorized_by=p_actor,version=version+1 where id=o.id returning * into o;
 elsif action='publish' then
  if o.status<>'draft' or o.review_status<>'authorized' or o.expires_at<=ts or a.stage<>'offer' or
   talent_private.talent07_actor(p_org,o.authorized_by) is distinct from 'owner'
   then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  -- Explicit portal publication only. No email, provider or external communication.
  update public.talent_offers set status='sent',version=version+1 where id=o.id returning * into o;
 elsif action in ('accept','decline') then
  if o.status<>'sent' or a.stage<>'offer' or o.expires_at is null then raise exception 'TALENT_INVALID_TRANSITION'; end if;
  if action='accept' and exists(select 1 from public.talent_offers where application_id=a.id and status='accepted')
   then raise exception 'TALENT_IDEMPOTENCY_CONFLICT'; end if;
  update public.talent_offers set status=case when action='accept' then 'accepted' else 'declined' end,
   responded_at=ts,version=version+1 where id=o.id returning * into o;
  if action='accept' then
   event_id:=gen_random_uuid();
   insert into public.talent07_accepted_outbox(id,organization_id,offer_id,terms_version,payload)
   values(event_id,p_org,o.id,o.terms_version,jsonb_build_object('schema','talent.offer.accepted.v1',
    'eventId',event_id,'organizationId',p_org,'applicationId',a.id,'candidateId',a.candidate_id,
    'vacancyId',a.vacancy_id,'offerId',o.id,'termsVersion',o.terms_version,'acceptedAt',ts));
  end if;
 elsif action='withdraw' then
  update public.talent_offers set status='withdrawn',version=version+1 where id=o.id returning * into o;
 else raise exception 'TALENT_INVALID_TRANSITION';
 end if;
 result:=jsonb_build_object('id',o.id,'status',o.status,'version',o.version,'termsVersion',o.terms_version,'reviewStatus',o.review_status);
 insert into public.talent07_offer_events values(p_org,o.id,v_request_id,p_actor,p_command,result,why,ts);
 return result;
end $$;
revoke all on function public.talent07_offer_command(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.talent07_offer_command(uuid,uuid,jsonb) to service_role;

create function public.talent07_room_command(p_org uuid,p_actor uuid,p_input jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 s public.talent_shortlists; a public.talent_applications; role_name text;
 action text:=p_input->>'action'; room_id uuid:=(p_input->>'roomId')::uuid;
 app_id uuid:=(p_input->>'applicationId')::uuid; target uuid:=(p_input->>'userId')::uuid;
 consent_time timestamptz; processing_time timestamptz; assessments_time timestamptz;
 revision_app uuid; result jsonb; v uuid; recipient uuid;
begin
 role_name:=talent_private.talent07_actor(p_org,p_actor);
 if not exists(select 1 from public.profiles where id=p_actor and status='active') then raise exception 'TALENT_FORBIDDEN'; end if;
 if (select count(*) from public.talent_feature_flags where organization_id=p_org and enabled
  and flag in ('talent.core','talent.shortlists','talent.assessments'))<>3 then raise exception 'TALENT_DISABLED'; end if;
 if action='create' then
  if role_name is null or role_name not in ('owner','recruiter') then raise exception 'TALENT_FORBIDDEN'; end if;
  select id into v from public.talent_vacancies where organization_id=p_org and id=(p_input->>'vacancyId')::uuid for update;
  if not found then raise exception 'TALENT_NOT_FOUND'; end if;
  select * into s from public.talent_shortlists where organization_id=p_org and vacancy_id=v and hiring_room;
  if not found then
   insert into public.talent_shortlists(organization_id,vacancy_id,created_by,hiring_room)
    values(p_org,v,p_actor,true) returning * into s;
   insert into public.talent07_room_access values(p_org,s.id,p_actor);
  elsif not exists(select 1 from public.talent07_room_access where organization_id=p_org and shortlist_id=s.id and user_id=p_actor)
   then raise exception 'TALENT_FORBIDDEN'; end if;
  return jsonb_build_object('roomId',s.id);
 end if;
 select * into s from public.talent_shortlists where organization_id=p_org and id=room_id and hiring_room for update;
 if not found then raise exception 'TALENT_NOT_FOUND'; end if;
 if action in ('grant','revoke') then
  select * into a from public.talent_applications where organization_id=p_org and id=app_id;
  if not found or a.vacancy_id<>s.vacancy_id or not exists(select 1 from talent_private.candidate_links
   where organization_id=p_org and candidate_id=a.candidate_id and user_id=p_actor) then raise exception 'TALENT_FORBIDDEN'; end if;
  if action='revoke' then
   update public.talent07_presentations set revoked_at=clock_timestamp() where organization_id=p_org
    and shortlist_id=s.id and application_id=a.id and id=(p_input->>'presentationId')::uuid;
   return jsonb_build_object('revoked',true);
  end if;
  if a.stage in ('withdrawn','rejected') then raise exception 'TALENT_FORBIDDEN'; end if;
  select recorded_at into consent_time from public.talent07_consent_state where organization_id=p_org
   and candidate_id=a.candidate_id and purpose='sharing_with_client' and granted;
  if not found then raise exception 'TALENT_FORBIDDEN'; end if;
  select recorded_at into processing_time from public.talent07_consent_state where organization_id=p_org
   and candidate_id=a.candidate_id and purpose='processing' and granted;
  if not found then raise exception 'TALENT_FORBIDDEN'; end if;
  select recorded_at into assessments_time from public.talent07_consent_state where organization_id=p_org
   and candidate_id=a.candidate_id and purpose='assessments' and granted;
  if not found then raise exception 'TALENT_FORBIDDEN'; end if;
  if p_input->>'source'='05' then
   select r.application_id into revision_app from public.talent05_revisions rev join public.talent05_runs r
    on r.organization_id=rev.organization_id and r.id=rev.run_id where rev.organization_id=p_org
    and rev.id=(p_input->>'sourceId')::uuid and rev.review->>'status'='human_validated';
  elsif p_input->>'source'='06' then
   select application_id into revision_app from public.talent_assessments where organization_id=p_org
    and id=(p_input->>'sourceId')::uuid and competency like 'simulation:%';
  else raise exception 'TALENT_INVALID_INPUT'; end if;
  if revision_app is distinct from a.id or (p_input->>'expiresAt')::timestamptz<=clock_timestamp()
   or p_input->>'expiresAt' is null then raise exception 'TALENT_INVALID_INPUT'; end if;
  select client_id into recipient from public.talent_vacancies where organization_id=p_org and id=s.vacancy_id;
  insert into public.talent07_presentations(organization_id,shortlist_id,application_id,client_id,source,source_id,
   consent_recorded_at,processing_recorded_at,assessments_recorded_at,expires_at,granted_by)
   values(p_org,s.id,a.id,recipient,p_input->>'source',(p_input->>'sourceId')::uuid,
   consent_time,processing_time,assessments_time,(p_input->>'expiresAt')::timestamptz,p_actor) returning id into v;
  return jsonb_build_object('presentationId',v);
 end if;
 if role_name is null or not exists(select 1 from public.talent07_room_access where organization_id=p_org
  and shortlist_id=s.id and user_id=p_actor) then raise exception 'TALENT_FORBIDDEN'; end if;
 if role_name='hiring_manager' and not exists(select 1 from public.talent_vacancy_members where organization_id=p_org
  and vacancy_id=s.vacancy_id and user_id=p_actor) then raise exception 'TALENT_FORBIDDEN'; end if;
 if action='access' then
  if role_name not in ('owner','recruiter') then raise exception 'TALENT_FORBIDDEN'; end if;
  if p_input->>'enabled'='true' then
   if talent_private.talent07_actor(p_org,target) is null then raise exception 'TALENT_FORBIDDEN'; end if;
   insert into public.talent07_room_access values(p_org,s.id,target) on conflict do nothing;
  else delete from public.talent07_room_access where organization_id=p_org and shortlist_id=s.id and user_id=target; end if;
  return jsonb_build_object('updated',true);
 elsif action='finalist' then
  if role_name not in ('owner','recruiter') then raise exception 'TALENT_FORBIDDEN'; end if;
  select * into a from public.talent_applications where organization_id=p_org and id=app_id;
  if not found or a.vacancy_id<>s.vacancy_id or a.stage<>'shortlisted' then raise exception 'TALENT_INVALID_INPUT'; end if;
  insert into public.talent_shortlist_items(organization_id,shortlist_id,application_id,position)
   values(p_org,s.id,a.id,(p_input->>'position')::integer) on conflict(shortlist_id,application_id) do nothing;
  return jsonb_build_object('added',true);
 elsif action='decision' then
  if role_name not in ('owner','recruiter','hiring_manager') then raise exception 'TALENT_FORBIDDEN'; end if;
  select r.application_id into revision_app from public.talent05_committee c
   join public.talent05_revisions rev on rev.organization_id=c.organization_id and rev.id=c.revision_id
   join public.talent05_runs r on r.organization_id=rev.organization_id and r.id=rev.run_id
   where c.organization_id=p_org and c.id=(p_input->>'committeeId')::uuid;
  if revision_app is distinct from app_id then raise exception 'TALENT_FORBIDDEN'; end if;
  insert into public.talent07_decisions(organization_id,shortlist_id,application_id,committee_id,decision,reason,actor_id)
   values(p_org,s.id,app_id,(p_input->>'committeeId')::uuid,p_input->>'decision',p_input->>'reason',p_actor);
  update public.talent_shortlist_items set client_feedback=p_input->>'decision'
   where organization_id=p_org and shortlist_id=s.id and application_id=app_id;
  -- Human log only: no application rejection, scoring or pipeline mutation.
  return jsonb_build_object('recorded',true);
 elsif action<>'read' then raise exception 'TALENT_INVALID_INPUT'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('applicationId',app_read.id,'candidate',c.full_name,
  'presentations',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'source',p.source,'sourceId',p.source_id)), '[]'::jsonb)
   from public.talent07_presentations p where p.organization_id=p_org and p.shortlist_id=s.id and p.application_id=app_read.id
    and p.revoked_at is null and p.expires_at>clock_timestamp()
    and p.client_id=(select client_id from public.talent_vacancies where organization_id=p_org and id=s.vacancy_id)
    and exists(select 1 from public.talent07_consent_state cs where cs.organization_id=p_org and cs.candidate_id=app_read.candidate_id
     and cs.purpose='sharing_with_client' and cs.granted and cs.recorded_at=p.consent_recorded_at)
    and exists(select 1 from public.talent07_consent_state cs where cs.organization_id=p_org and cs.candidate_id=app_read.candidate_id
     and cs.purpose='assessments' and cs.granted and cs.recorded_at=p.assessments_recorded_at)
    and exists(select 1 from public.talent07_consent_state cs where cs.organization_id=p_org and cs.candidate_id=app_read.candidate_id
     and cs.purpose='processing' and cs.granted and cs.recorded_at=p.processing_recorded_at)),
  'feedback',i.client_feedback) order by i.position),'[]'::jsonb) into result
 from public.talent_shortlist_items i join public.talent_applications app_read on app_read.organization_id=i.organization_id and app_read.id=i.application_id
 join public.talent_candidates c on c.organization_id=app_read.organization_id and c.id=app_read.candidate_id
 where i.organization_id=p_org and i.shortlist_id=s.id and app_read.stage not in ('withdrawn','rejected')
  and exists(select 1 from public.talent07_consent_state cs where cs.organization_id=p_org and cs.candidate_id=app_read.candidate_id and cs.purpose='processing' and cs.granted)
  and exists(select 1 from public.talent07_consent_state cs where cs.organization_id=p_org and cs.candidate_id=app_read.candidate_id and cs.purpose='sharing_with_client' and cs.granted);
 return jsonb_build_object('roomId',s.id,'vacancyId',s.vacancy_id,'finalists',result);
end $$;
revoke all on function public.talent07_room_command(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.talent07_room_command(uuid,uuid,jsonb) to service_role;
create function public.talent07_read_offer(p_org uuid,p_actor uuid,p_offer uuid,p_candidate boolean default true)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.talent_offers; a public.talent_applications; r text; t jsonb;
begin
 if not exists(select 1 from public.profiles where id=p_actor and status='active') then raise exception 'TALENT_FORBIDDEN'; end if;
 if (select count(*) from public.talent_feature_flags where organization_id=p_org and enabled
  and flag in ('talent.core','talent.offers'))<>2 then raise exception 'TALENT_DISABLED'; end if;
 select * into o from public.talent_offers where organization_id=p_org and id=p_offer;
 if not found then raise exception 'TALENT_NOT_FOUND'; end if;
 select * into a from public.talent_applications where organization_id=p_org and id=o.application_id;
 if a.stage in ('withdrawn','rejected') or not exists(select 1 from public.talent07_consent_state
  where organization_id=p_org and candidate_id=a.candidate_id and purpose='processing' and granted)
  then raise exception 'TALENT_FORBIDDEN'; end if;
 if p_candidate then
  if o.status='draft' or not exists(select 1 from talent_private.candidate_links where organization_id=p_org
   and candidate_id=a.candidate_id and user_id=p_actor) then raise exception 'TALENT_NOT_FOUND'; end if;
 else
  r:=talent_private.talent07_actor(p_org,p_actor);
  if r is null or (r='hiring_manager' and not exists(select 1 from public.talent_vacancy_members
   where organization_id=p_org and vacancy_id=a.vacancy_id and user_id=p_actor)) then raise exception 'TALENT_FORBIDDEN'; end if;
 end if;
 select terms into t from public.talent07_offer_terms where organization_id=p_org and offer_id=o.id and version=o.terms_version;
 return jsonb_build_object('id',o.id,'applicationId',o.application_id,'status',o.status,'version',o.version,
  'termsVersion',o.terms_version,'reviewStatus',o.review_status,'terms',t,'respondedAt',o.responded_at);
end $$;
revoke all on function public.talent07_read_offer(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.talent07_read_offer(uuid,uuid,uuid,boolean) to service_role;
-- Navigation metadata only, scoped before joining candidate names. No consent rows,
-- source answers, or offer conditions are included in the catalog.
create function public.talent07_catalog(p_org uuid,p_actor uuid,p_candidate boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare role_name text; result jsonb;
begin
 if not exists(select 1 from public.profiles where id=p_actor and status='active') then raise exception 'TALENT_FORBIDDEN'; end if;
 if (select count(*) from public.talent_feature_flags where organization_id=p_org and flag in ('talent.core','talent.shortlists','talent.assessments') and enabled)<>3 then raise exception 'TALENT_DISABLED'; end if;
 role_name:=talent_private.talent07_actor(p_org,p_actor);
 if not p_candidate and role_name is null then raise exception 'TALENT_FORBIDDEN'; end if;
 with allowed_vacancies as (
  select v.id,v.title from public.talent_vacancies v where v.organization_id=p_org and not p_candidate and
   (role_name in ('owner','recruiter') or (role_name='hiring_manager' and exists(select 1 from public.talent_vacancy_members m
    where m.organization_id=p_org and m.vacancy_id=v.id and m.user_id=p_actor)))
 ), allowed_applications as (
  select a.id,a.vacancy_id,c.full_name,a.stage from public.talent_applications a join public.talent_candidates c
   on c.organization_id=a.organization_id and c.id=a.candidate_id
  where a.organization_id=p_org and a.stage not in ('withdrawn','rejected') and
   ((p_candidate and exists(select 1 from talent_private.candidate_links l where l.organization_id=p_org and l.candidate_id=a.candidate_id and l.user_id=p_actor))
    or (not p_candidate and a.vacancy_id in (select id from allowed_vacancies)
     and exists(select 1 from public.talent07_consent_state cs where cs.organization_id=p_org and cs.candidate_id=a.candidate_id and cs.purpose='sharing_with_client' and cs.granted)))
   and exists(select 1 from public.talent07_consent_state cs where cs.organization_id=p_org and cs.candidate_id=a.candidate_id and cs.purpose='processing' and cs.granted)
 ), available_rooms as (
  select s.id,s.vacancy_id,v.title from public.talent_shortlists s join public.talent_vacancies v on v.organization_id=s.organization_id and v.id=s.vacancy_id
  where s.organization_id=p_org and s.hiring_room and
   ((not p_candidate and s.vacancy_id in(select id from allowed_vacancies) and exists(select 1 from public.talent07_room_access x where x.organization_id=p_org and x.shortlist_id=s.id and x.user_id=p_actor))
    or (p_candidate and exists(select 1 from public.talent_shortlist_items i where i.organization_id=p_org and i.shortlist_id=s.id and i.application_id in(select id from allowed_applications))))
 ) select jsonb_build_object(
  'vacancies',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',title)) from allowed_vacancies),'[]'::jsonb),
  'applications',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',full_name||' · '||stage)) from allowed_applications),'[]'::jsonb),
  'rooms',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',title)) from available_rooms),'[]'::jsonb),
  'offers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'label',a.full_name||' · '||o.status)) from public.talent_offers o
   join allowed_applications a on a.id=o.application_id where o.organization_id=p_org and (not p_candidate or o.status<>'draft')
    and exists(select 1 from public.talent_feature_flags where organization_id=p_org and flag='talent.offers' and enabled)),'[]'::jsonb)
 ) into result;
 return result;
end $$;
revoke all on function public.talent07_catalog(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.talent07_catalog(uuid,uuid,boolean) to service_role;
commit;
