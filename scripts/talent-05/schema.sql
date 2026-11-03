-- Front 05 additive contract proposal. Apply ONLY to disposable QA after front 01.
-- Kept outside front 01-owned migrations until its schema review.
begin;
do $$ begin
  if to_regclass('public.talent_applications') is null then raise exception 'TALENT_PREFLIGHT'; end if;
end $$;

create table public.talent05_rubrics (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  program text not null check(program in ('customer_success','onboarding','account_manager','customer_support','tech_support_l3','key_account_manager','product_specialist','project_manager','manager_team_lead')),
  version text not null check(length(version) between 1 and 100),
  definition jsonb not null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique(organization_id,id), unique(organization_id,program,version),
  check(definition->>'program'=program and definition->>'version'=version),
  check(octet_length(definition::text)<=524288),
  check(definition ?& array['program','version','criteria','sourceDigest']),
  check(jsonb_typeof(definition->'program')='string' and jsonb_typeof(definition->'version')='string'),
  check(definition->>'sourceDigest' ~ '^[a-f0-9]{64}$'),
  check(jsonb_typeof(definition->'criteria')='array' and jsonb_array_length(definition->'criteria') between 1 and 100)
);
create table public.talent05_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  application_id uuid not null,
  rubric_id uuid not null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique(organization_id,id), unique(organization_id,id,application_id),
  foreign key(organization_id,application_id) references public.talent_applications(organization_id,id),
  foreign key(organization_id,rubric_id) references public.talent05_rubrics(organization_id,id)
);
create index talent05_runs_application on public.talent05_runs(organization_id,application_id);
create table public.talent05_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  application_id uuid not null,
  name text not null check(length(name) between 1 and 160 and name !~ '[\\/\r\n]'),
  mime text not null check(mime in ('application/pdf','text/plain','image/png','image/jpeg')),
  content_base64 text not null check(length(content_base64) between 1 and 6990508),
  byte_size integer not null check(byte_size between 1 and 5242880),
  sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
  client_shareable boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique(organization_id,id),
  foreign key(organization_id,application_id) references public.talent_applications(organization_id,id),
  check(octet_length(decode(content_base64,'base64'))=byte_size),
  check(encode(sha256(decode(content_base64,'base64')),'hex')=sha256),
  check(case mime
    when 'application/pdf' then substring(decode(content_base64,'base64') from 1 for 5)=decode('255044462d','hex')
    when 'image/png' then substring(decode(content_base64,'base64') from 1 for 8)=decode('89504e470d0a1a0a','hex')
    when 'image/jpeg' then substring(decode(content_base64,'base64') from 1 for 3)=decode('ffd8ff','hex')
    when 'text/plain' then octet_length(convert_from(decode(content_base64,'base64'),'UTF8'))=byte_size
    else false end)
);
create index talent05_documents_application on public.talent05_documents(organization_id,application_id);
create table public.talent05_revisions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  run_id uuid not null,
  version integer not null check(version>0),
  review jsonb not null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique(organization_id,id), unique(organization_id,run_id,version),
  foreign key(organization_id,run_id) references public.talent05_runs(organization_id,id),
  check(review->>'status' in ('preliminary','human_validated')),
  check(octet_length(review::text)<=524288),
  check(jsonb_typeof(review->'observations')='array'),
  check(length(review->>'recommendation')<=4000)
);
create table public.talent05_committee (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  revision_id uuid not null,
  recommendation text not null check(recommendation in ('advance','hold','request_evidence','decline')),
  rationale text not null check(length(trim(rationale)) between 1 and 4000),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique(organization_id,id),
  foreign key(organization_id,revision_id) references public.talent05_revisions(organization_id,id)
);
create index talent05_committee_revision on public.talent05_committee(organization_id,revision_id);
create table public.talent05_exports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  revision_id uuid not null,
  client_id uuid not null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique(organization_id,id),
  foreign key(organization_id,revision_id) references public.talent05_revisions(organization_id,id),
  foreign key(organization_id,client_id) references public.talent_clients(organization_id,id)
);
create index talent05_exports_revision on public.talent05_exports(organization_id,revision_id);

create function talent_private.talent05_can_assess(p_org uuid,p_application uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.talent_applications a where a.organization_id=p_org and a.id=p_application
   and talent_private.can_view_vacancy(a.organization_id,a.vacancy_id))
$$;
create function talent_private.talent05_can_run(p_org uuid,p_run uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.talent05_runs r where r.organization_id=p_org and r.id=p_run
   and talent_private.talent05_can_assess(r.organization_id,r.application_id))
$$;
create function talent_private.talent05_can_revision(p_org uuid,p_revision uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.talent05_revisions r where r.organization_id=p_org and r.id=p_revision
   and talent_private.talent05_can_run(r.organization_id,r.run_id))
$$;

