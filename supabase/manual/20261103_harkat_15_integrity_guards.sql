-- Harkat 15 · DB guards for concurrent calendars, consent and observed posthire checkpoints.
begin;
create or replace function public.talent_employer_session_nonoverlap()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if new.scheduled_at is not null and new.status in ('planned','in_progress') then
  -- The owner coordinates interviews across all customers: global owner calendar.
  perform pg_advisory_xact_lock(732819);
  if exists(
   select 1 from public.talent_employer_case_sessions s
   where s.id<>new.id
    and s.scheduled_at is not null
    and s.status in ('planned','in_progress')
    and s.scheduled_at<new.scheduled_at+(new.duration_minutes*interval '1 minute')
    and new.scheduled_at<s.scheduled_at+(s.duration_minutes*interval '1 minute')
  ) then
   raise exception 'TALENT_SESSION_CONFLICT' using errcode='23514';
  end if;
 end if;
 return new;
end; $$;
drop trigger if exists talent_employer_session_nonoverlap_trg on public.talent_employer_case_sessions;
create trigger talent_employer_session_nonoverlap_trg
 before insert or update of scheduled_at,status,duration_minutes
 on public.talent_employer_case_sessions for each row
 execute function public.talent_employer_session_nonoverlap();

create or replace function public.talent_employer_scorecard_active_consent()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare link_data record; person_data record;
begin
 select l.candidate_id,l.consent_status,l.revoked_at,l.consented_at
 into link_data
 from public.talent_employer_candidate_links l
 join public.talent_employer_case_sessions s on s.link_id=l.id
 where s.id=new.session_id and s.request_id=new.request_id and l.request_id=new.request_id
 for share of l;
 if not found or link_data.consent_status is distinct from 'accepted'
   or link_data.consented_at is null or link_data.revoked_at is not null then
  raise exception 'TALENT_SCORECARD_CONSENT_REQUIRED' using errcode='23514';
 end if;
 select status,consents into person_data
 from public.talent_network_candidates where id=link_data.candidate_id for share;
 if not found or person_data.status='suppressed' or not exists(
  select 1 from jsonb_array_elements(coalesce(person_data.consents,'[]'::jsonb)) as c(item)
  where item->>'purpose'='talent_pool' and item->>'withdrawn_at' is null
    and (item->>'granted_at')::timestamptz<=now() and (item->>'expires_at')::timestamptz>now()
 ) then raise exception 'TALENT_SCORECARD_POOL_CONSENT_REQUIRED' using errcode='23514';
 end if;
 return new;
end; $$;
drop trigger if exists talent_employer_scorecard_active_consent_trg on public.talent_employer_session_scorecards;
create trigger talent_employer_scorecard_active_consent_trg
 before insert on public.talent_employer_session_scorecards
 for each row execute function public.talent_employer_scorecard_active_consent();

create or replace function public.talent_employer_posthire_actual_date()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare started date;
begin
 select start_date into started from public.talent_employer_hires
 where id=new.hire_id and request_id=new.request_id for share;
 if not found or started is null or new.observed_on<started+new.checkpoint
   or new.observed_on>current_date then
  raise exception 'TALENT_POSTHIRE_OBSERVED_DATE_INVALID' using errcode='23514';
 end if;
 return new;
end; $$;
drop trigger if exists talent_employer_posthire_actual_date_trg on public.talent_employer_posthire_reviews;
create trigger talent_employer_posthire_actual_date_trg
 before insert on public.talent_employer_posthire_reviews
 for each row execute function public.talent_employer_posthire_actual_date();

revoke all on function public.talent_employer_session_nonoverlap(),
 public.talent_employer_scorecard_active_consent(),
 public.talent_employer_posthire_actual_date() from public,anon,authenticated;
grant execute on function public.talent_employer_session_nonoverlap(),
 public.talent_employer_scorecard_active_consent(),
 public.talent_employer_posthire_actual_date() to service_role;
commit;