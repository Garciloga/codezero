-- Lote 1 · Finanzas completas: CFDI/PAC, comprobantes privados, conciliación Stripe y alertas.
-- Additive. No customer prices, subscriptions or charges are modified; PAC stamping stays OFF until credentials exist.

-- Private receipts (PDF, CFDI XML, images). Bytes live in a private bucket; only the server reads them.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('finance-documents','finance-documents',false,5242880,array['application/pdf','application/xml','image/png','image/jpeg','image/webp'])
 on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['application/pdf','application/xml','image/png','image/jpeg','image/webp'];

create table public.finance_documents(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in('cfdi_xml','pdf','image')),
 mime text not null check(mime in('application/pdf','application/xml','image/png','image/jpeg','image/webp')),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 bytes integer not null check(bytes between 1 and 5242880),
 storage_path text not null unique,
 original_name text not null check(length(original_name) between 1 and 160),
 target_type text not null check(target_type in('finops_invoice','finops_payment','finance_entry','finance_obligation','cfdi')),
 target_id uuid not null,
 uploaded_by uuid not null references public.profiles,
 created_at timestamptz not null default now(),
 voided_at timestamptz,voided_by uuid references public.profiles,
 unique(target_type,target_id,sha256),
 check(storage_path=id::text||'/'||sha256)
);
create index finance_documents_target_idx on public.finance_documents(target_type,target_id) where voided_at is null;

