-- Garciloga Talent B2B: one approved proposal can be billed as fixed, retainer, success or multiple milestones.
-- Stripe Tax handles actual applicable tax; storing a quote does not create payment or CFDI.
begin;
create table if not exists public.talent_employer_fee_milestones (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.talent_employer_requests(id) on delete cascade,
 milestone_key uuid not null,
 kind text not null check(kind in ('fixed','retainer','success','interim')),
 due_when text not null check(due_when in ('accepted','search_started','hire_confirmed','manual')),
 description text not null check(length(btrim(description)) between 8 and 350),
 amount_cents bigint not null check(amount_cents between 1 and 99999999999),
 currency text not null check(currency in ('MXN','USD')),
 status text not null default 'planned' check(status in ('planned','approved','invoiced','paid','void')),
 created_by uuid not null references auth.users(id),
 approved_by uuid references auth.users(id),
 approved_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(request_id,milestone_key)
);
create index if not exists talent_employer_fee_milestones_request on public.talent_employer_fee_milestones(request_id,created_at desc);

create table if not exists public.talent_employer_service_invoices (
 id uuid primary key default gen_random_uuid(),
 milestone_id uuid not null unique references public.talent_employer_fee_milestones(id),
 request_id uuid not null references public.talent_employer_requests(id),
 mode text not null check(mode in ('test','live')),
 state text not null default 'preparing'
 check(state in ('preparing','draft','open','paid','void','uncollectible','payment_failed','disputed')),
 invoice_id text unique,
 customer_id text,
 amount_cents bigint not null check(amount_cents between 1 and 99999999999),
 currency text not null check(currency in ('MXN','USD')),
 tax_cents bigint check(tax_cents is null or tax_cents>=0),
 total_cents bigint check(total_cents is null or total_cents>0),
 refunded_cents bigint not null default 0 check(refunded_cents>=0),
 hosted_invoice_url text,
 sent_at timestamptz,
 owner_id uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists talent_employer_service_invoices_request on public.talent_employer_service_invoices(request_id,state);
create table if not exists public.talent_employer_service_invoice_events(
 provider_event_id text primary key,
 service_invoice_id uuid not null references public.talent_employer_service_invoices(id),
 event_type text not null,
 created_at timestamptz not null default now()
);
create index if not exists talent_employer_service_invoice_events_recent on public.talent_employer_service_invoice_events(service_invoice_id,created_at desc);

create or replace function public.talent_employer_plan_fee(
 p_request uuid,p_key uuid,p_actor uuid,p_kind text,p_when text,p_description text,p_amount bigint
) returns uuid language plpgsql security invoker set search_path=public as $$
declare r public.talent_employer_requests%rowtype; total bigint; existing uuid; result_id uuid;
begin
 select * into r from public.talent_employer_requests where id=p_request for update;
 if not found or r.status not in ('approved','in_progress','shortlist_ready','completed') or
   r.quoted_fee_cents is null then raise exception 'TALENT_QUOTE_NOT_APPROVED'; end if;
 if p_amount<=0 or p_amount>r.quoted_fee_cents or p_kind not in ('fixed','retainer','success','interim')
  or p_when not in ('accepted','search_started','hire_confirmed','manual')
  or length(btrim(p_description))<8 or length(p_description)>350 then raise exception 'TALENT_INVALID_FEE'; end if;
 select id into existing from public.talent_employer_fee_milestones where request_id=p_request and milestone_key=p_key;
 if found then return existing; end if;
 select coalesce(sum(amount_cents),0) into total from public.talent_employer_fee_milestones
 where request_id=p_request and status<>'void';
 if total+p_amount>r.quoted_fee_cents then raise exception 'TALENT_QUOTE_CAP_EXCEEDED'; end if;
 insert into public.talent_employer_fee_milestones
 (request_id,milestone_key,kind,due_when,description,amount_cents,currency,created_by)
 values(p_request,p_key,p_kind,p_when,p_description,p_amount,r.quoted_currency,p_actor)
 returning id into result_id;
 return result_id;
end;$$;

create or replace function public.talent_employer_apply_invoice_event(
 p_invoice uuid,p_provider_event text,p_type text,p_state text,
 p_refunded bigint
) returns boolean language plpgsql security invoker set search_path=public as $$
declare row public.talent_employer_service_invoices%rowtype;
begin
 select * into row from public.talent_employer_service_invoices where id=p_invoice for update;
 if not found or row.invoice_id is null then raise exception 'TALENT_INVOICE_NOT_FOUND'; end if;
 if length(p_provider_event)>200 or p_type not in
 ('invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible',
  'charge.refunded','charge.dispute.created','invoice.finalized') then raise exception 'TALENT_EVENT_INVALID'; end if;
 if exists(select 1 from public.talent_employer_service_invoice_events where provider_event_id=p_provider_event)
  then return false; end if;
 if p_refunded<0 or (row.total_cents is not null and p_refunded>row.total_cents) then raise exception 'TALENT_REFUND_INVALID'; end if;
 if row.state in ('void','uncollectible') and p_state<>row.state then raise exception 'TALENT_TERMINAL_STATE'; end if;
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

-- Prevent accidental action on fees without explicit owner account and quotes.
create or replace function public.talent_employer_fee_audit_trg()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if TG_OP='INSERT' or OLD.status is distinct from NEW.status then
  insert into public.talent_employer_case_history(request_id,actor_id,entity_kind,entity_id,action)
  values(NEW.request_id,coalesce(NEW.approved_by,NEW.created_by),'talent_fee',NEW.id,NEW.status);
 end if;
 return NEW;
end;$$;
drop trigger if exists talent_employer_fee_audit on public.talent_employer_fee_milestones;
create trigger talent_employer_fee_audit after insert or update of status on public.talent_employer_fee_milestones
for each row execute function public.talent_employer_fee_audit_trg();

do $$declare item text;begin
 foreach item in array array['talent_employer_fee_milestones','talent_employer_service_invoices','talent_employer_service_invoice_events'] loop
  execute format('alter table public.%I enable row level security',item);
  execute format('revoke all on public.%I from public,anon,authenticated',item);
  execute format('grant select,insert,update on public.%I to service_role',item);
 end loop;
end;$$;
revoke all on function public.talent_employer_plan_fee(uuid,uuid,uuid,text,text,text,bigint) from public,anon,authenticated;
revoke all on function public.talent_employer_apply_invoice_event(uuid,text,text,text,bigint) from public,anon,authenticated;
revoke all on function public.talent_employer_fee_audit_trg() from public,anon,authenticated;
grant execute on function public.talent_employer_plan_fee(uuid,uuid,uuid,text,text,text,bigint) to service_role;
grant execute on function public.talent_employer_apply_invoice_event(uuid,text,text,text,bigint) to service_role;
grant execute on function public.talent_employer_fee_audit_trg() to service_role;
commit;