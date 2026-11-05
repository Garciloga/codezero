-- Database-enforced immutability for direct updates/deletions of editorial events.
-- Nested FK cascades from deleting the parent user/draft may proceed for erasure.
create or replace function public.nara_guard_editorial_audit_qa()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
 if tg_op='DELETE' and pg_trigger_depth()>1 then
   return old;
 end if;
 raise exception 'NARA_EDITORIAL_AUDIT_IMMUTABLE';
end;
$$;
drop trigger if exists nara_editorial_audit_immutable on public.nara_social_post_draft_events;
create trigger nara_editorial_audit_immutable
 before update or delete on public.nara_social_post_draft_events
 for each row execute function public.nara_guard_editorial_audit_qa();
revoke update,delete on table public.nara_social_post_draft_events from service_role;
