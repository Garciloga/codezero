begin;
-- Recipients may read the message, schedule and display attributes, never the
-- author or targeting metadata. Owner management reads use the server's guarded
-- service client; all user-session writes still require owner RLS policies.
revoke select on public.platform_announcements from authenticated;
grant select(id,title,body,kind,priority,tone,starts_at,ends_at,state,dismissible) on public.platform_announcements to authenticated;
commit;
