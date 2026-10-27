-- REVIEW ONLY. QA already has the attempt/evidence/index migrations dated
-- 20261026204828 / 20261026212756 / 20261026215000. DO NOT replay those drafts.
-- No installation authorized. Reconcile function definitions and Auth schema
-- again immediately before installation. This adds no tables or client grants.
begin;

-- The sole definer capability is checking/locking a concrete Auth session.
-- It returns no Auth data and cannot execute caller-provided SQL.
create function codezero_private.require_detroid_session(p_actor uuid,p_session uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from auth.sessions where id=p_session and user_id=p_actor
  and (not_after is null or not_after>statement_timestamp()) for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 perform 1 from auth.users where id=p_actor and deleted_at is null
  and (banned_until is null or banned_until<=statement_timestamp()) for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 perform 1 from public.profiles where id=p_actor and status='active' for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
end;
$$;
revoke all on function codezero_private.require_detroid_session(uuid,uuid) from public,anon,authenticated;
grant execute on function codezero_private.require_detroid_session(uuid,uuid) to service_role;

-- Invoker retains the existing service-only ACL/ownership checks. Session locks
-- last until the operation commits: a completed revocation precedes and denies
-- every subsequent operation, including retries and list/feedback reads.
create function public.detroid_session_dispatch(p_actor uuid,p_session uuid,p_operation text,p_args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare pair jsonb;
begin
 perform codezero_private.require_detroid_session(p_actor,p_session);
 if jsonb_typeof(p_args) is distinct from 'object'
  or p_args->>'p_actor' is distinct from p_actor::text then
  raise exception 'FORBIDDEN' using errcode='42501';
 end if;
 case p_operation
 when 'detroid_attempt_store' then
  return public.detroid_attempt_store(p_actor,p_args->>'p_action',p_args->>'p_id',(p_args->>'p_expected')::bigint,p_args->'p_attempt');
 when 'list_detroid_attempts' then
  return public.list_detroid_attempts(p_actor,(p_args->>'p_before_at')::timestamptz,p_args->>'p_before_id');
 when 'submit_detroid_case_evidence' then
  return public.submit_detroid_case_evidence(p_actor,p_args->>'p_attempt',(p_args->>'p_expected')::bigint,
   (p_args->>'p_request')::uuid,p_args->>'p_draft',p_args->>'p_assistance');
 when 'read_detroid_case_evidence' then
  return public.read_detroid_case_evidence(p_actor,p_args->>'p_attempt');
 when 'read_detroid_case_feedback' then
  return public.read_detroid_case_feedback(p_actor,p_args->>'p_attempt',(p_args->>'p_before_at')::timestamptz,(p_args->>'p_before_id')::uuid);
 when 'read_detroid_academic_lifecycle' then
  return public.read_detroid_academic_lifecycle(p_actor,p_args->>'p_attempt');
 when 'review_detroid_case_evidence' then
  return public.review_detroid_case_evidence(p_actor,(p_args->>'p_request')::uuid,(p_args->>'p_submission')::uuid,(p_args->>'p_expected')::uuid,
   p_args->'p_scores',p_args->>'p_feedback',array(select jsonb_array_elements_text(p_args->'p_errors')),p_args->>'p_assistance');
 when 'read_detroid_comparison_pair' then
  -- One snapshot, deterministic row lock order. No metrics accepted from caller.
  select jsonb_agg(jsonb_build_object('id',a.id,'ownerId',a.owner_id,'organizationId',null,
   'scenarioId',a.scenario_id,'scenarioVersion',a.scenario_version,'company',a.company,
   'revision',a.revision,'commands',a.commands) order by a.id) into pair
  from (select * from codezero_private.detroid_attempts
   where owner_id=p_actor and id in (p_args->>'p_left',p_args->>'p_right')
   order by id for share) a;
  if coalesce(jsonb_array_length(pair),0)<>2 then raise exception 'NOT_FOUND';end if;
  return pair;
 else raise exception 'FORBIDDEN' using errcode='42501';
 end case;
end;
$$;
revoke all on function public.detroid_session_dispatch(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.detroid_session_dispatch(uuid,uuid,text,jsonb) to service_role;
commit;
