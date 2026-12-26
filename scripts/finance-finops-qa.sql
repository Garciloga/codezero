-- Synthetic financial records only. Entire transaction is rolled back.
begin;
do $$
declare actor uuid;contract uuid;invoice uuid;entry uuid;request uuid;payload jsonb;before_count bigint;after_count bigint;rejected boolean;
begin
 select id into actor from public.profiles where role='owner' and status='active' and deleted_at is null limit 1;
 if actor is null then raise exception 'QA_OWNER_REQUIRED';end if;
 select count(*) into before_count from public.finance_obligations;
 payload=jsonb_build_object('legal_entity','QA synthetic','provider','QA synthetic vendor','service','QA monthly','category','optional','state','suggested','currency','MXN','amount_cents',10000,'cycle','monthly','next_due',current_date+3,'fx_mxn',1);
 request=gen_random_uuid();contract=public.finops_mutate_v1(actor,request,'contract',payload);
 if contract<>public.finops_mutate_v1(actor,request,'contract',payload) then raise exception 'REPLAY_FAILED';end if;
 select count(*) into after_count from public.finance_obligations;if before_count<>after_count then raise exception 'SUGGESTION_CREATED_DEBT';end if;
 rejected=false;begin perform public.finops_mutate_v1(actor,request,'contract',payload||'{"amount_cents":11000}'::jsonb);exception when others then rejected=true;end;if not rejected then raise exception 'PAYLOAD_CONFLICT_ACCEPTED';end if;
 rejected=false;begin perform public.finops_mutate_v1(gen_random_uuid(),gen_random_uuid(),'contract',payload);exception when others then rejected=true;end;if not rejected then raise exception 'UNAUTHORIZED_ACTOR_ACCEPTED';end if;
 payload=payload||jsonb_build_object('id',contract,'version',1,'state','active','approval_reference','QA synthetic approval');
 perform public.finops_mutate_v1(actor,gen_random_uuid(),'contract',payload);
 rejected=false;begin perform public.finops_mutate_v1(actor,gen_random_uuid(),'contract',payload);exception when others then rejected=true;end;if not rejected then raise exception 'STALE_VERSION_ACCEPTED';end if;
 payload=jsonb_build_object('contract_id',contract,'invoice_reference','QA-'||gen_random_uuid()::text,'base_cents',10000,'iva_rate',.16,'fx_mxn',1,'due_date',current_date,'evidence_reference','QA synthetic evidence','confirmed',true);
 request=gen_random_uuid();invoice=public.finops_mutate_v1(actor,request,'invoice',payload);
 if invoice<>public.finops_mutate_v1(actor,request,'invoice',payload) then raise exception 'INVOICE_REPLAY_FAILED';end if;
 rejected=false;begin perform public.finops_mutate_v1(actor,gen_random_uuid(),'invoice',payload);exception when others then rejected=true;end;if not rejected then raise exception 'DUPLICATE_INVOICE_ACCEPTED';end if;
 payload=jsonb_build_object('invoice_id',invoice,'paid_on',current_date-1,'evidence_reference','QA synthetic payment','confirmed',true);
 request=gen_random_uuid();perform public.finops_mutate_v1(actor,request,'payment',payload);perform public.finops_mutate_v1(actor,request,'payment',payload);
 select entry_id into entry from public.finops_payments where invoice_id=invoice;
 if not exists(select 1 from public.finance_entries where id=entry and amount_net=100 and iva_amount=16) then raise exception 'LEDGER_MISMATCH';end if;
 if not exists(select 1 from public.finance_obligations o join public.finops_invoices i on i.obligation_id=o.id where i.id=invoice and o.amount_paid=116 and o.amount_total=116) then raise exception 'PAYMENT_BALANCE_MISMATCH';end if;
 rejected=false;begin perform public.finops_mutate_v1(actor,gen_random_uuid(),'payment',payload);exception when others then rejected=true;end;if not rejected then raise exception 'SECOND_PAYMENT_ACCEPTED';end if;
 if has_table_privilege('authenticated','public.finops_contracts','select') or has_table_privilege('anon','public.finops_invoices','insert') or has_function_privilege('authenticated','public.finops_mutate_v1(uuid,uuid,text,jsonb)','execute') then raise exception 'CLIENT_GRANT';end if;
 if exists(select 1 from pg_class where oid in('public.finops_contracts'::regclass,'public.finops_invoices'::regclass,'public.finops_payments'::regclass) and not relrowsecurity) then raise exception 'RLS_OFF';end if;
 if (select count(*) from public.admin_audit_log where target_type='finops' and target_id=invoice::text and action='finops_payment')<>1 then raise exception 'AUDIT_DUPLICATED';end if;
end $$;
rollback;
select 'PASS: synthetic contract, invoice, payment, ledger, replay, conflicts, permission, RLS and audit; ROLLBACK' result;
