-- Business Operations least-privilege: revoke API execution of privileged triggers.
revoke all on function
 public.business_ops_audit_trg(), public.business_ops_touch(),
 public.business_ops_handoff_guard(), public.business_ops_handoff_item_guard(),
 public.business_ops_task_guard(), public.business_ops_task_after(),
 public.business_ops_article_guard(), public.business_ops_article_after(),
 public.business_ops_onboarding_guard(), public.business_ops_onboarding_task_guard(),
 public.business_ops_role_guard(), public.business_ops_role_after()
from public, anon, authenticated;

-- These SECURITY DEFINER membership helpers must never be callable anonymously.
revoke all on function
 public.business_ops_directory(uuid), public.business_ops_role(uuid),
 public.business_ops_is_lead(uuid), public.business_ops_is_admin(uuid),
 public.business_ops_is_member_of(uuid,uuid)
from public, anon;
grant execute on function
 public.business_ops_directory(uuid), public.business_ops_role(uuid),
 public.business_ops_is_lead(uuid), public.business_ops_is_admin(uuid),
 public.business_ops_is_member_of(uuid,uuid)
to authenticated;
