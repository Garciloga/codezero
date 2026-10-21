-- Issue #86: issue_workspace_diploma looked a block up by level number only, so a second
-- published course with its own level 1 made "select ... into strict" fail with
-- TOO_MANY_ROWS. The lookup is now scoped to the core course; everything else is unchanged.
CREATE OR REPLACE FUNCTION public.issue_workspace_diploma(p_user uuid, p_level integer)
 RETURNS SETOF issued_block_diplomas
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare block public.levels; snapshot jsonb;
begin
 if p_level not between 1 and 15 then raise exception 'INVALID_BLOCK'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':diploma:'||p_level::text,0));
 if exists(select 1 from public.issued_block_diplomas where user_id=p_user and level_number=p_level) then
  return query select * from public.issued_block_diplomas where user_id=p_user and level_number=p_level; return;
 end if;
 -- Level numbers repeat across courses (#86): block diplomas belong to the core course.
 select v.* into strict block from public.levels v join public.courses c on c.id=v.course_id
 where c.slug='codezero' and v.level_number=p_level and v.status='published';
 if block.id is null then raise exception 'INVALID_BLOCK'; end if;
 if not exists(select 1 from public.lessons where level_id=block.id and status='published') or not exists(select 1 from public.level_exams where level_id=block.id and status='published') then raise exception 'BLOCK_INCOMPLETE'; end if;
 if exists(select 1 from public.lessons l where l.level_id=block.id and l.status='published' and not exists(select 1 from public.lesson_progress p where p.user_id=p_user and p.lesson_id=l.id and p.status='completed'))
 or exists(select 1 from public.level_exams e where e.level_id=block.id and e.status='published' and not exists(select 1 from public.exam_attempts a where a.user_id=p_user and a.exam_id=e.id and a.passed))
 or exists(select 1 from public.level_projects p where p.level_id=block.id and p.status='published' and not exists(select 1 from public.project_submissions s where s.user_id=p_user and s.project_id=p.id and s.status='approved')) then raise exception 'BLOCK_INCOMPLETE'; end if;
 snapshot=jsonb_build_object('version',1,'lessons',(select jsonb_agg(id order by id) from public.lessons where level_id=block.id and status='published'),'exams',(select jsonb_agg(id order by id) from public.level_exams where level_id=block.id and status='published'),'projects',coalesce((select jsonb_agg(id order by id) from public.level_projects where level_id=block.id and status='published'),'[]'::jsonb));
 insert into public.issued_block_diplomas(user_id,level_number,learner_name,block_title,requirements)
 values(p_user,p_level,coalesce(nullif((select full_name from public.profiles where id=p_user),''),'Estudiante CodeZero'),block.title,snapshot);
 return query select * from public.issued_block_diplomas where user_id=p_user and level_number=p_level;
end $function$;

REVOKE ALL ON FUNCTION public.issue_workspace_diploma(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.issue_workspace_diploma(uuid,integer) TO service_role;
