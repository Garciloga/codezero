-- garciloga-qa · learner journey with two synthetic accounts. Requires the QA parity
-- migrations in supabase/qa/migrations and the level 1 catalog copied from production.
-- Ends with RAISE EXCEPTION, so every write (attempts, quota, diplomas) rolls back.
-- RPCs run as service_role with a service_role JWT claim, as the Next.js admin client does.
do $qa$
declare
 r jsonb := '[]'::jsonb; a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
 n int; m int; k int; s text; rec record; sit uuid; ok boolean;
begin
 insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at)
 values (a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-learner-a@garciloga-qa.test',now(),now(),now()),
        (b,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-learner-b@garciloga-qa.test',now(),now(),now());

 -- QLRN-01 catalog visible to a free learner
 execute 'set local role authenticated'; perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 select count(*) into n from public.levels; select count(*) into m from public.lessons;
 execute 'set local role postgres';
 r := r || jsonb_build_object('id','QLRN-01','ok',n>=1 and m=8,'note',n||' nivel(es), '||m||' lecciones');

 -- QLRN-02 order, blocking and server-side grading
 execute 'set local role service_role'; perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 s := public.complete_verified_lesson(a,2)||','||public.complete_verified_lesson(a,1)||','||(public.submit_graded_lesson_attempt(a,1,'A')->>'result');
 begin perform public.submit_graded_lesson_attempt(a,1,'Z'); s:=s||',Z=aceptado'; exception when others then s:=s||',Z='||sqlerrm; end;
 r := r || jsonb_build_object('id','QLRN-02','ok',s='locked,blocked,incorrect,Z=INVALID_ANSWER','note',s);

 -- QLRN-03 complete level 1 for both learners
 for rec in select x.id,x.kind,s2.correct_answer,s2.correct_sequence from public.exercises x join public.exercise_solutions s2 on s2.exercise_id=x.id
            join public.lessons l on l.id=x.lesson_id where l.level_id=1 order by l.sort_order,x.sort_order loop
  perform public.submit_graded_lesson_attempt(a,rec.id,case when rec.kind='order_steps' then rec.correct_sequence else rec.correct_answer end);
  perform public.submit_graded_lesson_attempt(b,rec.id,case when rec.kind='order_steps' then rec.correct_sequence else rec.correct_answer end);
 end loop;
 n := 0;
 for rec in select id from public.lessons where level_id=1 order by sort_order,id loop
  if public.complete_verified_lesson(a,rec.id)='completed' then n:=n+1; end if;
  perform public.complete_verified_lesson(b,rec.id);
 end loop;
 execute 'set local role postgres';
 r := r || jsonb_build_object('id','QLRN-03','ok',n=8,'note',n||'/8 lecciones completadas');

 -- QLRN-04 exam submitted, replay, foreign sitting rejected
 sit := gen_random_uuid(); insert into public.exam_sittings(id,user_id,exam_id,variant) values (sit,a,1,'{}');
 execute 'set local role service_role'; perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 s := (public.finish_exam_sitting(a,sit,100,true,'{"1":"B"}')->>'status')||','||(public.finish_exam_sitting(a,sit,100,true,'{}')->>'status');
 begin perform public.finish_exam_sitting(b,sit,100,true,'{}'); s:=s||',ajena=aceptada'; exception when others then s:=s||',ajena='||sqlerrm; end;
 execute 'set local role postgres';
 r := r || jsonb_build_object('id','QLRN-04','ok',s='submitted,replay,ajena=SITTING_UNAVAILABLE','note',s);

 -- QLRN-04b free plan: one exam per month
 sit := gen_random_uuid(); insert into public.exam_sittings(id,user_id,exam_id,variant) values (sit,b,1,'{}');
 execute 'set local role service_role'; perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 s := public.finish_exam_sitting(b,sit,20,false,'{"1":"A"}')->>'status';
 execute 'set local role postgres';
 sit := gen_random_uuid(); insert into public.exam_sittings(id,user_id,exam_id,variant) values (sit,b,1,'{}');
 execute 'set local role service_role'; perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 s := s||','||(public.finish_exam_sitting(b,sit,100,true,'{}')->>'status');
 execute 'set local role postgres';
 r := r || jsonb_build_object('id','QLRN-04b','ok',s='submitted,limit','note',s);

 -- QLRN-05 isolation and server-only sittings
 execute 'set local role authenticated'; perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 select (select count(*) from public.lesson_progress where status='completed'),(select count(*) from public.exam_attempts where passed) into n,m;
 select (select count(*) from public.lesson_progress where user_id=b)+(select count(*) from public.exam_attempts where user_id=b) into k;
 begin perform 1 from public.exam_sittings limit 1; ok:=false; exception when others then ok:=true; end;
 execute 'set local role postgres';
 r := r || jsonb_build_object('id','QLRN-05','ok',n=8 and m=1 and k=0 and ok,'note','A: '||n||' lecciones, '||m||' aprobado; filas de B='||k||'; sittings cerrado='||ok);

 -- QLRN-06 block diploma (QA variant takes the level id)
 execute 'set local role service_role'; perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 select count(*) into n from public.issue_workspace_diploma(a,1::bigint);
 select count(*) into m from public.issue_workspace_diploma(a,1::bigint);
 begin perform public.issue_workspace_diploma(b,1::bigint); s:='B=emitido'; exception when others then s:='B='||sqlerrm; end;
 execute 'set local role postgres';
 select count(*) into k from public.issued_block_diplomas where user_id=a;
 r := r || jsonb_build_object('id','QLRN-06','ok',n=1 and m=1 and k=1 and s<>'B=emitido','note','filas A='||k||'; '||s);

 raise exception 'QA_RESULTS %', r;
end $qa$;
