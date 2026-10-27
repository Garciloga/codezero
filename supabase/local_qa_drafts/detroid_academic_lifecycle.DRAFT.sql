-- Additive review candidate only. Do not install without QA reconciliation and
-- explicit operational authorization. Existing academic migrations stay intact.
begin;
create function public.read_detroid_academic_lifecycle(p_actor uuid,p_attempt text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare source codezero_private.detroid_attempts%rowtype;
 link codezero_private.detroid_academic_submissions%rowtype;
 reviews bigint; linked boolean; latest jsonb;
begin
 perform 1 from public.profiles where id=p_actor and status='active' for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into source from codezero_private.detroid_attempts where id=p_attempt and owner_id=p_actor for share;
 if not found then raise exception 'NOT_FOUND';end if;
 -- Source links are append-only for service_role; do not require UPDATE merely
 -- to lock one. The attempt lock already serializes creation of this link.
 select * into link from codezero_private.detroid_academic_submissions where attempt_id=p_attempt and owner_id=p_actor;
 if not found then
  return jsonb_build_object('attemptId',source.id,'revision',source.revision,'submissionId',null,'sourceRevision',null,
   'delivery','not_submitted','review','not_requested','correction','none','validation','canonical_read_required','latestReview',null);
 end if;
 -- One statement/snapshot for summary and latest review. No scores, draft,
 -- feedback, reviewer identity or inferred competency result crosses this DTO.
 with history as (
  select h.* from public.learning_evidence_history h
  where h.submission_id=link.submission_id and h.user_id=p_actor and h.organization_id is null
   and h.activity_key=link.activity_key and h.review_source in ('admin','manager')
 ) select count(*),coalesce(bool_or(exists(select 1 from history prior where prior.id=h.reevaluation_of)),false),
  (jsonb_agg(jsonb_build_object('id',h.id,'reviewedAt',to_char(h.observed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
   'reevaluationOf',h.reevaluation_of,'rubricVersion',h.rubric_version) order by h.observed_at desc,h.id desc)->0)
 into reviews,linked,latest from history h;
 -- Legacy review RPC validates p_expected but does not persist it as a parent
 -- link. Multiple rows without that link cannot certify correction provenance.
 return jsonb_build_object('attemptId',source.id,'revision',source.revision,'submissionId',link.submission_id,'sourceRevision',link.source_revision,
  'delivery','submitted','review',case when reviews=0 then 'pending' else 'completed' end,
  'correction',case when linked then 'recorded' when reviews>1 then 'unknown' else 'none' end,
  'validation','canonical_read_required','latestReview',latest);
end;
$$;
revoke all on function public.read_detroid_academic_lifecycle(uuid,text) from public,anon,authenticated;
grant execute on function public.read_detroid_academic_lifecycle(uuid,text) to service_role;
commit;
