-- Keep candidate revocation available after service is closed and preserve invite identity.
begin;
drop trigger if exists talent_od_invite_paid_guard on public.talent_od_evaluation_invites;
create trigger talent_od_invite_paid_guard
 before insert on public.talent_od_evaluation_invites
 for each row execute function public.talent_od_evaluation_paid_guard_v1();

create or replace function public.talent_od_evaluation_invite_integrity_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.id is distinct from new.id or old.request_id is distinct from new.request_id
   or old.owner_user_id is distinct from new.owner_user_id or
   old.email_hash is distinct from new.email_hash or old.issued_by is distinct from new.issued_by
 then raise exception 'TALENT_OD_INVITATION_IDENTITY_IMMUTABLE';end if;
 if (old.status='accepted' and new.status not in ('accepted','revoked')) or
   (old.status='revoked' and new.status<>'revoked') or
   (old.status='declined' and new.status not in ('declined','invited'))
 then raise exception 'TALENT_OD_INVITATION_BAD_TRANSITION';end if;
 if old.status='accepted' and new.status='revoked' and
   (new.revoked_at is null or new.accepted_by is distinct from old.accepted_by)
 then raise exception 'TALENT_OD_INVITATION_REVOCATION_REQUIRED';end if;
 return new;
end $$;
drop trigger if exists talent_od_evaluation_invite_integrity on public.talent_od_evaluation_invites;
create trigger talent_od_evaluation_invite_integrity
 before update on public.talent_od_evaluation_invites
 for each row execute function public.talent_od_evaluation_invite_integrity_v1();
revoke all on function public.talent_od_evaluation_invite_integrity_v1() from public,anon,authenticated;
grant execute on function public.talent_od_evaluation_invite_integrity_v1() to service_role;
commit;
