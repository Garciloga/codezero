-- Garciloga Talent B2B QA: transactional, append-only event recording.
-- No database role gains visibility of candidates. Functions are SECURITY INVOKER.
begin;
alter table public.talent_employer_requests
 add column if not exists changed_by uuid references auth.users(id);

create or replace function public.talent_employer_request_audit_trg()
returns trigger language plpgsql security invoker
set search_path = public
as $$
begin
 if TG_OP='INSERT' then
  insert into public.talent_employer_request_events(request_id,actor_id,old_status,new_status,note)
    values(NEW.id,NEW.requested_by,null,NEW.status,'Solicitud registrada');
 elsif OLD.status is distinct from NEW.status then
  insert into public.talent_employer_request_events(request_id,actor_id,old_status,new_status,note)
    values(NEW.id,coalesce(NEW.changed_by,NEW.handled_by,NEW.requested_by),OLD.status,NEW.status,null);
 end if;
 return NEW;
end;
$$;

drop trigger if exists talent_employer_request_audit on public.talent_employer_requests;
create trigger talent_employer_request_audit
after insert or update of status on public.talent_employer_requests
for each row execute function public.talent_employer_request_audit_trg();

create or replace function public.talent_employer_candidate_audit_trg()
returns trigger language plpgsql security invoker
set search_path = public
as $$
declare operation text;
begin
 if TG_OP='INSERT' then
   operation:='invite';
 elsif OLD.consent_status is distinct from NEW.consent_status then
   operation:=case NEW.consent_status
     when 'accepted' then 'accept'
     when 'declined' then 'decline'
     when 'revoked' then 'revoke'
     else null end;
 elsif OLD.published_at is distinct from NEW.published_at then
   operation:=case when NEW.published_at is null then 'unpublish' else 'publish' end;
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
after insert or update of consent_status,published_at on public.talent_employer_candidate_links
for each row execute function public.talent_employer_candidate_audit_trg();

revoke all on function public.talent_employer_request_audit_trg() from public,anon,authenticated;
revoke all on function public.talent_employer_candidate_audit_trg() from public,anon,authenticated;
grant execute on function public.talent_employer_request_audit_trg() to service_role;
grant execute on function public.talent_employer_candidate_audit_trg() to service_role;
commit;