-- Validate even when a caller bypasses the UI. Unique revision numbering also fences races.
create function talent_private.talent05_guard_revision()
returns trigger language plpgsql security invoker set search_path='' as $$
declare d jsonb; c jsonb; o jsonb; doc text; app uuid; previous integer; seen text[]:='{}';
begin
 select b.definition,r.application_id into d,app from public.talent05_runs r
 join public.talent05_rubrics b on b.organization_id=r.organization_id and b.id=r.rubric_id
 where r.organization_id=new.organization_id and r.id=new.run_id;
 if d is null then raise exception 'TALENT_FORBIDDEN'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.organization_id::text||new.run_id::text,0));
 select coalesce(max(version),0) into previous from public.talent05_revisions
 where organization_id=new.organization_id and run_id=new.run_id;
 if new.version<>previous+1 then raise exception 'TALENT_VERSION_CONFLICT'; end if;
 if new.review->>'status' is null or new.review->>'status' not in ('preliminary','human_validated')
   or jsonb_typeof(new.review->'observations') is distinct from 'array'
   or jsonb_typeof(new.review->'recommendation') is distinct from 'string' then
   raise exception 'TALENT_INVALID_INPUT';
 end if;
 for o in select value from jsonb_array_elements(new.review->'observations') loop
   select value into c from jsonb_array_elements(d->'criteria') where value->>'id'=o->>'criterionId';
   if c is null or (o->>'criterionId')=any(seen)
     or jsonb_typeof(o->'response') is distinct from 'string'
     or jsonb_typeof(o->'notes') is distinct from 'string'
     or jsonb_typeof(o->'justification') is distinct from 'string'
     or length(o->>'response')>12000 or length(o->>'notes')>12000 or length(o->>'justification')>12000
     or jsonb_typeof(o->'evidenceIds') is distinct from 'array'
     or jsonb_array_length(o->'evidenceIds')>20
     or not (o ? 'score') then raise exception 'TALENT_INVALID_INPUT'; end if;
   seen:=array_append(seen,o->>'criterionId');
   if o ? 'answerIndex' and o->'answerIndex'<>'null'::jsonb then
     if jsonb_typeof(o->'answerIndex')<>'number'
       or (o->>'answerIndex')::numeric<>floor((o->>'answerIndex')::numeric)
       or (o->>'answerIndex')::numeric<0
       or jsonb_typeof(c->'knowledgeCheck'->'options') is distinct from 'array'
       or (o->>'answerIndex')::numeric>=jsonb_array_length(c->'knowledgeCheck'->'options')
       then raise exception 'TALENT_INVALID_INPUT'; end if;
   end if;
   if o->'score'<>'null'::jsonb then
     if jsonb_typeof(o->'score')<>'number' or (o->>'score')::numeric not in (1,2,3,4)
       or length(trim(o->>'justification'))=0
       or (length(trim(o->>'response'))=0 and jsonb_array_length(o->'evidenceIds')=0)
       then raise exception 'TALENT_INVALID_INPUT'; end if;
   end if;
   if new.review->>'status'='human_validated' and length(trim(o->>'justification'))=0 then
     raise exception 'TALENT_INVALID_INPUT'; end if;
   for doc in select jsonb_array_elements_text(o->'evidenceIds') loop
     if not exists(select 1 from public.talent05_documents e where e.organization_id=new.organization_id
       and e.id=doc::uuid and e.application_id=app) then raise exception 'TALENT_INVALID_INPUT'; end if;
   end loop;
 end loop;
 if new.review->>'status'='human_validated' and
   (cardinality(seen)<>jsonb_array_length(d->'criteria') or length(trim(new.review->>'recommendation'))=0)
   then raise exception 'TALENT_INVALID_INPUT'; end if;
 return new;
end $$;
create trigger talent05_revision_guard before insert on public.talent05_revisions
for each row execute function talent_private.talent05_guard_revision();

create function talent_private.talent05_guard_rubric()
returns trigger language plpgsql security invoker set search_path='' as $$
declare c jsonb; seen text[]:='{}';
begin
 for c in select value from jsonb_array_elements(new.definition->'criteria') loop
   if coalesce(c->>'id','')='' or (c->>'id')=any(seen)
     or jsonb_typeof(c->'weight') is distinct from 'number'
     or (c->>'weight')::numeric<=0 or (c->>'weight')::numeric>100
     or jsonb_typeof(c->'anchors') is distinct from 'array' or jsonb_array_length(c->'anchors')<>4
     or jsonb_typeof(c->'competencies') is distinct from 'array' or jsonb_array_length(c->'competencies')=0
     or coalesce(c->>'observable','')='' or coalesce(c->>'question','')=''
     then raise exception 'TALENT_INVALID_INPUT'; end if;
   seen:=array_append(seen,c->>'id');
   if c ? 'knowledgeCheck' then
     if jsonb_typeof(c->'knowledgeCheck'->'options') is distinct from 'array'
       or jsonb_array_length(c->'knowledgeCheck'->'options')<2
       or jsonb_typeof(c->'knowledgeCheck'->'correctIndex') is distinct from 'number'
       or (c->'knowledgeCheck'->>'correctIndex')::numeric<>floor((c->'knowledgeCheck'->>'correctIndex')::numeric)
       or (c->'knowledgeCheck'->>'correctIndex')::numeric<0
       or (c->'knowledgeCheck'->>'correctIndex')::numeric>=jsonb_array_length(c->'knowledgeCheck'->'options')
       then raise exception 'TALENT_INVALID_INPUT'; end if;
   end if;
 end loop;
 return new;
