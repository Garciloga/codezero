set local lock_timeout='5s';
-- Candidate only: exercised in disposable PostgreSQL, NOT a production migration.
-- Personal attempts first. Corporate naming/leader permissions need a separate
-- reconciled policy; corporate contexts fail closed in this adapter.
create schema if not exists codezero_private;
create table codezero_private.detroid_attempts (
 id text primary key check(id ~ '^[a-zA-Z0-9_-]{1,100}$'),
 owner_id uuid not null references public.profiles(id),
 scenario_id text not null check(scenario_id ~ '^[a-zA-Z0-9_-]{1,100}$'),
 scenario_version integer not null check(scenario_version > 0),
 company text not null check(char_length(btrim(company)) between 1 and 80 and company !~ '[[:cntrl:]<>]'),
 revision bigint not null default 0 check(revision between 0 and 9007199254740991),
 commands jsonb not null default '[]' check(jsonb_typeof(commands)='array' and jsonb_array_length(commands)<=5000 and octet_length(commands::text)<=1000000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index detroid_attempts_owner on codezero_private.detroid_attempts(owner_id,id);
alter table codezero_private.detroid_attempts enable row level security;
revoke all on codezero_private.detroid_attempts from public,anon,authenticated;
grant usage on schema codezero_private to service_role;
grant select,insert,update on codezero_private.detroid_attempts to service_role;
-- No client policies: writes require engine replay in the trusted application.

create function public.detroid_attempt_store(p_actor uuid,p_action text,p_id text,p_expected bigint default null,p_attempt jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 saved codezero_private.detroid_attempts%rowtype;
 applied boolean := false;
 next_commands jsonb;
begin
 -- Lock the live profile until commit, so deactivation cannot race a write.
 perform 1 from public.profiles where id=p_actor and status='active' for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_id is null or p_id !~ '^[a-zA-Z0-9_-]{1,100}$' then raise exception 'INVALID_ID'; end if;
 if p_action='read' then
  select * into saved from codezero_private.detroid_attempts where id=p_id and owner_id=p_actor;
  if not found then return jsonb_build_object('applied',false,'attempt',null); end if;
 elsif p_action in ('insert','compare_and_swap') then
  if p_attempt is null or jsonb_typeof(p_attempt)<>'object'
   or p_attempt->>'id' is distinct from p_id
   or p_attempt->>'ownerId' is distinct from p_actor::text
   or p_attempt->'organizationId' is distinct from 'null'::jsonb
   or jsonb_typeof(p_attempt->'commands') is distinct from 'array'
   or jsonb_typeof(p_attempt->'company') is distinct from 'string'
   or jsonb_typeof(p_attempt->'revision') is distinct from 'number'
   then raise exception 'INVALID_ATTEMPT'; end if;
  next_commands=p_attempt->'commands';
  if p_action='insert' then
   if p_attempt->>'revision'<>'0' or next_commands<>'[]'::jsonb then raise exception 'INVALID_INITIAL_ATTEMPT'; end if;
   insert into codezero_private.detroid_attempts(id,owner_id,scenario_id,scenario_version,company)
   values(p_id,p_actor,p_attempt->>'scenarioId',(p_attempt->>'scenarioVersion')::integer,p_attempt->>'company')
   on conflict(id) do nothing returning * into saved;
   applied=found;
   if not applied then return jsonb_build_object('applied',false,'attempt',null); end if;
  else
   select * into saved from codezero_private.detroid_attempts where id=p_id and owner_id=p_actor for update;
   if not found or saved.revision is distinct from p_expected then return jsonb_build_object('applied',false,'attempt',null); end if;
   if p_attempt->>'scenarioId' is distinct from saved.scenario_id
    or (p_attempt->>'scenarioVersion')::integer is distinct from saved.scenario_version
    or (p_attempt->>'revision')::bigint is distinct from saved.revision+1 then raise exception 'IMMUTABLE_ATTEMPT'; end if;
   -- Rename or append one command, never erase or rewrite evaluated history.
   if next_commands is distinct from saved.commands then
    if jsonb_array_length(next_commands)<>jsonb_array_length(saved.commands)+1
     or (next_commands-(jsonb_array_length(next_commands)-1)) is distinct from saved.commands
     or p_attempt->>'company' is distinct from saved.company then raise exception 'HISTORY_CONFLICT'; end if;
    if exists(select 1 from jsonb_array_elements(saved.commands) cmd where cmd->>'requestId'=next_commands->-1->>'requestId') then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
   end if;
   update codezero_private.detroid_attempts set company=p_attempt->>'company',commands=next_commands,revision=revision+1,updated_at=now()
   where id=p_id and owner_id=p_actor returning * into saved;
   applied=true;
  end if;
 else raise exception 'INVALID_ACTION';
 end if;
 return jsonb_build_object('applied',applied,'attempt',jsonb_build_object(
  'id',saved.id,'ownerId',saved.owner_id,'organizationId',null,'scenarioId',saved.scenario_id,
  'scenarioVersion',saved.scenario_version,'company',saved.company,'revision',saved.revision,'commands',saved.commands));
end;
$$;
revoke all on function public.detroid_attempt_store(uuid,text,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.detroid_attempt_store(uuid,text,text,bigint,jsonb) to service_role;

-- Candidate for isolated QA only. Not installed remotely or a release migration.
-- Reuses academic submissions, human review and evidence history. Personal only.
insert into public.learning_activity_catalog(content_key,route_key,title,kind,competencies,version,active)
values('detroid-cs-am-renewal-adoption','customer_success','Detroid · propuesta de renovación con evidencia',
 'deliverable',array['diagnosis','planning','communication'],'competency-rubric-v1',true)
on conflict(content_key) do nothing;

create table codezero_private.detroid_academic_submissions (
 submission_id uuid primary key references public.learning_practice_submissions(id),
 attempt_id text not null unique references codezero_private.detroid_attempts(id),
 owner_id uuid not null references public.profiles(id),
 source_revision bigint not null check(source_revision between 0 and 9007199254740991),
 source_commands jsonb not null check(jsonb_typeof(source_commands)='array'),
 scenario_id text not null,scenario_version integer not null,
 activity_key text not null,observation_mapping_version text not null,
 submitted_at timestamptz not null default now()
);
create index detroid_academic_submissions_owner on codezero_private.detroid_academic_submissions(owner_id,submitted_at);
alter table codezero_private.detroid_academic_submissions enable row level security;
revoke all on codezero_private.detroid_academic_submissions from public,anon,authenticated;
grant select,insert on codezero_private.detroid_academic_submissions to service_role;

create function public.submit_detroid_case_evidence(p_actor uuid,p_attempt text,p_expected bigint,p_request uuid,p_draft text,p_assistance text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 source codezero_private.detroid_attempts%rowtype;
 link codezero_private.detroid_academic_submissions%rowtype;
 submission public.learning_practice_submissions%rowtype;
 activity public.learning_activity_catalog%rowtype;
begin
 perform 1 from public.profiles where id=p_actor and status='active' for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if p_request is null or p_draft is null or char_length(btrim(p_draft)) not between 120 and 24000
  or p_assistance is null or p_assistance not in ('guided','independent') then raise exception 'INVALID_EVIDENCE_SUBMISSION';end if;
 select * into source from codezero_private.detroid_attempts where id=p_attempt and owner_id=p_actor for update;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 -- Lock ordering matches submit_training_practice (request advisory lock, then
 -- submission). The attempt row serializes distinct requests for the same case.
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into link from codezero_private.detroid_academic_submissions where submission_id=p_request;
 if found then
  select * into submission from public.learning_practice_submissions where id=p_request;
  if link.owner_id is distinct from p_actor or link.attempt_id is distinct from p_attempt
   or link.source_revision is distinct from p_expected or submission.draft is distinct from p_draft
   or submission.assistance is distinct from p_assistance then raise exception 'REQUEST_CONFLICT';end if;
 else
  if source.revision is distinct from p_expected then raise exception 'REVISION_CONFLICT';end if;
  if exists(select 1 from codezero_private.detroid_academic_submissions where attempt_id=p_attempt) then raise exception 'DETROID_ALREADY_SUBMITTED';end if;
  if exists(select 1 from public.learning_practice_submissions where id=p_request) then raise exception 'REQUEST_CONFLICT';end if;
  if source.scenario_id<>'account-in-risk' or source.scenario_version<>1 then raise exception 'DETROID_ACTIVITY_UNAVAILABLE';end if;
  -- The trusted service replays the whole graph before calling. The database
  -- also requires the persisted terminal transition; it never accepts a client
  -- "finished" flag, computed metric, grade or replacement command history.
  if jsonb_array_length(source.commands)=0 or source.commands->-1->>'node' is distinct from 'review'
   or coalesce(source.commands->-1->>'choice','') not in ('recover','maintain') then raise exception 'ATTEMPT_NOT_FINISHED';end if;
  select * into activity from public.learning_activity_catalog where content_key='detroid-cs-am-renewal-adoption' for share;
  if not found or not activity.active or activity.kind<>'deliverable' or activity.version<>'competency-rubric-v1'
   or activity.competencies is distinct from array['diagnosis','planning','communication']::text[] then raise exception 'DETROID_ACTIVITY_UNAVAILABLE';end if;
  perform public.submit_training_practice(p_actor,activity.id,p_request,null,p_draft,
   '{"diagnosis":0,"planning":0,"communication":0}'::jsonb,p_assistance,'[]'::jsonb,'[]'::jsonb,null);
  insert into codezero_private.detroid_academic_submissions(submission_id,attempt_id,owner_id,source_revision,source_commands,scenario_id,scenario_version,activity_key,observation_mapping_version)
  values(p_request,p_attempt,p_actor,source.revision,source.commands,source.scenario_id,source.scenario_version,activity.content_key,'detroid-cs-am-observations-v1') returning * into link;
 end if;
 return jsonb_build_object('submissionId',link.submission_id,'attemptId',link.attempt_id,'sourceRevision',link.source_revision,
  'submittedAt',link.submitted_at,'reviewState',case when exists(select 1 from public.learning_evidence_history where submission_id=link.submission_id and review_source in ('manager','admin')) then 'reviewed' else 'pending_human_review' end,'activityKey',link.activity_key);
end;
$$;
revoke all on function public.submit_detroid_case_evidence(uuid,text,bigint,uuid,text,text) from public,anon,authenticated;
grant execute on function public.submit_detroid_case_evidence(uuid,text,bigint,uuid,text,text) to service_role;

-- Readback under current profile/ownership. No draft, command or reviewer PII.
create function public.read_detroid_case_evidence(p_actor uuid,p_attempt text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare link codezero_private.detroid_academic_submissions%rowtype;
begin
 perform 1 from public.profiles where id=p_actor and status='active' for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 perform 1 from codezero_private.detroid_attempts where id=p_attempt and owner_id=p_actor for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into link from codezero_private.detroid_academic_submissions where attempt_id=p_attempt and owner_id=p_actor;
 if not found then return null;end if;
 return jsonb_build_object('submissionId',link.submission_id,'attemptId',link.attempt_id,'sourceRevision',link.source_revision,
  'submittedAt',link.submitted_at,'reviewState',case when exists(select 1 from public.learning_evidence_history where submission_id=link.submission_id and review_source in ('manager','admin')) then 'reviewed' else 'pending_human_review' end,'activityKey',link.activity_key);
end;
$$;
revoke all on function public.read_detroid_case_evidence(uuid,text) from public,anon,authenticated;
grant execute on function public.read_detroid_case_evidence(uuid,text) to service_role;

