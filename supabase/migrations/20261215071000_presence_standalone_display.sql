-- A display grant can issue QR challenges only while its original administrator
-- still has Time Tracking access and its branch still has Presence Shield enabled.
begin;
create function public.tt_issue_presence_display_challenge(p_org uuid,p_branch uuid,p_actor uuid)
returns table(token uuid,expires_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(codezero_private.tt_role(p_org,p_actor) in ('owner','admin'),false) then
  return;
 end if;
 if not exists(
  select 1 from public.tt_presence_settings s
  join public.tt_branches b on b.organization_id=s.organization_id and b.id=s.branch_id
  where s.organization_id=p_org and s.branch_id=p_branch and s.enabled and b.active
 ) then return; end if;
 return query insert into public.tt_presence_shield_challenges as c(organization_id,branch_id,issued_by)
  values(p_org,p_branch,p_actor) returning c.token,c.expires_at;
end $$;
revoke all on function public.tt_issue_presence_display_challenge(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.tt_issue_presence_display_challenge(uuid,uuid,uuid) to service_role;
commit;