end $$;
create trigger talent05_rubric_guard before insert on public.talent05_rubrics
for each row execute function talent_private.talent05_guard_rubric();

create function talent_private.talent05_stamp()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.created_by is distinct from auth.uid() then raise exception 'TALENT_FORBIDDEN'; end if;
 new.created_at:=clock_timestamp();
 return new;
end $$;

-- No UPDATE/DELETE grants or policies: audit history and definitions are append-only.
do $$ declare t text; begin
 foreach t in array array['rubrics','runs','documents','revisions','committee','exports'] loop
   execute format('alter table public.talent05_%I enable row level security',t);
   execute format('revoke all on public.talent05_%I from public,anon,authenticated',t);
   execute format('grant select,insert on public.talent05_%I to authenticated',t);
   execute format('create trigger talent05_stamp before insert on public.talent05_%I for each row execute function talent_private.talent05_stamp()',t);
 end loop;
end $$;
create policy t05_rubric_read on public.talent05_rubrics for select to authenticated
using(talent_private.has_role(organization_id,array['owner','recruiter','hiring_manager']));
create policy t05_rubric_write on public.talent05_rubrics for insert to authenticated
with check(created_by=auth.uid() and talent_private.has_role(organization_id,array['owner','recruiter']));
create policy t05_run_read on public.talent05_runs for select to authenticated
using(talent_private.talent05_can_assess(organization_id,application_id));
create policy t05_run_write on public.talent05_runs for insert to authenticated
with check(created_by=auth.uid() and talent_private.talent05_can_assess(organization_id,application_id));
create policy t05_doc_read on public.talent05_documents for select to authenticated
using(talent_private.talent05_can_assess(organization_id,application_id));
create policy t05_doc_write on public.talent05_documents for insert to authenticated
with check(created_by=auth.uid() and talent_private.talent05_can_assess(organization_id,application_id)
  and (not client_shareable or talent_private.has_role(organization_id,array['owner','recruiter'])));
create policy t05_revision_read on public.talent05_revisions for select to authenticated
using(talent_private.talent05_can_run(organization_id,run_id));
create policy t05_revision_write on public.talent05_revisions for insert to authenticated
with check(created_by=auth.uid() and talent_private.talent05_can_run(organization_id,run_id));
create policy t05_committee_read on public.talent05_committee for select to authenticated
using(talent_private.talent05_can_revision(organization_id,revision_id));
create policy t05_committee_write on public.talent05_committee for insert to authenticated
with check(created_by=auth.uid() and talent_private.talent05_can_revision(organization_id,revision_id)
  and exists(select 1 from public.talent05_revisions r where r.organization_id=talent05_committee.organization_id
    and r.id=talent05_committee.revision_id and r.review->>'status'='human_validated'));
create policy t05_export_read on public.talent05_exports for select to authenticated
using(talent_private.has_role(organization_id,array['owner','recruiter']));
create policy t05_export_write on public.talent05_exports for insert to authenticated
with check(created_by=auth.uid() and talent_private.has_role(organization_id,array['owner','recruiter'])
 and exists(select 1 from public.talent05_revisions rev
 join public.talent05_runs run on run.organization_id=rev.organization_id and run.id=rev.run_id
 join public.talent_applications a on a.organization_id=run.organization_id and a.id=run.application_id
 join public.talent_vacancies v on v.organization_id=a.organization_id and v.id=a.vacancy_id
 join public.talent_consent_state cs on cs.organization_id=a.organization_id and cs.candidate_id=a.candidate_id
 where rev.organization_id=talent05_exports.organization_id and rev.id=talent05_exports.revision_id
 and rev.review->>'status'='human_validated' and v.client_id=talent05_exports.client_id
 and cs.purpose='sharing_with_client' and cs.granted));

revoke all on function talent_private.talent05_guard_revision(),talent_private.talent05_guard_rubric(),talent_private.talent05_stamp() from public,anon;
revoke all on function talent_private.talent05_can_assess(uuid,uuid),talent_private.talent05_can_run(uuid,uuid),talent_private.talent05_can_revision(uuid,uuid) from public,anon;
grant execute on function talent_private.talent05_can_assess(uuid,uuid),talent_private.talent05_can_run(uuid,uuid),talent_private.talent05_can_revision(uuid,uuid) to authenticated;
commit;
