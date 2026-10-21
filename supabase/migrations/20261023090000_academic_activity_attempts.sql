-- Lote 4 · Motor académico y práctica: contrato común de intentos calificados en servidor,
-- avance por persona y compañía, y firma de diploma compatible entre QA y producción. Additive.

-- ── 4.1 · Intentos de actividad ─────────────────────────────────────────────
-- Práctica calificada por el servidor. No es evidencia de competencia, cuota ni diploma.
create table public.activity_attempts(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles,
 organization_id uuid references public.organizations,
 activity_kind text not null check(activity_kind in('tool_lab')),
 activity_key text not null check(activity_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(activity_key)<=80),
 content_version text not null check(length(content_version) between 1 and 40),
 request_id uuid not null,
 answers jsonb not null check(jsonb_typeof(answers)='array' and pg_column_size(answers)<=4096),
 results jsonb not null check(jsonb_typeof(results)='array' and jsonb_array_length(results)=total),
 correct integer not null,
 total integer not null check(total between 1 and 20),
 created_at timestamptz not null default now(),
 check(correct between 0 and total),
 unique(user_id,request_id)
);
create index activity_attempts_user_idx on public.activity_attempts(user_id,activity_kind,activity_key,created_at desc);
create index activity_attempts_org_idx on public.activity_attempts(organization_id,created_at desc) where organization_id is not null;
create index activity_attempts_recent_idx on public.activity_attempts(created_at desc);
alter table public.activity_attempts enable row level security;
create policy activity_attempts_own_read on public.activity_attempts for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.activity_attempts from anon,authenticated;
grant select on public.activity_attempts to authenticated;
grant all on public.activity_attempts to service_role;

-- Idempotent per (user, request): a retried submit returns the stored attempt; a reused request id
-- for a different activity is rejected. Company context requires an active membership.
create function public.record_activity_attempt(p_user uuid,p_org uuid,p_kind text,p_key text,p_version text,p_request uuid,
 p_answers jsonb,p_results jsonb,p_correct integer,p_total integer) returns public.activity_attempts
language plpgsql security invoker set search_path='' as $$
declare r public.activity_attempts;
begin
 if not exists(select 1 from public.profiles where id=p_user and status='active' and deleted_at is null) then raise exception 'INACTIVE_LEARNER'; end if;
 if p_org is not null and not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_user and active) then raise exception 'FORBIDDEN'; end if;
 insert into public.activity_attempts(user_id,organization_id,activity_kind,activity_key,content_version,request_id,answers,results,correct,total)
 values(p_user,p_org,p_kind,p_key,p_version,p_request,p_answers,p_results,p_correct,p_total)
 on conflict(user_id,request_id) do nothing returning * into r;
 if r.id is null then
  select * into r from public.activity_attempts where user_id=p_user and request_id=p_request;
  if r.activity_kind<>p_kind or r.activity_key<>p_key then raise exception 'REQUEST_REUSED'; end if;
 end if;
 return r;
end $$;

-- ── 4.6 · Avance por persona y compañía ─────────────────────────────────────
-- Best attempt per activity; mastered means every answer correct at least once.
create view public.activity_progress_v1 with(security_invoker=true) as
select user_id,activity_kind,activity_key,count(*)::integer attempts,max(correct)::integer best_correct,max(total)::integer total,
 bool_or(correct=total) mastered,min(created_at) first_at,max(created_at) last_at
from public.activity_attempts group by user_id,activity_kind,activity_key;
revoke all on public.activity_progress_v1 from anon,authenticated;
grant select on public.activity_progress_v1 to authenticated,service_role;

-- Company view: only attempts made in that company's context, only for members the viewer may see.
create function public.organization_activity_progress(p_org uuid,p_actor uuid)
returns table(user_id uuid,display_name text,activity_key text,attempts integer,best_correct integer,total integer,mastered boolean,last_at timestamptz)
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from codezero_private.organization_access where organization_id=p_org and viewer_id=p_actor) then raise exception 'FORBIDDEN'; end if;
 return query
 select a.user_id,m.display_name,a.activity_key,count(*)::integer,max(a.correct)::integer,max(a.total)::integer,bool_or(a.correct=a.total),max(a.created_at)
 from public.activity_attempts a
 join public.organization_memberships m on m.organization_id=p_org and m.user_id=a.user_id and m.active
 where a.organization_id=p_org and a.activity_kind='tool_lab'
  and exists(select 1 from codezero_private.organization_access v where v.organization_id=p_org and v.viewer_id=p_actor and v.target_id=a.user_id)
 group by a.user_id,m.display_name,a.activity_key;
end $$;

revoke all on function public.record_activity_attempt(uuid,uuid,text,text,text,uuid,jsonb,jsonb,integer,integer) from public,anon,authenticated;
revoke all on function public.organization_activity_progress(uuid,uuid) from public,anon,authenticated;
grant execute on function public.record_activity_attempt(uuid,uuid,text,text,text,uuid,jsonb,jsonb,integer,integer) to service_role;
grant execute on function public.organization_activity_progress(uuid,uuid) to service_role;

-- ── 4.2 · Diploma: misma firma en todos los ambientes ───────────────────────
-- Production has issue_workspace_diploma(p_user uuid,p_level integer). QA only has the course-aware
-- (p_user uuid,p_level_id bigint). Where the integer signature is missing, add it as a thin wrapper that
-- resolves the core course block and delegates, so the app's call works everywhere. No-op in production.
do $do$
begin
 if to_regprocedure('public.issue_workspace_diploma(uuid,integer)') is null and to_regprocedure('public.issue_workspace_diploma(uuid,bigint)') is not null then
  execute $fn$
  create function public.issue_workspace_diploma(p_user uuid,p_level integer) returns setof public.issued_block_diplomas
  language plpgsql security invoker set search_path='' as $body$
  declare v_level bigint;
  begin
   if p_level not between 1 and 15 then raise exception 'INVALID_BLOCK'; end if;
   select l.id into v_level from public.levels l join public.courses c on c.id=l.course_id
   where c.slug='codezero' and l.level_number=p_level and l.status='published' and c.status='published';
   if v_level is null then raise exception 'INVALID_BLOCK'; end if;
   return query select * from public.issue_workspace_diploma(p_user,v_level);
  end $body$;
  $fn$;
  execute 'revoke all on function public.issue_workspace_diploma(uuid,integer) from public,anon,authenticated';
  execute 'grant execute on function public.issue_workspace_diploma(uuid,integer) to service_role';
 end if;
end $do$;
