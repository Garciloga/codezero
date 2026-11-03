-- Candidate portal extension, depends on PR #455. QA ONLY; flags remain OFF.
-- Generated with supabase migration new; ordered after its future-dated dependency.
begin;
create table public.talent_candidate_profiles (
 organization_id uuid not null, candidate_id uuid not null, user_id uuid not null references auth.users(id),
 full_name text not null check(length(full_name) between 1 and 160),
 headline text not null default '' check(length(headline)<=200),
 skills text[] not null default '{}' check(cardinality(skills)<=60),
 experience jsonb not null default '[]' check(jsonb_typeof(experience)='array' and jsonb_array_length(experience)<=30 and octet_length(experience::text)<=30000),
 updated_at timestamptz not null default now(),
 primary key(organization_id,user_id), unique(organization_id,candidate_id),
 foreign key(organization_id,candidate_id) references public.talent_candidates(organization_id,id)
);
create policy portal_flags_read on public.talent_feature_flags for select to authenticated using(exists(select 1 from talent_private.candidate_links l where l.organization_id=talent_feature_flags.organization_id and l.user_id=(select auth.uid())));
create function talent_private.portal_active(p_org uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles where id=(select auth.uid()) and status='active')
 and exists(select 1 from public.talent_feature_flags where organization_id=p_org and flag='talent.core' and enabled)
 and exists(select 1 from public.talent_feature_flags where organization_id=p_org and flag='talent.candidate_portal' and enabled)
