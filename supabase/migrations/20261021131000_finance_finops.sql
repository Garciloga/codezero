-- Internal Garciloga operations; no customer data, payments or prices are modified.
create or replace function public.finance_actor_allowed_v2(p_actor uuid,p_permission text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and p.deleted_at is null and
 (p.role='owner' or (exists(select 1 from public.platform_staff s where s.user_id=p.id and s.active and
 (s.role_key='finance' or exists(select 1 from public.platform_staff_role_grants g where g.user_id=s.user_id and g.role_key='finance')
 or exists(select 1 from public.platform_permission_overrides o where o.user_id=p.id and o.permission_key=p_permission and o.effect='allow')))
 and not exists(select 1 from public.platform_permission_overrides o where o.user_id=p.id and o.permission_key=p_permission and o.effect='deny'))))
$$;
revoke all on function public.finance_actor_allowed_v2(uuid,text) from public,anon,authenticated;
grant execute on function public.finance_actor_allowed_v2(uuid,text) to service_role;
create table public.finance_mutations_v2(
 request_key uuid primary key,actor uuid not null references public.profiles,kind text not null,payload jsonb not null,result uuid not null,created_at timestamptz not null default now()
);
alter table public.finance_mutations_v2 enable row level security;
revoke all on public.finance_mutations_v2 from public,anon,authenticated;
grant select,insert on public.finance_mutations_v2 to service_role;
create function public.finance_create_entry_v2(p_actor uuid,p_request uuid,p_entry jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare e uuid;r public.finance_mutations_v2;amount numeric;rate numeric;tax numeric;held_isr numeric;held_iva numeric;
begin
 if not public.finance_actor_allowed_v2(p_actor,'finance.write') then raise exception 'FORBIDDEN';end if;
 if p_request is null or p_entry is null then raise exception 'INVALID_REQUEST';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into r from public.finance_mutations_v2 where request_key=p_request;
 if found then
  if r.actor<>p_actor or r.kind<>'entry' or r.payload<>p_entry then raise exception 'IDEMPOTENCY_CONFLICT';end if;return r.result;
 end if;
 amount=(p_entry->>'amount_net')::numeric;rate=(p_entry->>'iva_rate')::numeric;
 if amount is null or amount<=0 or amount>999999999 or amount<>round(amount,2) or rate is null or rate not in(0,.16) then raise exception 'INVALID_AMOUNT';end if;
 tax=round(amount*rate,2);
 held_isr=case p_entry->>'retention_code' when 'professional_general' then round(amount*.1,2) when 'professional_resico' then round(amount*.0125,2) else 0 end;
 held_iva=case when p_entry->>'retention_code'<>'none' then round(tax*2/3,2) else 0 end;
 if tax<>(p_entry->>'iva_amount')::numeric or held_isr<>(p_entry->>'withheld_isr')::numeric or held_iva<>(p_entry->>'withheld_iva')::numeric then raise exception 'TAX_MISMATCH';end if;
 insert into public.finance_entries(operation_date,kind,description,amount_net,iva_rate,iva_amount,iva_creditable,retention_code,withheld_isr,withheld_iva,created_by,request_key)
 values((p_entry->>'operation_date')::date,p_entry->>'kind',p_entry->>'description',amount,rate,tax,(p_entry->>'iva_creditable')::boolean,p_entry->>'retention_code',held_isr,held_iva,p_actor,p_request) returning id into e;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,'finance_entry_created_v2','finance_entry',e::text,jsonb_build_object('request_key',p_request));
 insert into public.finance_mutations_v2 values(p_request,p_actor,'entry',p_entry,e,now());return e;
end $$;
revoke all on function public.finance_create_entry_v2(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.finance_create_entry_v2(uuid,uuid,jsonb) to service_role;

create table public.finops_contracts(
 id uuid primary key default gen_random_uuid(),legal_entity text not null check(length(legal_entity) between 2 and 140),
 provider text not null check(length(provider) between 2 and 140),service text not null check(length(service) between 2 and 140),
 category text not null check(category in('required','optional','growth')),state text not null check(state in('suggested','active','suspended','cancelled')),
 currency text not null check(currency in('MXN','USD')),amount_cents bigint not null check(amount_cents between 0 and 9999999999),
 cycle text not null check(cycle in('monthly','quarterly','annual','once','usage')),next_due date,
 fx_mxn numeric(12,6) check(fx_mxn>0 and fx_mxn<=1000),portal_url text check(length(portal_url)<=500 and portal_url~'^https://'),
 approval_reference text check(length(approval_reference) between 1 and 240),version integer not null default 1,
 created_by uuid not null references public.profiles,updated_by uuid not null references public.profiles,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(state<>'active' or approval_reference is not null),check(currency<>'MXN' or fx_mxn=1)
);
create index finops_contracts_due_idx on public.finops_contracts(next_due) where state='active';
create table public.finops_invoices(
 id uuid primary key default gen_random_uuid(),contract_id uuid not null references public.finops_contracts,
 invoice_reference text not null check(length(invoice_reference) between 2 and 140),
 legal_entity text not null,provider text not null,service text not null,
 base_cents bigint not null check(base_cents between 1 and 9999999999),iva_rate numeric(4,2) not null check(iva_rate in(0,.16)),
 tax_cents bigint not null check(tax_cents>=0),currency text not null check(currency in('MXN','USD')),
 fx_mxn numeric(12,6) not null check(fx_mxn>0 and fx_mxn<=1000),due_date date not null,
 evidence_reference text not null check(length(evidence_reference) between 3 and 500),
 obligation_id uuid not null unique references public.finance_obligations,
 created_by uuid not null references public.profiles,created_at timestamptz not null default now(),
 unique(contract_id,invoice_reference),check(tax_cents=round(base_cents*iva_rate))
);
create table public.finops_payments(
 invoice_id uuid primary key references public.finops_invoices,paid_on date not null,
 evidence_reference text not null check(length(evidence_reference) between 3 and 500),
 entry_id uuid not null unique references public.finance_entries,recorded_by uuid not null references public.profiles,
 created_at timestamptz not null default now()
);
alter table public.finops_contracts enable row level security;
alter table public.finops_invoices enable row level security;
alter table public.finops_payments enable row level security;
revoke all on public.finops_contracts,public.finops_invoices,public.finops_payments from public,anon,authenticated;
grant select,insert,update on public.finops_contracts to service_role;
grant select,insert on public.finops_invoices,public.finops_payments to service_role;

create function public.finops_mutate_v1(p_actor uuid,p_request uuid,p_action text,p_payload jsonb)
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
