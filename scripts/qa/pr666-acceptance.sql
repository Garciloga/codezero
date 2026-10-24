-- Run only on garciloga-qa (lfbviwinvgcydgcpfezp). Existing QA identities only.
-- All test writes roll back inside an exception subtransaction. No email calls.
-- Temporary function lives only in this database session; no fixture identities/passwords.
create or replace function pg_temp.pr666_acceptance() returns jsonb
language plpgsql security invoker as $test$
declare
 a uuid; b uuid; owner_a uuid; learner_a uuid; owner_b uuid; learner_b uuid;
 c uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); draft_v uuid:=gen_random_uuid();
 p uuid; p_b uuid; assignment uuid; w uuid:=gen_random_uuid();
 n integer; rejected boolean; checks jsonb:='[]';
 content jsonb:='{"title":"PR666 QA rollback course","summary":"Synthetic content for reversible QA verification.","audience":"QA only","modules":[{"title":"Module","lessons":[{"title":"First step","body":"Read this synthetic content only during the test.","minutes":5},{"title":"Second step","body":"Continue the synthetic acceptance test.","minutes":5}]}]}';
begin
 select id into a from public.organizations where name='QA E2E Empresa A 20261018' and active;
 select id into b from public.organizations where name='QA E2E Empresa B 20261018' and active;
 select user_id into owner_a from public.organization_memberships where organization_id=a and role='owner' and active limit 1;
 select user_id into learner_a from public.organization_memberships where organization_id=a and role='learner' and active limit 1;
 select user_id into owner_b from public.organization_memberships where organization_id=b and role='owner' and active limit 1;
 select user_id into learner_b from public.organization_memberships where organization_id=b and role='learner' and active limit 1;
 if a is null or b is null or owner_a is null or learner_a is null or owner_b is null or learner_b is null then raise exception 'QA_FIXTURE_MISSING'; end if;
 begin
  insert into public.course_drafts(id,slug,created_by) values(c,'pr666-qa-'||replace(c::text,'-',''),owner_a);
  insert into public.course_draft_versions(id,course_id,version,content,content_hash,author_id,state)
   values(v,c,1,content,repeat('a',64),owner_a,'published'),(draft_v,c,2,content,repeat('b',64),owner_a,'draft');
  execute 'set local role service_role';
  perform public.mark_course_lesson_read(learner_a,v,0,0);
  perform public.mark_course_lesson_read(learner_a,v,0,0);
  select count(*) into n from public.course_lesson_reads where user_id=learner_a and version_id=v;
  if n<>1 then raise exception 'READ_IDEMPOTENCY'; end if;
  checks:=checks||'"course read idempotency"'::jsonb;
  rejected:=false;
  begin perform public.mark_course_lesson_read(learner_a,draft_v,0,0);exception when others then if sqlerrm='COURSE_UNAVAILABLE' then rejected:=true;else raise;end if;end;
  if not rejected then raise exception 'DRAFT_READ_ALLOWED';end if;checks:=checks||'"draft read denied"'::jsonb;
  rejected:=false;
  begin perform public.mark_course_lesson_read(learner_a,v,0,99);exception when others then if sqlerrm='LESSON_NOT_FOUND' then rejected:=true;else raise;end if;end;
  if not rejected then raise exception 'MISSING_LESSON_ALLOWED';end if;checks:=checks||'"missing lesson denied"'::jsonb;
  n:=public.assign_published_course(a,owner_a,c,array[learner_a],null,'diagnosis','focused',current_date+7);
  if n<>1 then raise exception 'ASSIGNMENT_FAILED';end if;checks:=checks||'"owner assigns own learner"'::jsonb;
  perform public.assign_published_course(a,owner_a,c,array[learner_a],null,'diagnosis','focused',current_date+14);
  select count(*) into n from public.organization_course_assignments where course_id=c and user_id=learner_a;
  if n<>1 then raise exception 'ASSIGN_DUPLICATED';end if;
  if not exists(select 1 from public.organization_course_assignments where course_id=c and (due_at at time zone 'America/Mexico_City')::date=current_date+7) then raise exception 'ASSIGN_DUE_CHANGED';end if;
  checks:=checks||'"assignment idempotent and earliest due date retained"'::jsonb;
  rejected:=false;
  begin perform public.assign_published_course(a,owner_a,c,array[learner_b],null,'diagnosis','focused',current_date+7);exception when others then if sqlerrm='FORBIDDEN_TARGET' then rejected:=true;else raise;end if;end;
  if not rejected then raise exception 'CROSS_ORG_ASSIGN_ALLOWED';end if;checks:=checks||'"cross-organization assignment denied"'::jsonb;
  p:=public.save_company_playbook(a,owner_a,null,content);
  p_b:=public.save_company_playbook(b,owner_b,null,content);
  perform public.transition_company_playbook(a,owner_a,p,'publish');
  perform public.transition_company_playbook(b,owner_b,p_b,'publish');
  perform public.mark_playbook_step_read(a,learner_a,p,0,0);
  checks:=checks||'"playbook create publish read"'::jsonb;
  rejected:=false;
  begin perform public.save_company_playbook(a,learner_a,null,content);exception when others then if sqlerrm='FORBIDDEN' then rejected:=true;else raise;end if;end;
  if not rejected then raise exception 'LEARNER_PLAYBOOK_EDIT_ALLOWED';end if;checks:=checks||'"learner cannot edit playbooks"'::jsonb;
  rejected:=false;
  begin perform public.mark_playbook_step_read(a,learner_b,p,0,0);exception when others then if sqlerrm='FORBIDDEN' then rejected:=true;else raise;end if;end;
  if not rejected then raise exception 'CROSS_ORG_PLAYBOOK_READ_ALLOWED';end if;checks:=checks||'"cross-organization playbook read denied"'::jsonb;
  perform public.set_weekly_league(a,owner_a,true);
  select count(*) into n from public.weekly_league(a,learner_a,now()-interval '7 days');
  checks:=checks||'"league enabled by owner and queried by member"'::jsonb;
  rejected:=false;
  begin perform public.set_weekly_league(a,learner_a,false);exception when others then if sqlerrm='FORBIDDEN' then rejected:=true;else raise;end if;end;
  if not rejected then raise exception 'LEARNER_LEAGUE_TOGGLE_ALLOWED';end if;checks:=checks||'"learner cannot toggle league"'::jsonb;
  rejected:=false;
  begin perform public.weekly_league(a,learner_b,now()-interval '7 days');exception when others then if sqlerrm='FORBIDDEN' then rejected:=true;else raise;end if;end;
  if not rejected then raise exception 'CROSS_ORG_LEAGUE_ALLOWED';end if;checks:=checks||'"cross-organization league denied"'::jsonb;
  insert into public.workshops(id,slug,title,description,exercise,starts_at,duration_minutes,capacity,meeting_url,facilitator_id,created_by,state)
   values(w,'pr666-qa-'||replace(w::text,'-',''),'PR666 QA workshop','Synthetic description for rollback QA only.','Synthetic exercise for rollback QA only.',now()+interval '2 hours',60,1,'https://example.test/private-session',owner_a,owner_a,'published');
  perform public.workshop_register(learner_a,w,false);
  checks:=checks||'"workshop registration"'::jsonb;
  rejected:=false;
  begin perform public.workshop_register(learner_b,w,false);exception when others then if sqlerrm='FULL' then rejected:=true;else raise;end if;end;
  if not rejected then raise exception 'CAPACITY_IGNORED';end if;checks:=checks||'"workshop capacity enforced"'::jsonb;
  execute 'reset role';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',learner_a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_a,'role','authenticated')::text,true);
  select count(*) into n from public.course_lesson_reads where version_id=v;
  if n<>1 then raise exception 'OWN_READ_NOT_VISIBLE';end if;checks:=checks||'"RLS own course read visible"'::jsonb;
  select count(*) into n from public.organization_course_assignments where course_id=c;
  if n<>1 then raise exception 'OWN_ASSIGNMENT_NOT_VISIBLE';end if;checks:=checks||'"RLS own assignment visible"'::jsonb;
  select count(*) into n from public.organization_playbooks where id in(p,p_b);
  if n<>1 then raise exception 'PLAYBOOK_TENANT_LEAK';end if;checks:=checks||'"RLS other organization playbook hidden"'::jsonb;
  rejected:=false;
  begin perform meeting_url from public.workshops where id=w;exception when insufficient_privilege then rejected:=true;end;
  if not rejected then raise exception 'MEETING_URL_EXPOSED';end if;checks:=checks||'"private workshop link column denied"'::jsonb;
  rejected:=false;
  begin perform public.mark_course_lesson_read(learner_a,v,0,1);exception when insufficient_privilege then rejected:=true;end;
  if not rejected then raise exception 'CLIENT_SERVER_RPC_ALLOWED';end if;checks:=checks||'"authenticated cannot call server RPC"'::jsonb;
  perform set_config('request.jwt.claim.sub',learner_b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',learner_b,'role','authenticated')::text,true);
  select count(*) into n from public.course_lesson_reads where version_id=v;
  if n<>0 then raise exception 'READ_RLS_LEAK';end if;checks:=checks||'"RLS other learner read hidden"'::jsonb;
  select count(*) into n from public.organization_course_assignments where course_id=c;
  if n<>0 then raise exception 'ASSIGN_RLS_LEAK';end if;checks:=checks||'"RLS other learner assignment hidden"'::jsonb;
  execute 'reset role';
  execute 'set local role anon';
  rejected:=false;
  begin perform * from public.organization_course_assignments;exception when insufficient_privilege then rejected:=true;end;
  if not rejected then raise exception 'ANON_ASSIGNMENTS_ALLOWED';end if;checks:=checks||'"anonymous assignments denied"'::jsonb;
  execute 'reset role';
  raise exception 'PR666_ROLLBACK';
 exception when others then
  if sqlerrm<>'PR666_ROLLBACK' then raise;end if;
 end;
 if exists(select 1 from public.course_drafts where id=c) or exists(select 1 from public.workshops where id=w) or exists(select 1 from public.organization_playbooks where id in(p,p_b)) then raise exception 'QA_FIXTURE_NOT_ROLLED_BACK';end if;
 checks:=checks||'"all synthetic rows rolled back"'::jsonb;
 return jsonb_build_object('project','garciloga-qa','scope','PostgreSQL RPC and RLS under existing QA identities; not browser Auth','passed',jsonb_array_length(checks),'checks',checks);
end $test$;
select pg_temp.pr666_acceptance() as result;
