-- Disable application flags FIRST. Non-destructive rollback: retains history
-- and derived columns for audit. This file is not an automatic down migration.
begin;
drop trigger if exists support_ticket_lifecycle_before_trigger on public.support_tickets;
drop trigger if exists support_ticket_events_trigger on public.support_tickets;
drop trigger if exists support_ticket_message_after_trigger on public.support_ticket_messages;
drop function if exists public.submit_support_action_once(uuid,bigint,text,uuid,jsonb);
drop function if exists public.support_operator_action(uuid,bigint,text,jsonb);
drop function if exists public.set_support_ticket_customer_state(uuid,bigint,text);
drop function if exists public.support_ticket_message_after();
drop function if exists public.support_ticket_events_trigger();
drop function if exists public.support_ticket_lifecycle_before();
drop function if exists public.support_sla_hours(text);
revoke all on public.support_ticket_events,public.support_ticket_internal_notes,public.support_action_receipts from public,anon,authenticated;
revoke select(id,ticket_id,event_type,previous_value,new_value,created_at) on public.support_ticket_events from authenticated;
commit;
