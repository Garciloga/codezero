-- garciloga-qa only. QA lacked the server RPCs and columns the learner routes use
-- (lesson completion, graded exercises, exam sittings, monthly quota), so the
-- learner journey could not run there (#131). Function bodies are byte-identical
-- to production (md5 of prosrc verified 21/oct/2026). account_security does not
-- exist in QA, so exam_sittings is server-only: RLS on, no client policies.

ALTER TABLE public.exercise_attempts ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'practice';
DO $$ BEGIN
  ALTER TABLE public.exercise_attempts ADD CONSTRAINT exercise_attempts_category_check CHECK (category = ANY (ARRAY['practice'::text, 'lesson_check'::text]));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE public.exercise_solutions ADD COLUMN IF NOT EXISTS correct_sequence text;
DO $$ BEGIN
  ALTER TABLE public.exercise_solutions ADD CONSTRAINT exercise_solutions_sequence_check CHECK (correct_sequence IS NULL OR correct_sequence ~ '^[ABCD]{4}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE public.lesson_progress ADD COLUMN IF NOT EXISTS verified_at timestamptz;

CREATE TABLE IF NOT EXISTS public.exam_sittings (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exam_id bigint NOT NULL REFERENCES public.level_exams(id) ON DELETE CASCADE,
  variant jsonb NOT NULL CHECK (jsonb_typeof(variant) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 hours'),
  attempt_id bigint REFERENCES public.exam_attempts(id),
  submitted_at timestamptz
);
CREATE INDEX IF NOT EXISTS exam_sittings_attempt_idx ON public.exam_sittings(attempt_id);
CREATE INDEX IF NOT EXISTS exam_sittings_exam_idx ON public.exam_sittings(exam_id);
CREATE INDEX IF NOT EXISTS exam_sittings_user_idx ON public.exam_sittings(user_id, exam_id, created_at);
ALTER TABLE public.exam_sittings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.exam_sittings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.exam_sittings TO service_role;

CREATE OR REPLACE FUNCTION public.consume_quota(p_user_id uuid, p_metric text, p_amount integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  current_used integer;
  max_allowed integer;
  new_used integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'not authorized';
  end if;

  if p_user_id is null or p_amount <= 0 then
    raise exception 'invalid arguments';
  end if;

  select case p_metric
    when 'exercises' then exercise_limit
    when 'exams' then exam_limit
    when 'ai_queries' then ai_query_limit
    when 'projects' then project_limit
    else null
  end
  into max_allowed
  from public.account_entitlements
  where user_id = p_user_id;

  if max_allowed is null then
    raise exception 'invalid metric or entitlement';
  end if;

  insert into public.usage_monthly(user_id, period_start)
  values (p_user_id, date_trunc('month', now())::date)
  on conflict do nothing;

  execute format(
    'select %I from public.usage_monthly where user_id=$1 and period_start=date_trunc(''month'',now())::date for update',
    p_metric
  )
  into current_used
  using p_user_id;

  if max_allowed >= 0 and current_used + p_amount > max_allowed then
    return jsonb_build_object(
      'allowed', false,
      'used', current_used,
      'limit', max_allowed,
      'remaining', greatest(0, max_allowed-current_used)
    );
  end if;

  execute format(
    'update public.usage_monthly set %I=%I+$1 where user_id=$2 and period_start=date_trunc(''month'',now())::date',
    p_metric, p_metric
  )
  using p_amount, p_user_id;

  new_used := current_used + p_amount;

  return jsonb_build_object(
    'allowed', true,
    'used', new_used,
    'limit', max_allowed,
    'remaining', case when max_allowed < 0 then -1 else max_allowed-new_used end
  );
end;
$function$

;

CREATE OR REPLACE FUNCTION public.complete_verified_lesson(p_user uuid, p_lesson bigint)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare target record;
begin
 if p_user is null or not exists(select 1 from public.profiles where id=p_user and status='active') then
  raise exception 'FORBIDDEN';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':complete:'||p_lesson::text,19));
 select l.id,l.level_id,l.sort_order into target from public.lessons l where l.id=p_lesson and l.status='published' and exists (select 1 from public.levels v join public.courses c on c.id=v.course_id where v.id=l.level_id and v.status='published' and c.status='published');
 if not found then return 'not_published';end if;
 if exists(select 1 from public.lesson_progress p where p.user_id=p_user and p.lesson_id=p_lesson and p.status='completed') then return 'completed';end if;
 if exists(select 1 from public.lessons l where l.level_id=target.level_id and l.status='published'
   and (l.sort_order<target.sort_order or (l.sort_order=target.sort_order and l.id<target.id))
   and not exists(select 1 from public.lesson_progress p where p.user_id=p_user and p.lesson_id=l.id and p.status='completed')) then
  return 'locked';
 end if;
 if not exists(select 1 from public.exercises x where x.lesson_id=p_lesson and x.status='published') then return 'blocked';end if;
 if exists(select 1 from public.exercises x where x.lesson_id=p_lesson and x.status='published'
   and not exists(select 1 from public.exercise_attempts a where a.user_id=p_user and a.exercise_id=x.id and a.is_correct)) then
  return 'blocked';
 end if;
 insert into public.lesson_progress(user_id,lesson_id,status,progress_percent,started_at,completed_at,verified_at,updated_at)
 values(p_user,p_lesson,'completed',100,now(),now(),now(),now())
 on conflict(user_id,lesson_id) do update set status='completed',progress_percent=100,
   completed_at=now(),verified_at=now(),updated_at=now(),
   started_at=coalesce(public.lesson_progress.started_at,now())
 where public.lesson_progress.status<>'completed';
 return 'completed';
end $function$

;

CREATE OR REPLACE FUNCTION public.submit_graded_lesson_attempt(p_user uuid, p_exercise bigint, p_answer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare e record; last_attempt record; passed_before boolean; quota jsonb; v_correct boolean; v_category text;
begin
 if p_user is null or not exists(select 1 from public.profiles where id=p_user and status='active') then
   raise exception 'FORBIDDEN';
 end if;
 select x.kind,x.status,s.correct_answer,s.correct_sequence into e
 from public.exercises x join public.lessons l on l.id=x.lesson_id
 join public.exercise_solutions s on s.exercise_id=x.id
 where x.id=p_exercise and x.status='published' and l.status='published' and exists (select 1 from public.levels v join public.courses c on c.id=v.course_id where v.id=l.level_id and v.status='published' and c.status='published');
 if not found then raise exception 'EXERCISE_NOT_PUBLISHED';end if;
 if (e.kind='order_steps' and (p_answer !~ '^[ABCD]{4}$' or length(p_answer)<>4))
    or (e.kind<>'order_steps' and p_answer !~ '^[ABCD]$') then raise exception 'INVALID_ANSWER';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_exercise::text,17));
 select a.is_correct,a.answer into last_attempt from public.exercise_attempts a
 where a.user_id=p_user and a.exercise_id=p_exercise and a.answer=p_answer
 and a.created_at>=clock_timestamp()-interval '3 seconds'
 order by a.created_at desc,a.id desc limit 1;
 if found then
  return jsonb_build_object('result',case when last_attempt.is_correct then 'correct' else 'incorrect' end,'replay',true);
 end if;
 select exists(select 1 from public.exercise_attempts a where a.user_id=p_user and a.exercise_id=p_exercise and a.is_correct) into passed_before;
 if passed_before then
  quota:=public.consume_quota(p_user,'exercises',1);
  if not coalesce((quota->>'allowed')::boolean,false) then return jsonb_build_object('result','limit');end if;
  v_category:='practice';
 else v_category:='lesson_check';
 end if;
 v_correct:=p_answer=(case when e.kind='order_steps' then e.correct_sequence else e.correct_answer end);
 if e.kind='order_steps' and e.correct_sequence is null then raise exception 'SOLUTION_NOT_FOUND';end if;
 insert into public.exercise_attempts(user_id,exercise_id,answer,is_correct,category)
 values(p_user,p_exercise,p_answer,v_correct,v_category);
 -- Quota and attempt are written in the SAME transaction; a failed insert rolls back the quota.
 return jsonb_build_object('result',case when v_correct then 'correct' else 'incorrect' end,'category',v_category,'replay',false);
end $function$

;

CREATE OR REPLACE FUNCTION public.finish_exam_sitting(p_user uuid, p_sitting uuid, p_score integer, p_passed boolean, p_answers jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s public.exam_sittings; a bigint; q jsonb;
begin
 select * into s from public.exam_sittings where id=p_sitting and user_id=p_user for update;
 if not found then raise exception 'SITTING_UNAVAILABLE'; end if;
 if s.attempt_id is not null then return jsonb_build_object('status','replay','attempt_id',s.attempt_id); end if;
 if s.expires_at<now() then raise exception 'SITTING_EXPIRED'; end if;
 if p_score not between 0 and 100 or p_passed is null or jsonb_typeof(p_answers)<>'object' then raise exception 'INVALID_SCORE'; end if;
 q:=public.consume_quota(p_user,'exams',1);
 if not (q->>'allowed')::boolean then return jsonb_build_object('status','limit'); end if;
 insert into public.exam_attempts(user_id,exam_id,score,passed,answers) values(p_user,s.exam_id,p_score,p_passed,p_answers) returning id into a;
 update public.exam_sittings set attempt_id=a,submitted_at=now() where id=s.id;
 return jsonb_build_object('status','submitted','attempt_id',a);
end $function$

;

REVOKE ALL ON FUNCTION public.consume_quota(uuid,text,integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_verified_lesson(uuid,bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_graded_lesson_attempt(uuid,bigint,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_exam_sitting(uuid,uuid,integer,boolean,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_quota(uuid,text,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_verified_lesson(uuid,bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_graded_lesson_attempt(uuid,bigint,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_exam_sitting(uuid,uuid,integer,boolean,jsonb) TO service_role;
