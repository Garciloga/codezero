-- SANDBOX ONLY · zona de abordaje. Additive: per-unit translations (beta, owner-approved, no native review).
-- Spanish stays the source of truth; practice IDs and minimum words are identical in every locale.
alter table public.draft_course_units add column if not exists translations jsonb not null default '{}'::jsonb
 check(jsonb_typeof(translations)='object');
create or replace function public.import_draft_course_version(p_course jsonb) returns text
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare k text=p_course->>'course_key';v text=p_course->>'version';h text=p_course->>'content_hash';existing text;u jsonb;
begin
 select content_hash into existing from public.draft_course_versions where course_key=k and version=v;
 if existing=h then return 'unchanged';end if;
 if existing is not null then raise exception 'VERSION_CONTENT_CHANGED';end if;
 if jsonb_array_length(p_course->'units')<>(p_course->>'unit_count')::int then raise exception 'UNIT_COUNT_MISMATCH';end if;
 insert into public.draft_course_versions(course_key,version,title,content_hash,unit_count,locale_states)
 values(k,v,p_course->>'title',h,(p_course->>'unit_count')::int,p_course->'locale_states');
 for u in select * from jsonb_array_elements(p_course->'units') loop
  insert into public.draft_course_units(course_key,version,unit_id,level_number,position,title,reading,practices,translations)
  values(k,v,u->>'unit_id',(u->>'level_number')::int,(u->>'position')::int,u->>'title',u->'reading',u->'practices',coalesce(u->'translations','{}'::jsonb));
  insert into public.draft_course_unit_keys(course_key,version,unit_id,instructor,practice_dataset)
  values(k,v,u->>'unit_id',u->'instructor',u->'practice_dataset');
 end loop;
 return 'imported';
end $$;
revoke all on function public.import_draft_course_version(jsonb) from public,anon,authenticated;
grant execute on function public.import_draft_course_version(jsonb) to service_role;
