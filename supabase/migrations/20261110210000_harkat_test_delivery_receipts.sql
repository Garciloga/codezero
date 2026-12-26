-- Signed Resend receipt audit for OWNER self-tests, not client campaigns.
-- Reuses the existing verified webhook; does not enable outbound sending.
begin;

alter table public.harkat_communication_test_sends
 add column if not exists delivery_state text not null default 'unknown'
  check(delivery_state in ('unknown','sent','delayed','delivered','bounced','complained','suppressed','failed')),
 add column if not exists delivery_event_at timestamptz,
 add column if not exists delivered_at timestamptz,
 add column if not exists bounced_at timestamptz;
create unique index if not exists harkat_test_sends_provider_id_unique
 on public.harkat_communication_test_sends(provider_message_id)
 where provider_message_id is not null;

create table if not exists public.harkat_communication_test_receipts(
 webhook_event_id text primary key check(length(webhook_event_id) between 3 and 120),
 test_id uuid not null references public.harkat_communication_test_sends(id) on delete cascade,
 provider_message_id text not null check(length(provider_message_id) between 8 and 180),
 event_type text not null check(event_type in (
  'email.sent','email.delivered','email.delivery_delayed','email.bounced',
  'email.complained','email.suppressed','email.failed'
 )),
 occurred_at timestamptz not null,
 received_at timestamptz not null default now()
);
create index if not exists harkat_test_receipts_test_id_idx
 on public.harkat_communication_test_receipts(test_id,occurred_at desc);
alter table public.harkat_communication_test_receipts enable row level security;
revoke all on public.harkat_communication_test_receipts from public,anon,authenticated;
grant select,insert on public.harkat_communication_test_receipts to service_role;

create or replace function public.harkat_record_resend_test_receipt(
 p_event_id text,p_provider_id text,p_email text,p_type text,
 p_occurred timestamptz,p_test_id uuid default null
) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 v_record public.harkat_communication_test_sends%rowtype;
 v_event public.harkat_communication_test_receipts%rowtype;
 v_state text;
 v_rank integer;
 v_current_rank integer;
begin
 if p_event_id is null or length(p_event_id) not between 3 and 120
  or p_provider_id is null or length(p_provider_id) not between 8 and 180
  or p_type not in ('email.sent','email.delivered','email.delivery_delayed',
    'email.bounced','email.complained','email.suppressed','email.failed')
  or p_occurred is null or p_occurred>now()+interval '10 minutes'
  or p_occurred<now()-interval '30 days'
  or lower(btrim(p_email))<>'isaac.garciloga@garciloga.com'
 then raise exception 'INVALID_TEST_RECEIPT'; end if;

 select * into v_event from public.harkat_communication_test_receipts
  where webhook_event_id=p_event_id;
 if found then
  if v_event.provider_message_id<>p_provider_id
   or v_event.event_type<>p_type
   or (p_test_id is not null and v_event.test_id<>p_test_id)
  then raise exception 'TEST_EVENT_ID_CONFLICT'; end if;
  return true;
 end if;

 select * into v_record from public.harkat_communication_test_sends s
  where ((p_test_id is not null and s.id=p_test_id)
     or (s.provider_message_id is not null and s.provider_message_id=p_provider_id))
   and s.recipient_email='isaac.garciloga@garciloga.com'
   and (s.provider_message_id is null or s.provider_message_id=p_provider_id)
  order by case when s.id=p_test_id then 0 else 1 end
  limit 1 for update;
 if not found then return false; end if;

 insert into public.harkat_communication_test_receipts(
  webhook_event_id,test_id,provider_message_id,event_type,occurred_at
 ) values(p_event_id,v_record.id,p_provider_id,p_type,p_occurred);

 v_state:=case p_type
  when 'email.sent' then 'sent'
  when 'email.delivered' then 'delivered'
  when 'email.delivery_delayed' then 'delayed'
  when 'email.bounced' then 'bounced'
  when 'email.complained' then 'complained'
  when 'email.suppressed' then 'suppressed'
  when 'email.failed' then 'failed' end;
 v_rank:=case v_state when 'sent' then 1 when 'delayed' then 2
  when 'delivered' then 3 when 'bounced' then 4 when 'failed' then 4
  when 'suppressed' then 4 when 'complained' then 5 else 0 end;
 v_current_rank:=case v_record.delivery_state
  when 'sent' then 1 when 'delayed' then 2 when 'delivered' then 3
  when 'bounced' then 4 when 'failed' then 4 when 'suppressed' then 4
  when 'complained' then 5 else 0 end;
 update public.harkat_communication_test_sends s
 set provider_message_id=coalesce(s.provider_message_id,p_provider_id),
  state=case when s.state in ('reserved','uncertain') then 'accepted' else s.state end,
  accepted_at=coalesce(s.accepted_at,case when p_type='email.sent' then p_occurred else null end),
  delivery_state=case when v_rank>=v_current_rank then v_state else s.delivery_state end,
  delivery_event_at=greatest(coalesce(s.delivery_event_at,p_occurred),p_occurred),
  delivered_at=case when p_type='email.delivered'
   then coalesce(s.delivered_at,p_occurred) else s.delivered_at end,
  bounced_at=case when p_type='email.bounced'
   then coalesce(s.bounced_at,p_occurred) else s.bounced_at end
 where s.id=v_record.id;
 return true;
end;$$;
revoke all on function public.harkat_record_resend_test_receipt(
 text,text,text,text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.harkat_record_resend_test_receipt(
 text,text,text,text,timestamptz,uuid) to service_role;
comment on table public.harkat_communication_test_receipts is
 'Signed webhook events for owner self-test messages only, without client recipient data.';
commit;
