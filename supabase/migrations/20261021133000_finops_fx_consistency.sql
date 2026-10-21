create or replace function public.finops_mutate_v1(p_actor uuid,p_request uuid,p_action text,p_payload jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.finance_mutations_v2;c public.finops_contracts;i public.finops_invoices;
 result_id uuid;obligation uuid;entry_id uuid;base_mxn numeric;tax_mxn numeric;total_mxn numeric;key_entry uuid;
begin
 if not public.finance_actor_allowed_v2(p_actor,'finance.write') then raise exception 'FORBIDDEN';end if;
 if p_request is null or p_payload is null or p_action not in('contract','invoice','payment') then raise exception 'INVALID_REQUEST';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into r from public.finance_mutations_v2 where request_key=p_request;
 if found then
  if r.actor<>p_actor or r.kind<>p_action or r.payload<>p_payload then raise exception 'IDEMPOTENCY_CONFLICT';end if;return r.result;
 end if;
 if p_action='contract' then
  if p_payload->>'id' is not null then
   select * into c from public.finops_contracts where id=(p_payload->>'id')::uuid for update;
   if not found or c.version<>(p_payload->>'version')::integer then raise exception 'VERSION_CONFLICT';end if;
   result_id=c.id;
   update public.finops_contracts set legal_entity=p_payload->>'legal_entity',provider=p_payload->>'provider',service=p_payload->>'service',category=p_payload->>'category',state=p_payload->>'state',currency=p_payload->>'currency',amount_cents=(p_payload->>'amount_cents')::bigint,cycle=p_payload->>'cycle',next_due=(p_payload->>'next_due')::date,fx_mxn=(p_payload->>'fx_mxn')::numeric,portal_url=p_payload->>'portal_url',approval_reference=p_payload->>'approval_reference',updated_by=p_actor,updated_at=now(),version=version+1 where id=c.id;
  else
   insert into public.finops_contracts(legal_entity,provider,service,category,state,currency,amount_cents,cycle,next_due,fx_mxn,portal_url,approval_reference,created_by,updated_by)
   values(p_payload->>'legal_entity',p_payload->>'provider',p_payload->>'service',p_payload->>'category',p_payload->>'state',p_payload->>'currency',(p_payload->>'amount_cents')::bigint,p_payload->>'cycle',(p_payload->>'next_due')::date,(p_payload->>'fx_mxn')::numeric,p_payload->>'portal_url',p_payload->>'approval_reference',p_actor,p_actor) returning id into result_id;
  end if;
 elsif p_action='invoice' then
  if (p_payload->>'confirmed') is distinct from 'true' then raise exception 'CONFIRMATION_REQUIRED';end if;
  select * into c from public.finops_contracts where id=(p_payload->>'contract_id')::uuid for update;
  if not found or c.state<>'active' then raise exception 'ACTIVE_CONTRACT_REQUIRED';end if;
  if (p_payload->>'fx_mxn')::numeric<=0 or (p_payload->>'fx_mxn')::numeric>1000 or (c.currency='MXN' and (p_payload->>'fx_mxn')::numeric<>1) then raise exception 'INVALID_FX';end if;
  if (p_payload->>'iva_rate')::numeric not in(0,.16) or (p_payload->>'base_cents')::numeric<=0 then raise exception 'INVALID_TAX';end if;
  base_mxn=round((p_payload->>'base_cents')::numeric*(p_payload->>'fx_mxn')::numeric)/100;
  tax_mxn=round(base_mxn*(p_payload->>'iva_rate')::numeric,2);total_mxn=base_mxn+tax_mxn;
  if total_mxn<>round(((p_payload->>'base_cents')::numeric+round((p_payload->>'base_cents')::numeric*(p_payload->>'iva_rate')::numeric))*(p_payload->>'fx_mxn')::numeric)/100 then raise exception 'FX_TAX_REQUIRES_REVIEW';end if;
  insert into public.finance_obligations(direction,counterparty,description,amount_total,due_date,created_by,request_key)
   values('payable',c.provider,left(c.service||' · '||(p_payload->>'invoice_reference'),240),total_mxn,(p_payload->>'due_date')::date,p_actor,p_request) returning id into obligation;
  insert into public.finops_invoices(contract_id,invoice_reference,legal_entity,provider,service,base_cents,iva_rate,tax_cents,currency,fx_mxn,due_date,evidence_reference,obligation_id,created_by)
   values(c.id,p_payload->>'invoice_reference',c.legal_entity,c.provider,c.service,(p_payload->>'base_cents')::bigint,(p_payload->>'iva_rate')::numeric,round((p_payload->>'base_cents')::numeric*(p_payload->>'iva_rate')::numeric),c.currency,(p_payload->>'fx_mxn')::numeric,(p_payload->>'due_date')::date,p_payload->>'evidence_reference',obligation,p_actor) returning id into result_id;
 elsif p_action='payment' then
  if (p_payload->>'confirmed') is distinct from 'true' then raise exception 'CONFIRMATION_REQUIRED';end if;
  select * into i from public.finops_invoices where id=(p_payload->>'invoice_id')::uuid for update;
  if not found then raise exception 'INVOICE_NOT_FOUND';end if;
  if exists(select 1 from public.finops_payments where invoice_id=i.id) then raise exception 'ALREADY_PAID';end if;
  if (p_payload->>'paid_on')::date>current_date then raise exception 'INVALID_PAID_DATE';end if;
  select * into c from public.finops_contracts where id=i.contract_id;
  base_mxn=round(i.base_cents*i.fx_mxn)/100;tax_mxn=round(base_mxn*i.iva_rate,2);total_mxn=base_mxn+tax_mxn;
  perform 1 from public.finance_obligations where id=i.obligation_id and state='open' and amount_paid=0 and amount_total=total_mxn for update;
  if not found then raise exception 'BALANCE_CHANGED';end if;
  key_entry=gen_random_uuid();
  entry_id=public.finance_create_entry_v2(p_actor,key_entry,jsonb_build_object('operation_date',p_payload->>'paid_on','kind','expense','description',left(i.provider||' · '||i.invoice_reference,180),'amount_net',base_mxn,'iva_rate',i.iva_rate,'iva_amount',tax_mxn,'iva_creditable',false,'retention_code','none','withheld_isr',0,'withheld_iva',0));
  insert into public.finance_obligation_payments(obligation_id,amount,paid_on,request_key,recorded_by) values(i.obligation_id,total_mxn,(p_payload->>'paid_on')::date,p_request,p_actor);
  update public.finance_obligations set amount_paid=total_mxn,updated_at=now() where id=i.obligation_id;
  insert into public.finops_payments(invoice_id,paid_on,evidence_reference,entry_id,recorded_by) values(i.id,(p_payload->>'paid_on')::date,p_payload->>'evidence_reference',entry_id,p_actor);
  result_id=i.id;
 end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,'finops_'||p_action,'finops',result_id::text,jsonb_build_object('request_key',p_request,'before',case when p_action='contract' then to_jsonb(c) else null end,'after',p_payload));
 insert into public.finance_mutations_v2 values(p_request,p_actor,p_action,p_payload,result_id,now());return result_id;
end $$;
revoke all on function public.finops_mutate_v1(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.finops_mutate_v1(uuid,uuid,text,jsonb) to service_role;
