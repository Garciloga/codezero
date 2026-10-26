-- Candidate only: exercised in disposable PostgreSQL (PGlite), NOT a production migration.
-- B2 option (a): a finished Detroid attempt becomes a learning_practice_submissions row for an
-- activity of learning_activity_catalog, so the EXISTING review_training_practice RPC, RLS, review
-- flows and readers produce the canonical learning_evidence_history row. No parallel evidence store.
-- Requires: role-training migrations and detroid_attempt_store.DRAFT.sql.
-- Unlike submit_training_practice, no 'self' or 'auto' history rows are written: Detroid has no
-- self-assessment and a decision path must never become evidence before human review.

-- content_key = caseId so the review RPC writes independent_key = caseId (replays add no coverage).
insert into public.learning_activity_catalog(content_key,route_key,title,kind,competencies,version,active) values
 ('detroid:account-in-risk','customer_success','Detroid · Una cuenta en riesgo','deliverable',array['diagnosis','communication','planning'],'detroid-account-in-risk-r1',true),
 ('detroid:renewal-scope','customer_success','Detroid · Una renovación con baja adopción','deliverable',array['planning','communication','negotiation'],'detroid-renewal-scope-r1',true)
on conflict(content_key) do nothing;

-- One submission per attempt revision; the same candidate retried returns the same row.
-- answers stays a JSON array like every other submission, so existing readers keep working.
create unique index learning_practice_detroid_attempt on public.learning_practice_submissions((answers->0->>'detroid_candidate')) where jsonb_typeof(answers)='array' and answers->0 ? 'detroid_candidate';

create function public.submit_detroid_review(p_actor uuid,p_request uuid,p_candidate jsonb,p_draft text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare t codezero_private.detroid_attempts; a public.learning_activity_catalog; old public.learning_practice_submissions; k text;
begin
 perform 1 from public.profiles where id=p_actor and status='active' for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if p_request is null or p_candidate is null or jsonb_typeof(p_candidate)<>'object' or jsonb_typeof(p_candidate->'decisions')<>'array'
  or p_draft is null or length(trim(p_draft))<120 or length(p_draft)>24000 then raise exception 'INVALID_SUBMISSION';end if;
 k=p_candidate->>'key';
 -- The attempt must belong to the actor, be personal (corporate contexts fail closed until policy exists)
 -- and still be at the exact revision the trusted server replayed as finished.
 select * into t from codezero_private.detroid_attempts where id=p_candidate->>'attemptId' and owner_id=p_actor for share;
 if not found or p_candidate->>'subjectUserId' is distinct from p_actor::text or p_candidate->'organizationId'<>'null'::jsonb then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if k is distinct from 'detroid:'||t.id||':r'||t.revision or (p_candidate->>'attemptRevision')::bigint<>t.revision
  or p_candidate->>'scenarioId'<>t.scenario_id or (p_candidate->>'scenarioVersion')::int<>t.scenario_version
  or jsonb_array_length(p_candidate->'decisions')<>jsonb_array_length(t.commands) then raise exception 'STALE_CANDIDATE';end if;
 select * into a from public.learning_activity_catalog where content_key=p_candidate->>'caseId' and version=p_candidate->>'rubricVersion' and active and content_key like 'detroid:%';
 if not found then raise exception 'INVALID_ACTIVITY';end if;
 if p_candidate->>'assistance' not in ('guided','independent') then raise exception 'INVALID_SUBMISSION';end if;
 perform pg_advisory_xact_lock(hashtextextended(k,0));
 select * into old from public.learning_practice_submissions where jsonb_typeof(answers)='array' and answers->0 ? 'detroid_candidate' and answers->0->>'detroid_candidate'=k;
 if found then
  if old.user_id<>p_actor or old.draft<>p_draft then raise exception 'REQUEST_CONFLICT';end if;
  return old.id;
 end if;
 insert into public.learning_practice_submissions(id,user_id,organization_id,activity_id,draft,self_scores,assistance,answers)
 values(p_request,p_actor,null,a.id,p_draft,'{}'::jsonb,p_candidate->>'assistance',jsonb_build_array(jsonb_build_object('detroid_candidate',k,'candidate',p_candidate)));
 return p_request;
end $$;
revoke all on function public.submit_detroid_review(uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.submit_detroid_review(uuid,uuid,jsonb,text) to service_role;
-- Rollback: drop function public.submit_detroid_review(uuid,uuid,jsonb,text); drop index public.learning_practice_detroid_attempt;
-- delete catalog rows only if no submission references them (history is never rewritten).
