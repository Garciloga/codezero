-- REVIEW ONLY. QA metadata checked: no direct Detroid review request ledger.
-- Requires existing academic/Detroid tables. No remote installation authorized.
begin;
create table codezero_private.detroid_review_requests (
 request_id uuid primary key,
 actor_id uuid not null references public.profiles(id),
 submission_id uuid not null references codezero_private.detroid_academic_submissions(submission_id),
 expected_review_id uuid references public.learning_evidence_history(id),
 review_id uuid not null unique references public.learning_evidence_history(id),
 payload_digest bytea not null check(octet_length(payload_digest)=32),
 created_at timestamptz not null default clock_timestamp()
);
create index detroid_review_requests_submission on codezero_private.detroid_review_requests(submission_id);
alter table codezero_private.detroid_review_requests enable row level security;
revoke all on codezero_private.detroid_review_requests from public,anon,authenticated;
grant select,insert on codezero_private.detroid_review_requests to service_role;

-- Only timestamps of NEW personal Detroid human reviews are normalized. Preserve
-- existing history and the meaning of reevaluation_of (academic reassessment).
-- The submission lock serializes both legacy and new direct reviewers.
create function codezero_private.detroid_review_timestamp()
returns trigger language plpgsql security invoker set search_path='' as $$
declare latest timestamptz;
begin
 if new.review_source not in ('admin','manager') or new.organization_id is not null then return new;end if;
 if not exists(select 1 from codezero_private.detroid_academic_submissions l
  where l.submission_id=new.submission_id and l.owner_id=new.user_id and l.activity_key=new.activity_key) then return new;end if;
 perform 1 from public.learning_practice_submissions where id=new.submission_id for update;
 select max(observed_at) into latest from public.learning_evidence_history where submission_id=new.submission_id;
 new.observed_at=greatest(clock_timestamp(),latest+interval '1 microsecond');
 return new;
end;
$$;
revoke all on function codezero_private.detroid_review_timestamp() from public,anon,authenticated;
grant execute on function codezero_private.detroid_review_timestamp() to service_role;
create trigger detroid_review_timestamp before insert on public.learning_evidence_history
 for each row execute function codezero_private.detroid_review_timestamp();

create function public.review_detroid_case_evidence(p_actor uuid,p_request uuid,p_submission uuid,p_expected uuid,
 p_scores jsonb,p_feedback text,p_errors text[],p_assistance text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare source codezero_private.detroid_academic_submissions%rowtype;
 saved codezero_private.detroid_review_requests%rowtype;
 digest bytea; result uuid;
begin
 -- Reauthorize BEFORE looking up an idempotent receipt, including role removal.
 perform 1 from public.profiles where id=p_actor and status='active' and role in ('owner','admin') for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into source from codezero_private.detroid_academic_submissions where submission_id=p_submission;
 if not found then raise exception 'NOT_FOUND';end if;
 if source.owner_id=p_actor then raise exception 'FORBIDDEN' using errcode='42501';end if;
 perform 1 from public.profiles where id=source.owner_id and status='active' for share;
 if not found then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if p_request is null or p_scores is null or p_feedback is null or p_errors is null
  or p_assistance is null or p_assistance not in ('guided','independent') then raise exception 'INVALID_REVIEW';end if;
 -- Only personal direct Detroid deliverables. Corporate/project flow stays in
 -- its existing authority; it cannot be opted out by passing stage=null.
 perform 1 from public.learning_practice_submissions where id=p_submission and user_id=source.owner_id and organization_id is null for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if exists(select 1 from public.learning_project_review_runs where submission_id=p_submission) then raise exception 'FLOW_REVIEW_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended('detroid-review:'||p_request::text,0));
 digest=sha256(convert_to(jsonb_build_object('actor',p_actor,'submission',p_submission,'expected',p_expected,
  'scores',p_scores,'feedback',p_feedback,'errors',p_errors,'assistance',p_assistance)::text,'UTF8'));
 select * into saved from codezero_private.detroid_review_requests where request_id=p_request;
 if found then
  if saved.actor_id is distinct from p_actor or saved.submission_id is distinct from p_submission
   or saved.payload_digest is distinct from digest then raise exception 'REQUEST_CONFLICT';end if;
  result=saved.review_id;
 else
  result=public.review_training_practice(p_actor,p_submission,p_scores,p_feedback,p_errors,p_expected,p_assistance,null,'approve');
  insert into codezero_private.detroid_review_requests(request_id,actor_id,submission_id,expected_review_id,review_id,payload_digest)
  values(p_request,p_actor,p_submission,p_expected,result,digest);
 end if;
 return jsonb_build_object('requestId',p_request,'submissionId',p_submission,'reviewId',result,'supersedesReviewId',p_expected);
end;
$$;
revoke all on function public.review_detroid_case_evidence(uuid,uuid,uuid,uuid,jsonb,text,text[],text) from public,anon,authenticated;
grant execute on function public.review_detroid_case_evidence(uuid,uuid,uuid,uuid,jsonb,text,text[],text) to service_role;
commit;
