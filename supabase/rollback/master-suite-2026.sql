-- Manual rollback only. Disable the announcement surface and roll back app code first.
-- Export preferences, receipts, announcement history and lead request receipts before
-- executing: these new tables contain user state. Existing CRM accounts and contracts remain.
begin;
drop function public.capture_suite_lead(uuid,text,text,text,text,text,text);
drop table public.suite_lead_receipts;
drop trigger crm_owner_notification on public.crm_accounts;
drop function codezero_private.notify_new_prospect();
drop trigger announcement_audit on public.platform_announcements;
drop function codezero_private.audit_announcement();
drop table public.announcement_history;
drop table public.announcement_receipts;
drop table public.platform_announcements;
drop function codezero_private.suite_owner();
drop table public.welcome_preferences;
commit;
-- Migration history repair is a separate operator decision; this script never edits it.