$$;
create function talent_private.portal_owns(p_org uuid,p_candidate uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select talent_private.portal_active(p_org) and talent_private.is_candidate(p_org,p_candidate)
$$;
grant execute on function talent_private.portal_active(uuid),talent_private.portal_owns(uuid,uuid) to authenticated,service_role;

-- Only explicitly published, candidate-safe fields. No recruiter notes, scores or client secrets.
create table public.talent_candidate_vacancies (
 organization_id uuid not null, vacancy_id uuid not null, title text not null check(length(title) between 2 and 160),
 description text not null check(length(description) between 1 and 12000), location text not null default '' check(length(location)<=160),
 modality text not null default 'remote' check(modality in ('remote','hybrid','onsite')),
 required_skills text[] not null default '{}' check(cardinality(required_skills)<=60),
 published boolean not null default false, primary key(organization_id,vacancy_id),
 foreign key(organization_id,vacancy_id) references public.talent_vacancies(organization_id,id)
);
create table public.talent_candidate_preferences (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, candidate_id uuid not null,
 scope text not null check(scope in ('academy','passport','decisions','communications')),
 granted boolean not null, policy_version text not null default 'candidate-v1' check(policy_version='candidate-v1'),
 recorded_at timestamptz not null default clock_timestamp(), recorded_by uuid not null default auth.uid(),
 foreign key(organization_id,candidate_id) references public.talent_candidates(organization_id,id)
);
create index talent_candidate_preferences_latest on public.talent_candidate_preferences(organization_id,candidate_id,scope,recorded_at desc);
create table public.talent_candidate_documents (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, candidate_id uuid not null,
 name text not null check(length(name) between 1 and 180), kind text not null check(kind in ('cv','certificate','portfolio','work_sample')),
 storage_path text not null unique, size_bytes integer not null check(size_bytes between 1 and 5242880),
 created_at timestamptz not null default now(),
 foreign key(organization_id,candidate_id) references public.talent_candidates(organization_id,id)
);
create table public.talent_candidate_tasks (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, application_id uuid not null,
 title text not null check(length(title) between 1 and 200), instructions text not null check(length(instructions)<=12000),
 due_at timestamptz, closed boolean not null default false, unique(organization_id,id),
 foreign key(organization_id,application_id) references public.talent_applications(organization_id,id)
);
create table public.talent_candidate_submissions (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, task_id uuid not null,
 candidate_id uuid not null, response text not null check(length(response) between 1 and 12000),
 document_id uuid references public.talent_candidate_documents(id), document_path text, submitted_at timestamptz not null default now(),
 unique(task_id,candidate_id), foreign key(organization_id,task_id) references public.talent_candidate_tasks(organization_id,id),
 foreign key(organization_id,candidate_id) references public.talent_candidates(organization_id,id)
);
create table public.talent_candidate_messages (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, candidate_id uuid not null,
 body text not null check(length(body) between 1 and 4000), direction text not null check(direction in ('candidate','team')),
 created_at timestamptz not null default now(),
 foreign key(organization_id,candidate_id) references public.talent_candidates(organization_id,id)
);
create table public.talent_candidate_privacy_requests (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, candidate_id uuid not null,
 kind text not null check(kind in ('erasure','access','rectification')), status text not null default 'pending' check(status in ('pending','processing','completed')),
 created_at timestamptz not null default now(),
 foreign key(organization_id,candidate_id) references public.talent_candidates(organization_id,id)
);

revoke all on public.talent_candidate_profiles from public,anon,authenticated;
alter table public.talent_candidate_profiles enable row level security;
create policy portal_profile_read on public.talent_candidate_profiles for select to authenticated using(user_id=(select auth.uid()) and talent_private.portal_owns(organization_id,candidate_id));
create policy portal_profile_update on public.talent_candidate_profiles for update to authenticated using(user_id=(select auth.uid()) and talent_private.portal_owns(organization_id,candidate_id)) with check(user_id=(select auth.uid()) and talent_private.portal_owns(organization_id,candidate_id));
grant select on public.talent_candidate_profiles to authenticated;
grant update(full_name,headline,skills,experience,updated_at) on public.talent_candidate_profiles to authenticated;

revoke all on public.talent_candidate_vacancies from public,anon,authenticated;
alter table public.talent_candidate_vacancies enable row level security;
create policy portal_vacancies_read on public.talent_candidate_vacancies for select to authenticated using (
 talent_private.has_role(organization_id,array['owner','recruiter']) or (published and talent_private.portal_active(organization_id)
 and exists(select 1 from talent_private.candidate_links where organization_id=talent_candidate_vacancies.organization_id and user_id=(select auth.uid()))));
-- Publication is a server-reviewed operation, never a candidate write.
grant select on public.talent_candidate_vacancies to authenticated;

revoke all on public.talent_candidate_preferences from public,anon,authenticated;
alter table public.talent_candidate_preferences enable row level security;
create policy portal_preferences_read on public.talent_candidate_preferences for select to authenticated using(talent_private.portal_owns(organization_id,candidate_id));
create policy portal_preferences_insert on public.talent_candidate_preferences for insert to authenticated with check(talent_private.portal_owns(organization_id,candidate_id) and recorded_by=(select auth.uid()));
grant select,insert on public.talent_candidate_preferences to authenticated;

revoke all on public.talent_candidate_documents from public,anon,authenticated;
alter table public.talent_candidate_documents enable row level security;
create policy portal_documents_read on public.talent_candidate_documents for select to authenticated using(talent_private.portal_owns(organization_id,candidate_id));
create policy portal_documents_insert on public.talent_candidate_documents for insert to authenticated with check(talent_private.portal_owns(organization_id,candidate_id) and storage_path like organization_id::text||'/'||(select auth.uid())::text||'/%');
create policy portal_documents_delete on public.talent_candidate_documents for delete to authenticated using(talent_private.portal_owns(organization_id,candidate_id));
grant select,insert,delete on public.talent_candidate_documents to authenticated;

revoke all on public.talent_candidate_tasks from public,anon,authenticated;
alter table public.talent_candidate_tasks enable row level security;
create policy portal_tasks_read on public.talent_candidate_tasks for select to authenticated using(exists(select 1 from public.talent_applications a where a.organization_id=talent_candidate_tasks.organization_id and a.id=application_id and talent_private.portal_owns(a.organization_id,a.candidate_id)));
grant select on public.talent_candidate_tasks to authenticated;
revoke all on public.talent_candidate_submissions from public,anon,authenticated;
alter table public.talent_candidate_submissions enable row level security;
create policy portal_submissions_read on public.talent_candidate_submissions for select to authenticated using(talent_private.portal_owns(organization_id,candidate_id));
create policy portal_submissions_insert on public.talent_candidate_submissions for insert to authenticated with check(
 talent_private.portal_owns(organization_id,candidate_id) and exists(select 1 from public.talent_candidate_tasks t join public.talent_applications a on a.id=t.application_id and a.organization_id=t.organization_id
 where t.id=task_id and t.organization_id=talent_candidate_submissions.organization_id and a.candidate_id=talent_candidate_submissions.candidate_id and not t.closed and (t.due_at is null or t.due_at>now()) and a.stage not in ('withdrawn','rejected','hired'))
 and ((document_id is null and document_path is null) or exists(select 1 from public.talent_candidate_documents d where d.id=document_id and d.organization_id=talent_candidate_submissions.organization_id and d.candidate_id=talent_candidate_submissions.candidate_id and d.storage_path=document_path)));
grant select,insert on public.talent_candidate_submissions to authenticated;

revoke all on public.talent_candidate_messages from public,anon,authenticated;
alter table public.talent_candidate_messages enable row level security;
create policy portal_messages_read on public.talent_candidate_messages for select to authenticated using(talent_private.portal_owns(organization_id,candidate_id));
create policy portal_messages_insert on public.talent_candidate_messages for insert to authenticated with check(talent_private.portal_owns(organization_id,candidate_id) and direction='candidate');
grant select,insert on public.talent_candidate_messages to authenticated;
revoke all on public.talent_candidate_privacy_requests from public,anon,authenticated;
alter table public.talent_candidate_privacy_requests enable row level security;
create policy portal_privacy_read on public.talent_candidate_privacy_requests for select to authenticated using(talent_private.portal_owns(organization_id,candidate_id));
create policy portal_privacy_insert on public.talent_candidate_privacy_requests for insert to authenticated with check(talent_private.portal_owns(organization_id,candidate_id) and status='pending');
grant select,insert on public.talent_candidate_privacy_requests to authenticated;

grant all on public.talent_candidate_profiles,public.talent_candidate_vacancies,public.talent_candidate_preferences,public.talent_candidate_documents,public.talent_candidate_tasks,public.talent_candidate_submissions,public.talent_candidate_messages,public.talent_candidate_privacy_requests to service_role;

-- Profile rectification updates the recruitment identity and the private career profile atomically.
create policy portal_candidate_rectify on public.talent_candidates for update to authenticated using(talent_private.portal_owns(organization_id,id)) with check(talent_private.portal_owns(organization_id,id));
create function talent_private.portal_rectify_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not talent_private.has_role(old.organization_id,array['owner','recruiter']) and talent_private.is_candidate(old.organization_id,old.id) and (to_jsonb(new)-'full_name'-'phone'-'updated_at') is distinct from (to_jsonb(old)-'full_name'-'phone'-'updated_at') then raise exception 'TALENT_FORBIDDEN'; end if;
 return new;
end $$;
create trigger talent_candidate_rectify_guard before update on public.talent_candidates for each row execute function talent_private.portal_rectify_guard();
create function public.talent_candidate_profile_save_v1(p_org uuid,p_candidate uuid,p_name text,p_headline text,p_skills text[],p_experience jsonb) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not talent_private.portal_owns(p_org,p_candidate) then raise exception 'TALENT_FORBIDDEN'; end if;
 update public.talent_candidate_profiles set full_name=p_name,headline=p_headline,skills=p_skills,experience=p_experience,updated_at=now() where organization_id=p_org and candidate_id=p_candidate and user_id=auth.uid();
 if not found then raise exception 'TALENT_NOT_FOUND'; end if;
 update public.talent_candidates set full_name=p_name,updated_at=now() where organization_id=p_org and id=p_candidate;
end $$;
revoke all on function public.talent_candidate_profile_save_v1(uuid,uuid,text,text,text[],jsonb) from public,anon;
grant execute on function public.talent_candidate_profile_save_v1(uuid,uuid,text,text,text[],jsonb) to authenticated;
create policy portal_messages_team_read on public.talent_candidate_messages for select to authenticated using(talent_private.has_role(organization_id,array['owner','recruiter']));
create policy portal_privacy_team_read on public.talent_candidate_privacy_requests for select to authenticated using(talent_private.has_role(organization_id,array['owner']));

-- Invoker RPC for atomic consent + application. RLS remains authoritative.
create policy portal_application_insert on public.talent_applications for insert to authenticated with check(
 talent_private.portal_owns(organization_id,candidate_id) and created_by=(select auth.uid()) and stage='sourced'
 and exists(select 1 from public.talent_candidate_vacancies v where v.organization_id=talent_applications.organization_id and v.vacancy_id=talent_applications.vacancy_id and v.published)
 and exists(select 1 from public.talent_vacancies v where v.organization_id=talent_applications.organization_id and v.id=vacancy_id and v.status='open')
 and exists(select 1 from public.talent_consent_state c where c.organization_id=talent_applications.organization_id and c.candidate_id=talent_applications.candidate_id and c.purpose='processing' and c.granted)
 and exists(select 1 from public.talent_consent_state c where c.organization_id=talent_applications.organization_id and c.candidate_id=talent_applications.candidate_id and c.purpose='sharing_with_client' and c.granted));
-- Only safe source fields; application status cannot be changed by a candidate.
grant select(id,organization_id,status) on public.talent_vacancies to authenticated;
create policy portal_vacancy_status_read on public.talent_vacancies for select to authenticated using(talent_private.portal_active(organization_id) and exists(select 1 from public.talent_candidate_vacancies v where v.organization_id=talent_vacancies.organization_id and v.vacancy_id=id and v.published));
create function public.talent_candidate_apply_v1(p_org uuid,p_candidate uuid,p_vacancy uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare result uuid;
begin
 if not talent_private.portal_owns(p_org,p_candidate) then raise exception 'TALENT_FORBIDDEN'; end if;
 insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by)
 values(p_org,p_candidate,'processing',true,'candidate-v1',auth.uid()),(p_org,p_candidate,'sharing_with_client',true,'candidate-v1',auth.uid());
 insert into public.talent_applications(organization_id,candidate_id,vacancy_id,created_by) values(p_org,p_candidate,p_vacancy,auth.uid()) returning id into result;
 return result;
end $$;
revoke all on function public.talent_candidate_apply_v1(uuid,uuid,uuid) from public,anon;
grant execute on function public.talent_candidate_apply_v1(uuid,uuid,uuid) to authenticated;

-- Candidate withdrawal only. Existing foundation guard enforces ownership and terminal stages.
create function talent_private.portal_withdraw_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not talent_private.has_role(old.organization_id,array['owner','recruiter']) and talent_private.is_candidate(old.organization_id,old.candidate_id) then
  if new.stage<>'withdrawn' or (to_jsonb(new)-'stage'-'version'-'updated_at') is distinct from (to_jsonb(old)-'stage'-'version'-'updated_at') then raise exception 'TALENT_FORBIDDEN'; end if;
 end if;
 return new;
end $$;
create trigger talent_candidate_withdraw_guard before update on public.talent_applications for each row execute function talent_private.portal_withdraw_guard();
create policy portal_application_withdraw on public.talent_applications for update to authenticated using(talent_private.portal_owns(organization_id,candidate_id) and stage not in ('hired','rejected','withdrawn')) with check(talent_private.portal_owns(organization_id,candidate_id) and stage='withdrawn');

-- Atomic server-only enrolment; verified email from Auth, never request metadata.
create function public.talent_candidate_enroll_v1(p_org uuid,p_user uuid,p_name text) returns uuid language plpgsql security invoker set search_path='' as $$
declare v_email text; v_candidate uuid; v_owner uuid;
begin
 select lower(email) into v_email from auth.users where id=p_user and email_confirmed_at is not null;
 if v_email is null or not exists(select 1 from public.profiles where id=p_user and status='active') then raise exception 'TALENT_FORBIDDEN'; end if;
 if not exists(select 1 from public.talent_feature_flags where organization_id=p_org and flag='talent.core' and enabled) or not exists(select 1 from public.talent_feature_flags where organization_id=p_org and flag='talent.candidate_portal' and enabled) then raise exception 'TALENT_DISABLED'; end if;
 insert into public.talent_candidates(organization_id,full_name,email,source) values(p_org,p_name,v_email,'career_site') on conflict(organization_id,email) do nothing;
 select id into v_candidate from public.talent_candidates where organization_id=p_org and email=v_email for update;
 insert into talent_private.candidate_links(organization_id,candidate_id,user_id) values(p_org,v_candidate,p_user) on conflict do nothing;
 select user_id into v_owner from talent_private.candidate_links where organization_id=p_org and candidate_id=v_candidate;
 if v_owner<>p_user then raise exception 'TALENT_FORBIDDEN'; end if;
 insert into public.talent_candidate_profiles(organization_id,candidate_id,user_id,full_name) values(p_org,v_candidate,p_user,p_name) on conflict do nothing;
 return v_candidate;
end $$;
revoke all on function public.talent_candidate_enroll_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.talent_candidate_enroll_v1(uuid,uuid,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('talent-candidate-private','talent-candidate-private',false,5242880,array['application/pdf']);
create policy talent_candidate_storage_read on storage.objects for select to authenticated using(bucket_id='talent-candidate-private' and exists(select 1 from public.talent_candidate_profiles p where name like p.organization_id::text||'/'||(select auth.uid())::text||'/%'));
create policy talent_candidate_storage_insert on storage.objects for insert to authenticated with check(not exists(select 1 from public.talent_candidate_submissions s where s.document_path=name) and bucket_id='talent-candidate-private' and exists(select 1 from public.talent_candidate_profiles p where name like p.organization_id::text||'/'||(select auth.uid())::text||'/%'));
create policy talent_candidate_storage_delete on storage.objects for delete to authenticated using(not exists(select 1 from public.talent_candidate_submissions s where s.document_path=name) and bucket_id='talent-candidate-private' and exists(select 1 from public.talent_candidate_profiles p where name like p.organization_id::text||'/'||(select auth.uid())::text||'/%'));
-- A delivered work sample is an explicit disclosure to reviewers on that vacancy.
-- Private CVs and educational records remain inaccessible.
create policy portal_submissions_reviewer_read on public.talent_candidate_submissions for select to authenticated using(exists(select 1 from public.talent_candidate_tasks t join public.talent_applications a on a.organization_id=t.organization_id and a.id=t.application_id where t.organization_id=talent_candidate_submissions.organization_id and t.id=task_id and talent_private.can_view_vacancy(a.organization_id,a.vacancy_id)));
create policy portal_tasks_reviewer_read on public.talent_candidate_tasks for select to authenticated using(exists(select 1 from public.talent_applications a where a.organization_id=talent_candidate_tasks.organization_id and a.id=application_id and talent_private.can_view_vacancy(a.organization_id,a.vacancy_id)));
create policy portal_delivered_storage_read on storage.objects for select to authenticated using(bucket_id='talent-candidate-private' and exists(select 1 from public.talent_candidate_submissions s where s.document_path=name and exists(select 1 from public.talent_candidate_tasks t join public.talent_applications a on a.organization_id=t.organization_id and a.id=t.application_id where t.id=s.task_id and t.organization_id=s.organization_id and talent_private.can_view_vacancy(a.organization_id,a.vacancy_id))));
grant select(id,email,email_confirmed_at) on auth.users to service_role;

create index talent_candidate_documents_own on public.talent_candidate_documents(organization_id,candidate_id);
create index talent_candidate_tasks_application on public.talent_candidate_tasks(organization_id,application_id);
create index talent_candidate_submissions_own on public.talent_candidate_submissions(organization_id,candidate_id);
create index talent_candidate_messages_own on public.talent_candidate_messages(organization_id,candidate_id,created_at);
create index talent_candidate_privacy_own on public.talent_candidate_privacy_requests(organization_id,candidate_id);
commit;
