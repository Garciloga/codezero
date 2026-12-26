create function public.finance_obligation_v2(p_actor uuid,p_request uuid,p_action text,p_payload jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.finance_mutations_v2;o public.finance_obligations;result_id uuid;amount numeric;
begin
 if not public.finance_actor_allowed_v2(p_actor,'finance.write') then raise exception 'FORBIDDEN';end if;
 if p_request is null or p_payload is null or p_action not in('create','payment') then raise exception 'INVALID_REQUEST';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into r from public.finance_mutations_v2 where request_key=p_request;
 if found then
  if r.actor<>p_actor or r.kind<>'obligation_'||p_action or r.payload<>p_payload then raise exception 'IDEMPOTENCY_CONFLICT';end if;return r.result;
 end if;
 amount=(p_payload->>'amount')::numeric;
 if amount is null or amount<=0 or amount>9999999999 or amount<>round(amount,2) then raise exception 'INVALID_AMOUNT';end if;
 if p_action='create' then
  insert into public.finance_obligations(direction,counterparty,description,amount_total,due_date,created_by,request_key)
   values(p_payload->>'direction',p_payload->>'counterparty',p_payload->>'description',amount,(p_payload->>'due_date')::date,p_actor,p_request) returning id into result_id;
 else
  select * into o from public.finance_obligations where id=(p_payload->>'obligation_id')::uuid for update;
  if not found or o.state<>'open' or o.amount_paid+amount>o.amount_total then raise exception 'INVALID_BALANCE';end if;
  if exists(select 1 from public.finops_invoices where obligation_id=o.id) then raise exception 'USE_FINOPS_PAYMENT';end if;
  if (p_payload->>'paid_on')::date>current_date then raise exception 'INVALID_DATE';end if;
  insert into public.finance_obligation_payments(obligation_id,amount,paid_on,request_key,recorded_by) values(o.id,amount,(p_payload->>'paid_on')::date,p_request,p_actor);
  update public.finance_obligations set amount_paid=amount_paid+amount,updated_at=now() where id=o.id;
  result_id=o.id;
 end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,'finance_obligation_'||p_action||'_v2','finance_obligation',result_id::text,jsonb_build_object('request_key',p_request));
 insert into public.finance_mutations_v2 values(p_request,p_actor,'obligation_'||p_action,p_payload,result_id,now());return result_id;
end $$;
revoke all on function public.finance_obligation_v2(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.finance_obligation_v2(uuid,uuid,text,jsonb) to service_role;
