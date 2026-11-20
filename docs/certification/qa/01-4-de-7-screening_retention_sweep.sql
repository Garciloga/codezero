-- PASO 1 · parte 4 de 7 · Pegar COMPLETO en el SQL Editor de garciloga-qa (NO codezero) y ejecutar.
-- Debe terminar sin error. Luego la parte 5.

-- Screening retention policy (owner decision 2026-11-20): personal data and evidence of a case whose
-- candidate declined or withdrew consent are redacted automatically 30 days later. Admins can still
-- redact earlier from the case screen. The daily cron (service role) deletes the returned files.
begin;

alter table public.screening_audit_events drop constraint if exists screening_audit_events_actor_kind_check;
alter table public.screening_audit_events add constraint screening_audit_events_actor_kind_check
 check (actor_kind in ('candidate','reviewer','system'));

-- Shared redaction core. Callers are responsible for authorization.
create or replace function codezero_private.screening_redact_core(p_case uuid,p_actor uuid,p_actor_kind text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.screening_cases; v_paths jsonb;
begin
 select * into c from public.screening_cases where id=p_case for update;
 if not found then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 if c.consent_state not in ('declined','withdrawn') or c.status<>'cancelled'
 then raise exception 'SCREENING_REDACTION_NOT_ALLOWED' using errcode='22023'; end if;
 select coalesce(jsonb_agg(f.object_path),'[]'::jsonb) into v_paths
  from public.screening_evidence_files f where f.case_id=p_case;
 if c.redacted_at is not null then return jsonb_build_object('alreadyRedacted',true,'objectPaths',v_paths); end if;
 update public.screening_evidence_files set redacted_at=now(),file_name='archivo-retirado' where case_id=p_case and redacted_at is null;
 update public.screening_checks set evidence_summary=null,evidence_source=null where case_id=p_case;
 update public.screening_audit_events set summary=null
  where case_id=p_case and event_kind in ('evidence_added','evidence_downloaded');
 update public.screening_cases set candidate_name='Datos retirados',candidate_email='retirado@redacted.invalid',
  redacted_at=now(),updated_at=now() where id=p_case;
 insert into public.screening_audit_events(organization_id,case_id,event_kind,actor_id,actor_kind)
 values(c.organization_id,c.id,'evidence_redacted',p_actor,p_actor_kind);
 return jsonb_build_object('alreadyRedacted',false,'objectPaths',v_paths);
end $$;
revoke all on function codezero_private.screening_redact_core(uuid,uuid,text) from public,anon,authenticated;

-- Admin path (same contract as 20261120090000, now delegating to the core).
create or replace function public.screening_case_redact(p_case uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_org uuid;
begin
 select organization_id into v_org from public.screening_cases where id=p_case;
 if v_org is null or not codezero_private.screening_is_admin(v_org)
 then raise exception 'SCREENING_FORBIDDEN' using errcode='42501'; end if;
 return codezero_private.screening_redact_core(p_case,auth.uid(),'reviewer');
end $$;

-- Retention sweep: service role only. Redacts up to p_limit due cases and returns their object
-- paths for the cron to delete, plus the paths of cases redacted in the last 7 days so a failed
-- storage deletion is retried automatically on the next runs (deleting a missing object is harmless).
create or replace function public.screening_retention_sweep(p_days integer default 30,p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; v_paths jsonb := '[]'::jsonb; v_cases int := 0; v_out jsonb;
begin
 if p_days is null or p_days < 1 or p_days > 3650 or p_limit is null or p_limit not between 1 and 500
 then raise exception 'SCREENING_RETENTION_BAD_INPUT' using errcode='22023'; end if;
 for r in select id from public.screening_cases
   where redacted_at is null and status='cancelled' and consent_state in ('declined','withdrawn')
     and coalesce(consent_withdrawn_at,updated_at) <= now()-make_interval(days=>p_days)
   order by updated_at limit p_limit for update skip locked
 loop
   v_out := codezero_private.screening_redact_core(r.id,null,'system');
   v_paths := v_paths || coalesce(v_out->'objectPaths','[]'::jsonb);
   v_cases := v_cases + 1;
 end loop;
 v_paths := v_paths || coalesce((select jsonb_agg(f.object_path) from public.screening_evidence_files f
   join public.screening_cases c on c.id=f.case_id
   where c.redacted_at > now()-interval '7 days' and not (v_paths ? f.object_path)),'[]'::jsonb);
 return jsonb_build_object('redactedCases',v_cases,'objectPaths',v_paths,'retentionDays',p_days);
end $$;
revoke all on function public.screening_retention_sweep(integer,integer) from public,anon,authenticated;
grant execute on function public.screening_retention_sweep(integer,integer) to service_role;
commit;
