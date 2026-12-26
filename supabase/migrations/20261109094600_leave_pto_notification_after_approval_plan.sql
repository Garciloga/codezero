-- PostgreSQL fires same-event triggers alphabetically by trigger name.
-- Ensure the approval planner runs before the initial manager notification.
alter trigger leave_notify_request_after_insert on public.leave_requests
 rename to zz_leave_notify_request_after_insert;
