-- Same-version reading prerequisites. No grades, credentials or new tenant data.
create function public.valid_course_prerequisites(p_content jsonb) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
declare rule jsonb; dependency jsonb; m integer; l integer; rm integer; rl integer;
 targets text[]:='{}'; dependencies text[]; target_key text; dependency_key text;
begin
 if not (p_content ? 'prerequisites') then return true; end if;
 if jsonb_typeof(p_content->'prerequisites')<>'array' then return false; end if;
 if jsonb_array_length(p_content->'prerequisites')>600 then return false; end if;
 for rule in select value from jsonb_array_elements(p_content->'prerequisites') loop
  if jsonb_typeof(rule->'module') is distinct from 'number' or jsonb_typeof(rule->'lesson') is distinct from 'number'
   or coalesce(rule->>'module','')!~'^[0-9]{1,2}$' or coalesce(rule->>'lesson','')!~'^[0-9]{1,2}$' then return false; end if;
  m:=(rule->>'module')::integer; l:=(rule->>'lesson')::integer; target_key:=m||':'||l;
  if m>19 or l>29 or p_content->'modules'->m->'lessons'->l is null or target_key=any(targets) then return false; end if;
  targets:=array_append(targets,target_key);
  if jsonb_typeof(rule->'requires') is distinct from 'array' then return false; end if;
  if jsonb_array_length(rule->'requires') not between 1 and 20 then return false; end if;
  dependencies:='{}';
  for dependency in select value from jsonb_array_elements(rule->'requires') loop
   if jsonb_typeof(dependency->'module') is distinct from 'number' or jsonb_typeof(dependency->'lesson') is distinct from 'number'
    or coalesce(dependency->>'module','')!~'^[0-9]{1,2}$' or coalesce(dependency->>'lesson','')!~'^[0-9]{1,2}$' then return false; end if;
   rm:=(dependency->>'module')::integer; rl:=(dependency->>'lesson')::integer; dependency_key:=rm||':'||rl;
   if rm>19 or rl>29 or p_content->'modules'->rm->'lessons'->rl is null
    or not (rm<m or (rm=m and rl<l)) or dependency_key=any(dependencies) then return false; end if;
   dependencies:=array_append(dependencies,dependency_key);
  end loop;
 end loop;
 return true;
end $$;
revoke all on function public.valid_course_prerequisites(jsonb) from public,anon,authenticated;
grant execute on function public.valid_course_prerequisites(jsonb) to service_role;
alter table public.course_draft_versions add constraint course_prerequisites_valid check(public.valid_course_prerequisites(content));

create or replace function public.mark_course_lesson_read(p_actor uuid,p_version uuid,p_module integer,p_lesson integer) returns boolean
language plpgsql security invoker set search_path='' as $$
declare v_content jsonb;
begin
 if p_actor is null or p_version is null or p_module is null or p_lesson is null or p_module not between 0 and 19 or p_lesson not between 0 and 29 then raise exception 'INVALID_READ'; end if;
 if not exists(select 1 from public.profiles where id=p_actor and status='active' and deleted_at is null) then raise exception 'FORBIDDEN'; end if;
 select v.content into v_content from public.course_draft_versions v join public.course_drafts c on c.id=v.course_id
  where v.id=p_version and v.state='published' and c.archived_at is null for share of v,c;
 if v_content is null then raise exception 'COURSE_UNAVAILABLE'; end if;
 if (v_content->'modules'->p_module->'lessons'->p_lesson) is null then raise exception 'LESSON_NOT_FOUND'; end if;
 if not public.valid_course_prerequisites(v_content) then raise exception 'COURSE_UNAVAILABLE'; end if;
 if exists(
  with recursive edges as (
   select (r->>'module')::integer m,(r->>'lesson')::integer l,(d->>'module')::integer rm,(d->>'lesson')::integer rl
   from jsonb_array_elements(coalesce(v_content->'prerequisites','[]'::jsonb)) r
   cross join lateral jsonb_array_elements(r->'requires') d
  ), required(m,l) as (
   select rm,rl from edges where m=p_module and l=p_lesson
   union
   select e.rm,e.rl from edges e join required r on e.m=r.m and e.l=r.l
  ) select 1 from required r where not exists(select 1 from public.course_lesson_reads x
    where x.user_id=p_actor and x.version_id=p_version and x.module_index=r.m and x.lesson_index=r.l)
 ) then raise exception 'PREREQUISITES_REQUIRED'; end if;
 insert into public.course_lesson_reads(user_id,version_id,module_index,lesson_index) values(p_actor,p_version,p_module,p_lesson) on conflict do nothing;
 return true;
end $$;
revoke all on function public.mark_course_lesson_read(uuid,uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.mark_course_lesson_read(uuid,uuid,integer,integer) to service_role;
