set local lock_timeout='5s';
-- Read-only participant feedback from the existing append-only academic history.
-- A stable (timestamp, UUID) cursor preserves ties and microseconds; ten rows/page.
create function public.read_detroid_case_feedback(p_actor uuid,p_attempt text,p_before_at timestamptz default null,p_before_id uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare link codezero_private.detroid_academic_submissions%rowtype; entries jsonb; more boolean;
begin
 perform 1 from public.profiles where id=p_actor and status='active';
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 perform 1 from codezero_private.detroid_attempts where id=p_attempt and owner_id=p_actor for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if (p_before_at is null) <> (p_before_id is null) or (p_before_at is not null and not isfinite(p_before_at)) then raise exception 'INVALID_FEEDBACK_CURSOR';end if;
 select * into link from codezero_private.detroid_academic_submissions where attempt_id=p_attempt and owner_id=p_actor;
 if not found then return null;end if;
 with page as (
  select id,observed_at,review_source,feedback,assistance,critical_errors,rubric_version
  from public.learning_evidence_history
  where submission_id=link.submission_id and user_id=p_actor and organization_id is null
   and activity_key=link.activity_key and review_source in ('manager','admin')
   and (p_before_at is null or (observed_at,id)<(p_before_at,p_before_id))
  order by observed_at desc,id desc limit 11
 ), numbered as (select *,row_number() over(order by observed_at desc,id desc) n from page)
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'reviewedAt',to_char(observed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'source',review_source,'feedback',feedback,'assistance',assistance,'criticalErrors',critical_errors,'rubricVersion',rubric_version)
  order by observed_at desc,id desc) filter(where n<=10),'[]'::jsonb),coalesce(bool_or(n>10),false)
 into entries,more from numbered;
 return jsonb_build_object('submissionId',link.submission_id,'attemptId',link.attempt_id,'sourceRevision',link.source_revision,
  'reviews',entries,'nextCursor',case when more then (entries->9->>'reviewedAt')||'~'||(entries->9->>'id') else null end);
end;
$$;
revoke all on function public.read_detroid_case_feedback(uuid,text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.read_detroid_case_feedback(uuid,text,timestamptz,uuid) to service_role;
