-- Irreversible hide of previously shared profile details when explicit client consent is revoked.
begin;
alter table public.talent_od_profiles add column if not exists withdrawn_at timestamptz;
create or replace function public.talent_od_hide_revoked_profile_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.status='accepted' and new.status='revoked' then
  update public.talent_od_profiles
   set withdrawn_at=now() where invitation_id=new.id and withdrawn_at is null;
  update public.talent_od_interviews set status='cancelled',updated_at=now()
   where profile_id in (select id from public.talent_od_profiles where invitation_id=new.id)
   and status='scheduled';
  insert into public.talent_od_events(request_id,event_type,detail,visibility,actor_id)
   values(new.request_id,'consent_revoked',
    'Se retiró la presentación del perfil y se cancelaron entrevistas pendientes',
    'client',new.accepted_by);
 end if;
 return new;
end $$;
drop trigger if exists talent_od_hide_revoked_profile_v1 on public.talent_od_candidate_invites;
create trigger talent_od_hide_revoked_profile_v1
 after update of status on public.talent_od_candidate_invites
 for each row execute function public.talent_od_hide_revoked_profile_v1();
revoke all on function public.talent_od_hide_revoked_profile_v1() from public,anon,authenticated;
grant execute on function public.talent_od_hide_revoked_profile_v1() to service_role;
commit;
