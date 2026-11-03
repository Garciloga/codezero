-- Transactional test Stripe webhook reconciliation; only callable from verified server with service_role.
begin;
create or replace function public.talent_employer_apply_test_invoice_event(
 p_request uuid,p_invoice text,p_event text,p_state text,p_tax bigint,p_total bigint
) returns boolean language plpgsql security invoker set search_path=public as $$
declare current_row public.talent_employer_test_invoices%rowtype;
begin
 if p_state not in ('open','paid','void','uncollectible','payment_failed') or
   p_invoice is null or p_event is null or length(p_event)>180 or p_tax<0 or p_total<=0 then
  raise exception 'TALENT_INVALID_EVENT';
 end if;
 select * into current_row from public.talent_employer_test_invoices
  where request_id=p_request and stripe_invoice_id=p_invoice for update;
 if not found or current_row.total_cents is null or current_row.total_cents<>p_total or
   current_row.tax_cents<>p_tax then
  raise exception 'TALENT_INVOICE_MISMATCH';
 end if;
 if exists(select 1 from public.talent_employer_test_invoice_webhook_events where stripe_event_id=p_event)
   then return false; end if;
 if current_row.state in ('paid','void','uncollectible') and current_row.state<>p_state then
  raise exception 'TALENT_TERMINAL_EVENT_CONFLICT';
 end if;
 insert into public.talent_employer_test_invoice_webhook_events
 (stripe_event_id,request_id,invoice_id,state) values(p_event,p_request,p_invoice,p_state);
 update public.talent_employer_test_invoices set
  state=p_state,updated_at=now(),paid_at=case when p_state='paid' then now() else paid_at end
 where request_id=p_request and stripe_invoice_id=p_invoice;
 return true;
end;
$$;
revoke all on function public.talent_employer_apply_test_invoice_event(uuid,text,text,text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.talent_employer_apply_test_invoice_event(uuid,text,text,text,bigint,bigint) to service_role;
commit;