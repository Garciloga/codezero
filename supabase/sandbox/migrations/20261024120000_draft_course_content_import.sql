-- SANDBOX ONLY · zona de abordaje. Do not apply to production until the owner asks for deployment.
-- Versioned import of the 19 draft practice packs. Learners read nothing until a version is published;
-- instructor keys live in a separate table that only service_role can read.
create table if not exists public.draft_course_versions(
 course_key text not null check(course_key ~ '^[a-z0-9_]{3,40}$'),
 version text not null check(length(version) between 3 and 60),
 title text not null,
 content_hash text not null check(content_hash ~ '^[0-9a-f]{64}$'),
 unit_count integer not null check(unit_count>0),
 locale_states jsonb not null,
 academic_review text not null default 'pending' check(academic_review in ('pending','approved_by_owner')),
 academic_review_note text,
 academic_reviewed_at timestamptz,
 published boolean not null default false,
 imported_at timestamptz not null default now(),
 primary key(course_key,version),
 check(not published or academic_review='approved_by_owner')
);
create table if not exists public.draft_course_units(
 course_key text not null,
 version text not null,
 unit_id text not null check(unit_id ~ '^[a-z0-9_-]{3,80}$'),
 level_number integer not null check(level_number between 1 and 15),
 position integer not null check(position between 1 and 9),
 title text not null,
 reading jsonb not null,
 practices jsonb not null check(jsonb_typeof(practices)='array' and jsonb_array_length(practices)=5),
 primary key(course_key,version,unit_id),
 unique(course_key,version,level_number,position),
 foreign key(course_key,version) references public.draft_course_versions(course_key,version) on delete cascade
);
create table if not exists public.draft_course_unit_keys(
 course_key text not null,
 version text not null,
 unit_id text not null,
 instructor jsonb not null,
 practice_dataset jsonb not null,
 primary key(course_key,version,unit_id),
 foreign key(course_key,version,unit_id) references public.draft_course_units(course_key,version,unit_id) on delete cascade
);
alter table public.draft_course_versions enable row level security;
alter table public.draft_course_units enable row level security;
alter table public.draft_course_unit_keys enable row level security;
revoke all on public.draft_course_versions,public.draft_course_units,public.draft_course_unit_keys from anon,authenticated,public;
grant select on public.draft_course_versions,public.draft_course_units to authenticated;
create policy draft_course_versions_published_read on public.draft_course_versions for select to authenticated using(published);
create policy draft_course_units_published_read on public.draft_course_units for select to authenticated
 using(exists(select 1 from public.draft_course_versions v where v.course_key=draft_course_units.course_key and v.version=draft_course_units.version and v.published));
-- No policy on draft_course_unit_keys: authenticated users can never read answer keys.

-- Idempotent import: same hash is a no-op; a different hash under an existing version is refused.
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
  insert into public.draft_course_units(course_key,version,unit_id,level_number,position,title,reading,practices)
  values(k,v,u->>'unit_id',(u->>'level_number')::int,(u->>'position')::int,u->>'title',u->'reading',u->'practices');
  insert into public.draft_course_unit_keys(course_key,version,unit_id,instructor,practice_dataset)
  values(k,v,u->>'unit_id',u->'instructor',u->'practice_dataset');
 end loop;
 return 'imported';
end $$;
-- Records the owner's academic approval; publication stays a separate, explicit step.
create or replace function public.approve_draft_course_version(p_course text,p_version text,p_note text) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 update public.draft_course_versions set academic_review='approved_by_owner',academic_review_note=p_note,academic_reviewed_at=now()
 where course_key=p_course and version=p_version;
 if not found then raise exception 'UNKNOWN_VERSION';end if;
end $$;
-- Rollback removes one unpublished version and its units and keys; published versions are kept.
create or replace function public.rollback_draft_course_version(p_course text,p_version text) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 delete from public.draft_course_versions where course_key=p_course and version=p_version and not published;
 if not found then raise exception 'NOT_ROLLBACKABLE';end if;
end $$;
revoke all on function public.import_draft_course_version(jsonb),public.approve_draft_course_version(text,text,text),public.rollback_draft_course_version(text,text) from public,anon,authenticated;
grant execute on function public.import_draft_course_version(jsonb),public.approve_draft_course_version(text,text,text),public.rollback_draft_course_version(text,text) to service_role;
