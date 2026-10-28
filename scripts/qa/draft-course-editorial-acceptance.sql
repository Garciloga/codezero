begin;
set local lock_timeout='3s'; set local statement_timeout='30s';
do $accept$
declare
 owner_id uuid:=gen_random_uuid(); manager_id uuid:=gen_random_uuid(); learner_id uuid:=gen_random_uuid(); unassigned_id uuid:=gen_random_uuid(); foreign_owner uuid:=gen_random_uuid(); foreign_learner uuid:=gen_random_uuid();
 org_a uuid:=gen_random_uuid(); org_b uuid:=gen_random_uuid(); course_version text; first_unit text; second_unit text; first_practice text; second_practice text; assignment_id uuid; other_assignment uuid; p record; n integer; result text; answer text:=repeat('evidencia ',450); checks jsonb:='[]';
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
 select x,'authenticated','authenticated','editorial-validation-'||x||'@example.invalid',now(),'{}','{}',now(),now() from unnest(array[owner_id,manager_id,learner_id,unassigned_id,foreign_owner,foreign_learner]) x;
 insert into public.profiles(id,email,full_name,status)
 select x,'editorial-validation-'||x||'@example.invalid','Fixture de validación editorial','active' from unnest(array[owner_id,manager_id,learner_id,unassigned_id,foreign_owner,foreign_learner]) x
 on conflict(id) do update set status='active';
 insert into public.organizations(id,name) values(org_a,'Fixture editorial A'),(org_b,'Fixture editorial B');
 insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
 values(org_a,'editorial-fixture-A',10,'enterprise',now()+interval '30 days',true,owner_id),(org_b,'editorial-fixture-B',10,'enterprise',now()+interval '30 days',true,foreign_owner);
 insert into public.organization_memberships(organization_id,user_id,display_name,role,active,reports_to)
 values(org_a,owner_id,'Owner QA','owner',true,null),(org_a,manager_id,'Manager QA','manager',true,null),(org_a,learner_id,'Learner QA','learner',true,manager_id),(org_a,unassigned_id,'Unassigned QA','learner',true,null),(org_b,foreign_owner,'External owner QA','owner',true,null),(org_b,foreign_learner,'External learner QA','learner',true,null);
 perform public.rebuild_organization_access(org_a);
 perform public.rebuild_organization_access(org_b);
 select version into strict course_version from public.draft_course_versions where course_key='ai_at_work' and version='2026-10-10 practical v2' and academic_review='approved_by_owner' and not published;
 select unit_id,practices->0->>'id' into first_unit,first_practice from public.draft_course_units where course_key='ai_at_work' and version=course_version order by level_number,position limit 1;
 select unit_id,practices->0->>'id' into second_unit,second_practice from public.draft_course_units where course_key='ai_at_work' and version=course_version order by level_number,position offset 1 limit 1;
 execute 'set local role service_role';
 perform public.assign_draft_learning_route(org_a,manager_id,learner_id,null,'ai_at_work','communication','base',current_date+30);
 perform public.assign_draft_learning_route(org_b,foreign_owner,foreign_learner,null,'ai_at_work','communication','base',current_date+30);
 select id into strict assignment_id from public.organization_course_assignment_drafts where organization_id=org_a and user_id=learner_id and course_key='ai_at_work';
 select id into strict other_assignment from public.organization_course_assignment_drafts where organization_id=org_b and user_id=foreign_learner and course_key='ai_at_work';
 checks:=checks||jsonb_build_array('manager assigns only within scope');
 begin perform public.submit_draft_course_practice(learner_id,assignment_id,first_practice,answer,'EDITORIAL-SYNTHETIC');
 raise exception 'UNPUBLISHED_ACCEPTED';
 exception when others then if sqlerrm<>'COURSE_NOT_PUBLISHED' then raise; end if; end;
 checks:=checks||jsonb_build_array('unpublished practice denied');
 perform public.publish_draft_course_version('ai_at_work',course_version);
 checks:=checks||jsonb_build_array('owner approval permits publication inside rolled-back transaction');
 begin perform public.submit_draft_course_practice(learner_id,assignment_id,second_practice,answer,'EDITORIAL-SYNTHETIC');
 raise exception 'PREREQUISITE_BYPASSED';
 exception when others then if sqlerrm<>'PREVIOUS_UNIT_REQUIRED' then raise; end if; end;
 checks:=checks||jsonb_build_array('skipped unit denied');
 begin perform public.submit_draft_course_practice(unassigned_id,assignment_id,first_practice,answer,'EDITORIAL-SYNTHETIC');
 raise exception 'FOREIGN_ASSIGNMENT_ACCEPTED';
 exception when others then if sqlerrm<>'ASSIGNMENT_UNAVAILABLE' then raise; end if; end;
 checks:=checks||jsonb_build_array('other learner cannot submit');
 for p in select x->>'id' id from public.draft_course_units u,jsonb_array_elements(u.practices) x where u.course_key='ai_at_work' and u.version=course_version and u.unit_id=first_unit loop
 perform public.submit_draft_course_practice(learner_id,assignment_id,p.id,answer,'EDITORIAL-SYNTHETIC');
 end loop;
 checks:=checks||jsonb_build_array('all five practices submitted');
 begin perform public.review_draft_course_unit(learner_id,assignment_id,first_unit,4,4,4,4,4,false,'Revisión sintética con evidencia verificable.');
 raise exception 'SELF_REVIEW_ACCEPTED';
 exception when others then if sqlerrm<>'INDEPENDENT_REVIEW_REQUIRED' then raise; end if; end;
 checks:=checks||jsonb_build_array('self review denied');
 begin perform public.review_draft_course_unit(foreign_owner,assignment_id,first_unit,4,4,4,4,4,false,'Revisión sintética con evidencia verificable.');
 raise exception 'CROSS_TENANT_REVIEW_ACCEPTED';
 exception when others then if sqlerrm<>'REVIEW_NOT_AUTHORIZED' then raise; end if; end;
 checks:=checks||jsonb_build_array('foreign company reviewer denied');
 result:=public.review_draft_course_unit(manager_id,assignment_id,first_unit,4,4,4,4,4,true,'Revisión sintética con error crítico documentado.');
 if result<>'needs_changes' then raise exception 'CRITICAL_ERROR_ACCEPTED'; end if;
 checks:=checks||jsonb_build_array('critical error requires changes');
 for p in select x->>'id' id from public.draft_course_units u,jsonb_array_elements(u.practices) x where u.course_key='ai_at_work' and u.version=course_version and u.unit_id=first_unit loop
 perform public.submit_draft_course_practice(learner_id,assignment_id,p.id,answer,'EDITORIAL-SYNTHETIC');
 end loop;
 result:=public.review_draft_course_unit(manager_id,assignment_id,first_unit,4,4,4,4,4,false,'Revisión humana sintética con evidencia verificable.');
 if result<>'approved' then raise exception 'VALID_REVIEW_NOT_APPROVED'; end if;
 perform public.submit_draft_course_practice(learner_id,assignment_id,second_practice,answer,'EDITORIAL-SYNTHETIC');
 checks:=checks||jsonb_build_array('resubmission and independent approval unlock next unit');
 execute 'reset role'; execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',learner_id::text,true);
 select count(*) into n from public.draft_course_units where course_key='ai_at_work' and version=course_version;
 if n<>15 then raise exception 'ASSIGNED_LEARNER_CONTENT_MISMATCH: %',n; end if;
 checks:=checks||jsonb_build_array('assigned authenticated learner sees 15 units');
 begin perform 1 from public.draft_course_unit_keys; raise exception 'ANSWER_KEYS_EXPOSED'; exception when insufficient_privilege then null; end;
 checks:=checks||jsonb_build_array('answer keys denied');
 begin perform public.submit_draft_course_practice(learner_id,assignment_id,second_practice,answer,'EDITORIAL-SYNTHETIC'); raise exception 'CLIENT_RPC_ACCEPTED'; exception when insufficient_privilege then null; end;
 checks:=checks||jsonb_build_array('direct client RPC denied');
 perform set_config('request.jwt.claim.sub',unassigned_id::text,true);
 if exists(select 1 from public.draft_course_units where course_key='ai_at_work' and version=course_version) then raise exception 'UNASSIGNED_CONTENT_EXPOSED'; end if;
 if exists(select 1 from public.organization_course_practice_drafts where organization_id=org_a) then raise exception 'OTHER_PRACTICES_EXPOSED'; end if;
 checks:=checks||jsonb_build_array('unassigned learner sees no content or submissions');
 perform set_config('request.jwt.claim.sub',foreign_learner::text,true);
 if exists(select 1 from public.organization_course_unit_reviews_drafts r join public.organization_course_assignment_drafts a on a.id=r.assignment_id where a.organization_id=org_a) then raise exception 'FOREIGN_REVIEWS_EXPOSED'; end if;
 checks:=checks||jsonb_build_array('cross company review isolation');
 execute 'reset role';
 perform set_config('codezero.editorial_acceptance',checks::text,true);
end $accept$;
select current_setting('codezero.editorial_acceptance')::jsonb checks;
rollback;
