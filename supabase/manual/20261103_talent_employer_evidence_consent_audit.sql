-- Granular Talent evidence consent must be audited, and withdrawal must invalidate prior publications.
begin;
alter table public.talent_employer_candidate_events
 drop constraint if exists talent_employer_candidate_events_action_check;
alter table public.talent_employer_candidate_events
 add constraint talent_employer_candidate_events_action_check
 check(action in ('invite','accept','decline','revoke','publish','unpublish','grant_evidence','revoke_evidence'));

create or replace function public.talent_employer_candidate_audit_trg()
returns trigger language plpgsql security invoker set search_path=public as $$
declare operation text;
begin
 if TG_OP='INSERT' then
   operation:='invite';
 elsif OLD.consent_status is distinct from NEW.consent_status then
   operation:=case NEW.consent_status
     when 'accepted' then 'accept'
     when 'declined' then 'decline'
     when 'revoked' then 'revoke' else null end;
 elsif OLD.published_at is distinct from NEW.published_at then
   operation:=case when NEW.published_at is null then 'unpublish' else 'publish' end;
 elsif OLD.evidence_sharing_granted_at is distinct from NEW.evidence_sharing_granted_at or
       OLD.evidence_sharing_revoked_at is distinct from NEW.evidence_sharing_revoked_at then
   operation:=case when NEW.evidence_sharing_granted_at is not null
      and NEW.evidence_sharing_revoked_at is null then 'grant_evidence' else 'revoke_evidence' end;
 end if;
 if operation is not null then
  insert into public.talent_employer_candidate_events(link_id,actor_id,action,policy_version)
  values(NEW.id,coalesce(NEW.changed_by,NEW.invited_by),operation,NEW.consent_policy_version);
 end if;
 return NEW;
end;
$$;

drop trigger if exists talent_employer_candidate_audit on public.talent_employer_candidate_links;
create trigger talent_employer_candidate_audit
after insert or update of consent_status,published_at,evidence_sharing_granted_at,evidence_sharing_revoked_at
on public.talent_employer_candidate_links
for each row execute function public.talent_employer_candidate_audit_trg();

create or replace function public.talent_employer_depublish_evidence_on_withdrawal()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if (NEW.consent_status<>'accepted' or NEW.published_at is null or
     NEW.evidence_sharing_granted_at is null or NEW.evidence_sharing_revoked_at is not null)
 and (OLD.consent_status is distinct from NEW.consent_status or
      OLD.published_at is distinct from NEW.published_at or
      OLD.evidence_sharing_granted_at is distinct from NEW.evidence_sharing_granted_at or
      OLD.evidence_sharing_revoked_at is distinct from NEW.evidence_sharing_revoked_at) then
  update public.talent_employer_case_evidence set
    share_approved=false,updated_at=now()
  where link_id=NEW.id and share_approved=true;
 end if;
 return NEW;
end;
$$;
drop trigger if exists talent_employer_depublish_evidence on public.talent_employer_candidate_links;
create trigger talent_employer_depublish_evidence
after update of consent_status,published_at,evidence_sharing_granted_at,evidence_sharing_revoked_at
on public.talent_employer_candidate_links
for each row execute function public.talent_employer_depublish_evidence_on_withdrawal();

revoke all on function public.talent_employer_candidate_audit_trg() from public,anon,authenticated;
revoke all on function public.talent_employer_depublish_evidence_on_withdrawal() from public,anon,authenticated;
grant execute on function public.talent_employer_candidate_audit_trg() to service_role;
grant execute on function public.talent_employer_depublish_evidence_on_withdrawal() to service_role;
commit;