-- Talent employer-first: native assessment and simulated decisions in private case.
-- Requires employer_case_sessions.sql and employer_evidence_bridge.sql.
-- Only owner server-side routes can write; anon/authenticated cannot access case artifacts.
begin;
alter table public.talent_employer_case_sessions
 add column if not exists native_engine text check (native_engine in ('talent05','talent06')),
 add column if not exists native_payload jsonb,
 add column if not exists native_digest text check (native_digest is null or native_digest ~ '^[0-9a-f]{64}$'),
 add column if not exists native_progress jsonb,
 add column if not exists native_revision integer not null default 0 check (native_revision between 0 and 1000);
alter table public.talent_employer_case_sessions
 drop constraint if exists talent_employer_native_result_complete;
alter table public.talent_employer_case_sessions add constraint talent_employer_native_result_complete check (
 (native_engine is null and native_payload is null and native_digest is null)
 or (native_engine is not null and status='completed' and native_payload is not null and native_digest is not null and evidence_id is not null)
);

alter table public.talent_employer_case_evidence drop constraint if exists talent_employer_evidence_source_shape;
alter table public.talent_employer_case_evidence drop constraint if exists talent_employer_evidence_kind_source;
alter table public.talent_employer_case_evidence drop constraint if exists talent_employer_case_evidence_source_check;
alter table public.talent_employer_case_evidence add constraint talent_employer_case_evidence_source_check
check(source in ('manual','talent05','talent06','talent_interview','case_talent05','case_talent06'));
alter table public.talent_employer_case_evidence add constraint talent_employer_evidence_source_shape
check(
 (source='manual' and source_id is null and native_application_id is null)
 or (source in ('case_talent05','case_talent06') and source_id is not null and native_application_id is null)
 or (source in ('talent05','talent06','talent_interview') and source_id is not null and native_application_id is not null)
);
alter table public.talent_employer_case_evidence add constraint talent_employer_evidence_kind_source
check((source='talent05' and kind='assessment') or
 (source='talent06' and kind='roleplay') or
 (source='talent_interview' and kind='interview') or
 (source='case_talent05' and kind='assessment') or
 (source='case_talent06' and kind='roleplay') or source='manual');

create or replace function public.talent_employer_finish_native_session(
 p_session uuid,p_actor uuid,p_score integer,p_summary text,p_notes text,
 p_engine text,p_payload jsonb,p_digest text
) returns uuid language plpgsql security invoker set search_path=public as $$
declare s public.talent_employer_case_sessions%rowtype; evidence_id uuid;
begin
 select * into s from public.talent_employer_case_sessions where id=p_session for update;
 if not found or s.status<>'in_progress' or s.native_engine is not null then
  raise exception 'TALENT_NATIVE_SESSION_INVALID'; end if;
 if p_engine not in ('talent05','talent06') or
  (p_engine='talent05' and s.kind<>'assessment') or
  (p_engine='talent06' and s.kind<>'roleplay') or
  p_payload is null or jsonb_typeof(p_payload)<>'object' or
  length(p_payload::text)>250000 or
  p_payload->>'engine' is distinct from p_engine or
  p_payload->>'schema' is distinct from 'talent-employer-case-native.v1' or
  p_digest !~ '^[0-9a-f]{64}$' then
  raise exception 'TALENT_NATIVE_RESULT_INVALID'; end if;
 evidence_id:=public.talent_employer_finish_case_session(p_session,p_actor,p_score,p_summary,p_notes);
 update public.talent_employer_case_sessions set
  native_engine=p_engine,native_payload=p_payload,native_digest=p_digest,updated_at=now()
 where id=p_session and status='completed';
 update public.talent_employer_case_evidence set
  source='case_'||p_engine,source_id=p_session,updated_at=now()
 where id=evidence_id and request_id=s.request_id and link_id=s.link_id
   and share_approved=false;
 if not found then raise exception 'TALENT_NATIVE_EVIDENCE_UPDATE_FAILED'; end if;
 return evidence_id;
end; $$;

revoke all on function public.talent_employer_finish_native_session(uuid,uuid,integer,text,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.talent_employer_finish_native_session(uuid,uuid,integer,text,text,text,jsonb,text) to service_role;
commit;
