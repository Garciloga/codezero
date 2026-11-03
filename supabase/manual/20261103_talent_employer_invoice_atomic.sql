-- Atomic invoice state + agreed milestone, no local partial fulfillment.
begin;
create or replace function public.talent_employer_mark_invoice_open(
 p_invoice uuid,p_tax bigint,p_total bigint,p_url text
) returns boolean language plpgsql security invoker set search_path=public as $$
declare row public.talent_employer_service_invoices%rowtype;
begin
 select * into row from public.talent_employer_service_invoices where id=p_invoice for update;
 if not found or row.state not in ('draft','open') or row.invoice_id is null or
  p_total<row.amount_cents or p_tax<>p_total-row.amount_cents or p_tax<0 or
  p_url not like 'https://invoice.stripe.com/%' then raise exception 'TALENT_INVOICE_INVALID'; end if;
 update public.talent_employer_service_invoices set
  state='open',tax_cents=p_tax,total_cents=p_total,hosted_invoice_url=p_url,updated_at=now()
 where id=p_invoice and state in ('draft','open');
 update public.talent_employer_fee_milestones set status='invoiced',updated_at=now()
 where id=row.milestone_id and status in ('approved','invoiced');
 return true;
end;$$;
create or replace function public.talent_employer_mark_invoice_void(
 p_invoice uuid
) returns boolean language plpgsql security invoker set search_path=public as $$
declare row public.talent_employer_service_invoices%rowtype;
begin
 select * into row from public.talent_employer_service_invoices where id=p_invoice for update;
 if not found or row.state not in ('open','void') then raise exception 'TALENT_INVOICE_INVALID'; end if;
 update public.talent_employer_service_invoices set state='void',updated_at=now()
 where id=p_invoice and state<>'void';
 update public.talent_employer_fee_milestones set status='void',updated_at=now()
 where id=row.milestone_id and status in ('invoiced','approved');
 return true;
end;$$;
revoke all on function public.talent_employer_mark_invoice_open(uuid,bigint,bigint,text) from public,anon,authenticated;
revoke all on function public.talent_employer_mark_invoice_void(uuid) from public,anon,authenticated;
grant execute on function public.talent_employer_mark_invoice_open(uuid,bigint,bigint,text) to service_role;
grant execute on function public.talent_employer_mark_invoice_void(uuid) to service_role;
commit;