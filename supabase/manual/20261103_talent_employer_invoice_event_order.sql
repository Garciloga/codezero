-- Reject old webhook events from regressing a paid or terminal invoice.
begin;
create or replace function public.talent_employer_apply_invoice_event(
 p_invoice uuid,p_provider_event text,p_type text,p_state text,p_refunded bigint
) returns boolean language plpgsql security invoker set search_path=public as $$
declare row public.talent_employer_service_invoices%rowtype;
begin
 select * into row from public.talent_employer_service_invoices where id=p_invoice for update;
 if not found or row.invoice_id is null then raise exception 'TALENT_INVOICE_NOT_FOUND'; end if;
 if p_provider_event is null or length(p_provider_event)>200 or p_type not in
 ('invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible',
  'charge.refunded','charge.dispute.created','invoice.finalized') then raise exception 'TALENT_EVENT_INVALID'; end if;
 if exists(select 1 from public.talent_employer_service_invoice_events where provider_event_id=p_provider_event)
  then return false; end if;
 if p_refunded is null or p_refunded<0 or (row.total_cents is not null and p_refunded>row.total_cents)
  then raise exception 'TALENT_REFUND_INVALID'; end if;
 if row.state in ('void','uncollectible') and p_state<>row.state then return false; end if;
 if row.state='paid' and p_state in ('open','payment_failed') then return false; end if;
 insert into public.talent_employer_service_invoice_events(provider_event_id,service_invoice_id,event_type)
 values(p_provider_event,p_invoice,p_type);
 update public.talent_employer_service_invoices set
  state=p_state,refunded_cents=greatest(refunded_cents,p_refunded),updated_at=now()
 where id=p_invoice;
 if p_state='paid' then
  update public.talent_employer_fee_milestones set status='paid',updated_at=now()
  where id=row.milestone_id and status='invoiced';
 end if;
 return true;
end;$$;
revoke all on function public.talent_employer_apply_invoice_event(uuid,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.talent_employer_apply_invoice_event(uuid,text,text,text,bigint) to service_role;
commit;