-- CFDI 4.0 registry. Received CFDI come from a supplier XML; issued CFDI are drafts until a PAC stamps them.
create table public.finance_cfdi(
 id uuid primary key default gen_random_uuid(),
 direction text not null check(direction in('received','issued')),
 fiscal_uuid uuid unique,
 version text not null default '4.0' check(version='4.0'),
 cfdi_type text not null check(cfdi_type in('I','E','P')),
 series text check(length(series)<=25),folio text check(length(folio)<=40),
 issued_at timestamptz,
 issuer_rfc text not null check(issuer_rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'),
 issuer_name text not null check(length(issuer_name) between 1 and 300),
 issuer_regime text not null check(issuer_regime ~ '^[0-9]{3}$'),
 receiver_rfc text not null check(receiver_rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'),
 receiver_name text not null check(length(receiver_name) between 1 and 300),
 receiver_regime text not null check(receiver_regime ~ '^[0-9]{3}$'),
 receiver_zip text not null check(receiver_zip ~ '^[0-9]{5}$'),
 cfdi_use text not null check(cfdi_use ~ '^[A-Z]{1,2}[0-9]{2}$|^S01$|^CP01$|^CN01$'),
 payment_method text check(payment_method in('PUE','PPD')),
 payment_form text check(payment_form ~ '^[0-9]{2}$'),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 exchange_rate numeric(12,6) check(exchange_rate>0),
 subtotal_cents bigint not null check(subtotal_cents>=0),
 discount_cents bigint not null default 0 check(discount_cents>=0),
 transferred_tax_cents bigint not null default 0 check(transferred_tax_cents>=0),
 withheld_tax_cents bigint not null default 0 check(withheld_tax_cents>=0),
 total_cents bigint not null check(total_cents>=0),
 requires_review boolean not null default false,
 review_reasons text[] not null default '{}',
 sat_status text not null default 'unverified' check(sat_status in('unverified','vigente','cancelado','no_encontrado','error')),
 sat_checked_at timestamptz,
 stamp_status text not null default 'not_applicable' check(stamp_status in('not_applicable','draft','stamping','stamped','failed','cancel_requested','cancelled')),
 pac_provider text check(pac_provider in('facturama')),
 pac_reference text check(length(pac_reference)<=120),
 pac_attempts integer not null default 0 check(pac_attempts between 0 and 10),
 pac_last_error text check(length(pac_last_error)<=240),
 finops_invoice_id uuid unique references public.finops_invoices,
 source_reference text check(length(source_reference)<=200),
 created_by uuid not null references public.profiles,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(direction='issued' or (fiscal_uuid is not null and stamp_status='not_applicable')),
 check(direction='received' or stamp_status<>'not_applicable'),
 check(stamp_status not in('stamped','cancel_requested','cancelled') or fiscal_uuid is not null),
 check(currency='MXN' and (exchange_rate is null or exchange_rate=1) or currency<>'MXN' and exchange_rate is not null)
);
create index finance_cfdi_issued_idx on public.finance_cfdi(issued_at desc);
create index finance_cfdi_review_idx on public.finance_cfdi(created_at) where requires_review or sat_status in('unverified','error');
create unique index finance_cfdi_issued_source_idx on public.finance_cfdi(source_reference) where direction='issued' and source_reference is not null;

-- Stripe balance: every charge, fee, refund, dispute and payout stays in Stripe minor units.
create table public.finance_stripe_balance_transactions(
 id text primary key check(id ~ '^txn_[A-Za-z0-9]{6,}$'),
 type text not null check(length(type) between 2 and 60),
 reporting_category text not null check(length(reporting_category) between 2 and 60),
 amount bigint not null,fee bigint not null,net bigint not null,
 currency text not null check(currency ~ '^[a-z]{3}$'),
 created_at timestamptz not null,available_on timestamptz,
 status text not null check(status in('available','pending')),
 source_id text check(length(source_id)<=80),
 payout_id text check(payout_id ~ '^po_[A-Za-z0-9]{6,}$'),
 imported_at timestamptz not null default now(),
 check(net=amount-fee)
);
create index finance_stripe_txn_created_idx on public.finance_stripe_balance_transactions(created_at desc);
create index finance_stripe_txn_payout_idx on public.finance_stripe_balance_transactions(payout_id);
create table public.finance_stripe_payouts(
 id text primary key check(id ~ '^po_[A-Za-z0-9]{6,}$'),
 amount bigint not null,currency text not null check(currency ~ '^[a-z]{3}$'),
 status text not null check(status in('paid','pending','in_transit','canceled','failed')),
 arrival_date date not null,automatic boolean not null,
 transactions_net bigint,transactions_count integer,
 reconciled boolean generated always as (transactions_net is not null and transactions_net=amount) stored,
 imported_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index finance_stripe_payouts_arrival_idx on public.finance_stripe_payouts(arrival_date desc);
create table public.finance_stripe_sync_runs(
 id uuid primary key default gen_random_uuid(),
 requested_by uuid references public.profiles,
 range_start timestamptz not null,range_end timestamptz not null check(range_end>range_start and range_end-range_start<=interval '93 days'),
 state text not null default 'running' check(state in('running','completed','partial','failed')),
 transactions integer not null default 0,payouts integer not null default 0,
 lease_until timestamptz not null default now()+interval '5 minutes',
 started_at timestamptz not null default now(),finished_at timestamptz
);
create unique index finance_stripe_single_run_idx on public.finance_stripe_sync_runs((true)) where state='running';

-- Alerts: deterministic keys, persisted once, delivered with bounded retries and tracked per attempt.
create table public.finance_alerts(
 key text primary key check(length(key) between 8 and 200),
 kind text not null check(kind in('finops_renewal','obligation_due','cfdi_missing','cfdi_review','stripe_unreconciled')),
 target_id text not null check(length(target_id) between 1 and 80),
 title text not null check(length(title) between 3 and 200),
 due_date date,threshold integer check(threshold between 0 and 30),
 state text not null default 'pending' check(state in('pending','sending','sent','failed','acknowledged','suppressed')),
 attempts integer not null default 0 check(attempts between 0 and 5),
 next_attempt_at timestamptz not null default now(),
 provider_id text check(length(provider_id)<=120),last_error text check(length(last_error)<=240),
 lease uuid,lease_until timestamptz,
 created_at timestamptz not null default now(),sent_at timestamptz,
 acknowledged_by uuid references public.profiles,acknowledged_at timestamptz
);
create index finance_alerts_delivery_idx on public.finance_alerts(next_attempt_at) where state in('pending','failed','sending');

alter table public.finance_documents enable row level security;
alter table public.finance_cfdi enable row level security;
alter table public.finance_stripe_balance_transactions enable row level security;
alter table public.finance_stripe_payouts enable row level security;
alter table public.finance_stripe_sync_runs enable row level security;
alter table public.finance_alerts enable row level security;
revoke all on public.finance_documents,public.finance_cfdi,public.finance_stripe_balance_transactions,public.finance_stripe_payouts,public.finance_stripe_sync_runs,public.finance_alerts from public,anon,authenticated;
grant select,insert,update on public.finance_documents,public.finance_cfdi,public.finance_stripe_payouts,public.finance_stripe_sync_runs,public.finance_alerts to service_role;
grant select,insert on public.finance_stripe_balance_transactions to service_role;

-- Documents: registered after the bytes are uploaded and verified by the server.
create function public.finance_document_v1(p_actor uuid,p_request uuid,p_action text,p_payload jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.finance_mutations_v2;d public.finance_documents;result_id uuid;t text;target uuid;target_exists boolean;
begin
 if not public.finance_actor_allowed_v2(p_actor,'finance.write') then raise exception 'FORBIDDEN';end if;
 if p_request is null or p_payload is null or p_action not in('register','void') then raise exception 'INVALID_REQUEST';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into r from public.finance_mutations_v2 where request_key=p_request;
 if found then
  if r.actor<>p_actor or r.kind<>'document_'||p_action or r.payload<>p_payload then raise exception 'IDEMPOTENCY_CONFLICT';end if;return r.result;
 end if;
 if p_action='register' then
  t=p_payload->>'target_type';target=(p_payload->>'target_id')::uuid;
  -- Assigned first: inside IF, PL/pgSQL would end the condition at the CASE's first THEN.
  target_exists:=case t
   when 'finops_invoice' then exists(select 1 from public.finops_invoices where id=target)
   when 'finops_payment' then exists(select 1 from public.finops_payments where invoice_id=target)
   when 'finance_entry' then exists(select 1 from public.finance_entries where id=target)
   when 'finance_obligation' then exists(select 1 from public.finance_obligations where id=target)
   when 'cfdi' then exists(select 1 from public.finance_cfdi where id=target)
   else false end;
  if not target_exists then raise exception 'TARGET_NOT_FOUND';end if;
  result_id=(p_payload->>'id')::uuid;
  insert into public.finance_documents(id,kind,mime,sha256,bytes,storage_path,original_name,target_type,target_id,uploaded_by)
   values(result_id,p_payload->>'kind',p_payload->>'mime',p_payload->>'sha256',(p_payload->>'bytes')::integer,result_id::text||'/'||(p_payload->>'sha256'),p_payload->>'original_name',t,target,p_actor);
 else
  select * into d from public.finance_documents where id=(p_payload->>'id')::uuid for update;
  if not found or d.voided_at is not null then raise exception 'DOCUMENT_NOT_FOUND';end if;
  -- Voiding hides the document from the ledger view; the bytes and audit trail are retained.
  update public.finance_documents set voided_at=now(),voided_by=p_actor where id=d.id;result_id=d.id;
 end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,'finance_document_'||p_action,'finance_document',result_id::text,jsonb_build_object('request_key',p_request,'sha256',p_payload->>'sha256'));
 insert into public.finance_mutations_v2 values(p_request,p_actor,'document_'||p_action,p_payload,result_id,now());return result_id;
end $$;
revoke all on function public.finance_document_v1(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.finance_document_v1(uuid,uuid,text,jsonb) to service_role;

-- CFDI: register received XML, create issued draft, record PAC/SAT results.
create function public.finance_cfdi_v1(p_actor uuid,p_request uuid,p_action text,p_payload jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.finance_mutations_v2;c public.finance_cfdi;result_id uuid;expected bigint;reasons text[];
begin
 if not public.finance_actor_allowed_v2(p_actor,'finance.write') then raise exception 'FORBIDDEN';end if;
 if p_request is null or p_payload is null or p_action not in('receive','draft','link','sat_status') then raise exception 'INVALID_REQUEST';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into r from public.finance_mutations_v2 where request_key=p_request;
 if found then
  if r.actor<>p_actor or r.kind<>'cfdi_'||p_action or r.payload<>p_payload then raise exception 'IDEMPOTENCY_CONFLICT';end if;return r.result;
 end if;
 if p_action in('receive','draft') then
  -- The server parser computes totals; PostgreSQL recomputes the identity and flags any mismatch instead of trusting it.
  expected=(p_payload->>'subtotal_cents')::bigint-coalesce((p_payload->>'discount_cents')::bigint,0)+coalesce((p_payload->>'transferred_tax_cents')::bigint,0)-coalesce((p_payload->>'withheld_tax_cents')::bigint,0);
  reasons=coalesce(array(select jsonb_array_elements_text(p_payload->'review_reasons')),'{}');
  if abs(expected-(p_payload->>'total_cents')::bigint)>1 and not 'TOTAL_MISMATCH'=any(reasons) then reasons=reasons||'TOTAL_MISMATCH'::text;end if;
  if p_action='draft' and cardinality(reasons)>0 then raise exception 'DRAFT_TOTAL_MISMATCH';end if;
  insert into public.finance_cfdi(direction,fiscal_uuid,cfdi_type,series,folio,issued_at,issuer_rfc,issuer_name,issuer_regime,receiver_rfc,receiver_name,receiver_regime,receiver_zip,cfdi_use,payment_method,payment_form,currency,exchange_rate,subtotal_cents,discount_cents,transferred_tax_cents,withheld_tax_cents,total_cents,requires_review,review_reasons,stamp_status,pac_provider,source_reference,created_by)
  values(case p_action when 'receive' then 'received' else 'issued' end,(p_payload->>'fiscal_uuid')::uuid,p_payload->>'cfdi_type',p_payload->>'series',p_payload->>'folio',(p_payload->>'issued_at')::timestamptz,
   p_payload->>'issuer_rfc',p_payload->>'issuer_name',p_payload->>'issuer_regime',p_payload->>'receiver_rfc',p_payload->>'receiver_name',p_payload->>'receiver_regime',p_payload->>'receiver_zip',p_payload->>'cfdi_use',
   p_payload->>'payment_method',p_payload->>'payment_form',p_payload->>'currency',(p_payload->>'exchange_rate')::numeric,(p_payload->>'subtotal_cents')::bigint,coalesce((p_payload->>'discount_cents')::bigint,0),
   coalesce((p_payload->>'transferred_tax_cents')::bigint,0),coalesce((p_payload->>'withheld_tax_cents')::bigint,0),(p_payload->>'total_cents')::bigint,cardinality(reasons)>0,reasons,
   case p_action when 'receive' then 'not_applicable' else 'draft' end,case p_action when 'draft' then p_payload->>'pac_provider' end,p_payload->>'source_reference',p_actor) returning id into result_id;
 elsif p_action='link' then
  select * into c from public.finance_cfdi where id=(p_payload->>'cfdi_id')::uuid for update;
  if not found or c.direction<>'received' or c.finops_invoice_id is not null then raise exception 'CFDI_NOT_LINKABLE';end if;
  if not exists(select 1 from public.finops_invoices i where i.id=(p_payload->>'finops_invoice_id')::uuid) then raise exception 'INVOICE_NOT_FOUND';end if;
  update public.finance_cfdi set finops_invoice_id=(p_payload->>'finops_invoice_id')::uuid,updated_at=now() where id=c.id;result_id=c.id;
 else
  select * into c from public.finance_cfdi where id=(p_payload->>'cfdi_id')::uuid for update;
  if not found or c.fiscal_uuid is null then raise exception 'CFDI_NOT_FOUND';end if;
  if p_payload->>'sat_status' not in('vigente','cancelado','no_encontrado','error') then raise exception 'INVALID_STATUS';end if;
  update public.finance_cfdi set sat_status=p_payload->>'sat_status',sat_checked_at=now(),updated_at=now() where id=c.id;result_id=c.id;
 end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,'finance_cfdi_'||p_action,'finance_cfdi',result_id::text,jsonb_build_object('request_key',p_request,'fiscal_uuid',p_payload->>'fiscal_uuid'));
 insert into public.finance_mutations_v2 values(p_request,p_actor,'cfdi_'||p_action,p_payload,result_id,now());return result_id;
end $$;
revoke all on function public.finance_cfdi_v1(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.finance_cfdi_v1(uuid,uuid,text,jsonb) to service_role;

-- PAC stamping lease: only one attempt in flight per draft; failures are counted and visible.
create function public.finance_cfdi_claim_stamp(p_actor uuid,p_cfdi uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare c public.finance_cfdi;
begin
 if not public.finance_actor_allowed_v2(p_actor,'finance.write') then raise exception 'FORBIDDEN';end if;
 select * into c from public.finance_cfdi where id=p_cfdi for update;
 if not found or c.direction<>'issued' or c.stamp_status not in('draft','failed') or c.pac_attempts>=10 then return null;end if;
 update public.finance_cfdi set stamp_status='stamping',pac_attempts=pac_attempts+1,updated_at=now() where id=c.id;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,'finance_cfdi_stamp_claimed','finance_cfdi',c.id::text,jsonb_build_object('attempt',c.pac_attempts+1));
 return c.id;
end $$;
create function public.finance_cfdi_finish_stamp(p_actor uuid,p_cfdi uuid,p_ok boolean,p_fiscal_uuid uuid,p_reference text,p_error text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.finance_cfdi set stamp_status=case when p_ok then 'stamped' else 'failed' end,fiscal_uuid=case when p_ok then p_fiscal_uuid else fiscal_uuid end,
  pac_reference=case when p_ok then left(p_reference,120) else pac_reference end,pac_last_error=case when p_ok then null else left(p_error,240) end,
  issued_at=case when p_ok then now() else issued_at end,updated_at=now()
  where id=p_cfdi and stamp_status='stamping' and (not p_ok or p_fiscal_uuid is not null);
 if not found then return false;end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,case when p_ok then 'finance_cfdi_stamped' else 'finance_cfdi_stamp_failed' end,'finance_cfdi',p_cfdi::text,jsonb_build_object('fiscal_uuid',p_fiscal_uuid));
 return true;
end $$;
revoke all on function public.finance_cfdi_claim_stamp(uuid,uuid),public.finance_cfdi_finish_stamp(uuid,uuid,boolean,uuid,text,text) from public,anon,authenticated;
grant execute on function public.finance_cfdi_claim_stamp(uuid,uuid),public.finance_cfdi_finish_stamp(uuid,uuid,boolean,uuid,text,text) to service_role;

-- Stripe sync lease: a single run at a time; an expired lease can be taken over.
create function public.finance_stripe_claim_sync(p_actor uuid,p_start timestamptz,p_end timestamptz) returns uuid language plpgsql security invoker set search_path='' as $$
declare run uuid;
begin
 if p_actor is not null and not public.finance_actor_allowed_v2(p_actor,'finance.write') then raise exception 'FORBIDDEN';end if;
 update public.finance_stripe_sync_runs set state='failed',finished_at=now() where state='running' and lease_until<now();
 begin
  insert into public.finance_stripe_sync_runs(requested_by,range_start,range_end) values(p_actor,p_start,p_end) returning id into run;
 exception when unique_violation then return null;end;
 return run;
end $$;
create function public.finance_stripe_finish_sync(p_run uuid,p_state text,p_transactions integer,p_payouts integer) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_state not in('completed','partial','failed') then raise exception 'INVALID_STATE';end if;
 update public.finance_stripe_sync_runs set state=p_state,transactions=p_transactions,payouts=p_payouts,finished_at=now() where id=p_run and state='running';
 if not found then return false;end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) select requested_by,'finance_stripe_sync_'||p_state,'finance_stripe_sync',p_run::text,jsonb_build_object('transactions',p_transactions,'payouts',p_payouts) from public.finance_stripe_sync_runs where id=p_run;
 return true;
end $$;
-- Recomputes each payout's transaction total from stored rows; reconciliation never trusts the client.
create function public.finance_stripe_reconcile_payouts(p_ids text[]) returns integer language sql security invoker set search_path='' as $$
 with totals as (select p.id,coalesce(sum(t.net),0)::bigint net,count(t.id)::integer n from public.finance_stripe_payouts p left join public.finance_stripe_balance_transactions t on t.payout_id=p.id and t.type<>'payout' where p.id=any(p_ids) group by p.id),
 updated as (update public.finance_stripe_payouts p set transactions_net=case when totals.n>0 then totals.net end,transactions_count=totals.n,updated_at=now() from totals where p.id=totals.id returning 1)
 select count(*)::integer from updated
$$;
revoke all on function public.finance_stripe_claim_sync(uuid,timestamptz,timestamptz),public.finance_stripe_finish_sync(uuid,text,integer,integer),public.finance_stripe_reconcile_payouts(text[]) from public,anon,authenticated;
grant execute on function public.finance_stripe_claim_sync(uuid,timestamptz,timestamptz),public.finance_stripe_finish_sync(uuid,text,integer,integer),public.finance_stripe_reconcile_payouts(text[]) to service_role;

-- Alert delivery lease with exponential backoff (15 min, 1 h, 4 h, 16 h); five attempts maximum.
create function public.finance_alert_claim(p_limit integer default 20) returns setof public.finance_alerts language plpgsql security invoker set search_path='' as $$
begin
 return query update public.finance_alerts a set state='sending',lease=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=a.attempts+1
  where a.key in(select x.key from public.finance_alerts x where (x.state in('pending','failed') and x.next_attempt_at<=now() or x.state='sending' and x.lease_until<now()) and x.attempts<5 order by x.next_attempt_at,x.key for update skip locked limit least(50,greatest(1,p_limit)))
  returning a.*;
end $$;
create function public.finance_alert_finish(p_key text,p_lease uuid,p_ok boolean,p_provider_id text,p_error text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.finance_alerts set state=case when p_ok then 'sent' else 'failed' end,sent_at=case when p_ok then now() end,provider_id=left(p_provider_id,120),last_error=case when p_ok then null else left(p_error,240) end,
  next_attempt_at=case when p_ok then next_attempt_at else now()+(interval '15 minutes'*power(4,greatest(attempts-1,0))) end,lease=null,lease_until=null
  where key=p_key and lease=p_lease and state='sending';
 return found;
end $$;
create function public.finance_alert_acknowledge(p_actor uuid,p_key text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if not public.finance_actor_allowed_v2(p_actor,'finance.write') then raise exception 'FORBIDDEN';end if;
 update public.finance_alerts set state='acknowledged',acknowledged_by=p_actor,acknowledged_at=now(),lease=null,lease_until=null where key=p_key and state<>'acknowledged';
 if not found then return false;end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,'finance_alert_acknowledged','finance_alert',p_key,'{}'::jsonb);
 return true;
end $$;
revoke all on function public.finance_alert_claim(integer),public.finance_alert_finish(text,uuid,boolean,text,text),public.finance_alert_acknowledge(uuid,text) from public,anon,authenticated;
grant execute on function public.finance_alert_claim(integer),public.finance_alert_finish(text,uuid,boolean,text,text),public.finance_alert_acknowledge(uuid,text) to service_role;
