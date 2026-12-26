-- Hardening for Talent Map invitation-acceptance trigger.
-- Trigger execution does not depend on granting EXECUTE on its underlying function
-- to client-facing database roles.
revoke all on function codezero_private.apply_company_invitation_talent_profile()
  from public,anon,authenticated;
grant execute on function codezero_private.apply_company_invitation_talent_profile()
  to service_role;
