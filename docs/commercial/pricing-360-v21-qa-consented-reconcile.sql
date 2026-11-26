-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp.
begin;
create function codezero_private.pricing_v21_qa_reconcile_consented_initial(
 p_order uuid,p_org uuid,p_event text,p_invoice text,p_customer text,p_price text,p_session text,p_subscription text,p_seats integer,p_unit integer,p_tax bigint,p_paid bigint,p_start timestamptz,p_end timestamptz
) returns text language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.commercial_pricing_v21_qa_orders o join public.commercial_pricing_v21_qa_order_consents c on c.order_id=o.id where o.id=p_order and o.organization_id=p_org and c.test_only and c.consent_version='qa-v21-test-only-2026-11-26' and c.accepted_at>=o.created_at and c.accepted_at<=now()) then raise exception 'QA_CONSENT_REQUIRED' using errcode='22023'; end if;
 return codezero_private.pricing_v21_qa_reconcile_customer_bound(p_order,p_org,p_event,p_invoice,p_customer,p_price,p_session,p_subscription,p_seats,p_unit,p_tax,p_paid,p_start,p_end);
end $$;
revoke all on function codezero_private.pricing_v21_qa_reconcile_consented_initial(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz) from public,anon,authenticated,service_role;
commit;