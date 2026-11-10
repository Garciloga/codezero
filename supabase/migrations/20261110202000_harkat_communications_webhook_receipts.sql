-- Harkat Resend webhook receipts: own-only, provider-verified, idempotent.
-- No provider calls or schedules are introduced by this migration.
begin;

alter table public.harkat_communication_delivery_jobs
 add column if not exists delivery_state text not null default 'unknown'
  check(delivery_state in ('unknown','sent','delayed','delivered','bounced','complained','suppressed','failed')),
 add column if not exists delivery_event_at timestamptz,
 add column if not exists delivered_at timestamptz,
 add column if not exists bounced_at timestamptz,
 add column if not exists complained_at timestamptz;

create table if not exists public.harkat_communication_delivery_receipts(
 webhook_event_id text primary key
  check(length(webhook_event_id) between 3 and 120),
 job_id uuid not null references public.harkat_communication_delivery_jobs(id) on delete cascade,
 provider_message_id text not null check(length(provider_message_id) between 8 and 180),
 recipient_email text not null check(length(recipient_email) between 5 and 254),
 event_type text not null check(event_type in (
  'email.sent','email.delivered','email.delivery_delayed','email.bounced',
  'email.complained','email.suppressed','email.failed'
 )),
 occurred_at timestamptz not null,
 received_at timestamptz not null default now(),
 permanent_bounce boolean not null default false
);
create index if not exists harkat_receipt_by_provider_idx
 on public.harkat_communication_delivery_receipts(provider_message_id,occurred_at);
alter table public.harkat_communication_delivery_receipts enable row level security;
revoke all on public.harkat_communication_delivery_receipts from public,anon,authenticated;
grant select,insert on public.harkat_communication_delivery_receipts to service_role;

-- Only server-side service_role can record an event AFTER the existing
-- webhook endpoint validates the raw-body Svix signature.
create or replace function public.harkat_record_resend_receipt(
 p_event_id text,p_provider_id text,p_email text,p_type text,
 p_occurred timestamptz,p_job uuid default null,p_permanent_bounce boolean default false
) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 v_job record;
 v_email text;
 v_existing public.harkat_communication_delivery_receipts%rowtype;
 v_state text;
 v_priority integer;
 v_current_priority integer;
begin
 if p_event_id is null or length(p_event_id) not between 3 and 120
  or p_provider_id is null or length(p_provider_id) not between 8 and 180
  or p_type not in ('email.sent','email.delivered','email.delivery_delayed','email.bounced',
      'email.complained','email.suppressed','email.failed')
  or p_occurred is null or p_occurred>now()+interval '10 minutes'
  or p_occurred<now()-interval '30 days'
 then raise exception 'INVALID_RECEIPT'; end if;
 v_email:=lower(btrim(p_email));
 if length(v_email) not between 5 and 254 or v_email !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
 then raise exception 'INVALID_RECEIPT_EMAIL'; end if;
 -- Unique event IDs make provider retries harmless, while refusing to
 -- silently treat a colliding event with different content as the same.
 select * into v_existing from public.harkat_communication_delivery_receipts
  where webhook_event_id=p_event_id;
 if found then
  if v_existing.provider_message_id<>p_provider_id or v_existing.recipient_email<>v_email
   or v_existing.event_type<>p_type then raise exception 'EVENT_ID_CONFLICT'; end if;
  return true;
 end if;

 select j.id,j.provider_message_id,j.state,r.email
 into v_job
 from public.harkat_communication_delivery_jobs j
 join public.harkat_communication_recipients r on r.id=j.recipient_id
 where ((p_job is not null and j.id=p_job) or
        (j.provider_message_id is not null and j.provider_message_id=p_provider_id))
   and r.email=v_email
   and (j.provider_message_id is null or j.provider_message_id=p_provider_id)
   and j.state in ('claimed','accepted','uncertain')
 order by case when j.id=p_job then 0 else 1 end
 limit 1 for update of j;
 if not found then return false; end if;

 insert into public.harkat_communication_delivery_receipts(
  webhook_event_id,job_id,provider_message_id,recipient_email,event_type,occurred_at,permanent_bounce
 ) values(p_event_id,v_job.id,p_provider_id,v_email,p_type,p_occurred,p_permanent_bounce)
 on conflict (webhook_event_id) do nothing;

 v_state:=case p_type
  when 'email.sent' then 'sent'
  when 'email.delivery_delayed' then 'delayed'
  when 'email.delivered' then 'delivered'
  when 'email.bounced' then 'bounced'
  when 'email.complained' then 'complained'
  when 'email.suppressed' then 'suppressed'
  when 'email.failed' then 'failed' end;
 v_priority:=case v_state when 'sent' then 1 when 'delayed' then 2
  when 'delivered' then 3 when 'bounced' then 4 when 'suppressed' then 4
  when 'failed' then 4 when 'complained' then 5 else 0 end;
 update public.harkat_communication_delivery_jobs j
 set provider_message_id=coalesce(j.provider_message_id,p_provider_id),
  delivery_state=case
    when v_priority>=
     (case j.delivery_state when 'sent' then 1 when 'delayed' then 2
      when 'delivered' then 3 when 'bounced' then 4 when 'suppressed' then 4
      when 'failed' then 4 when 'complained' then 5 else 0 end)
    and (j.delivery_event_at is null or p_occurred>=j.delivery_event_at)
    then v_state else j.delivery_state end,
  delivery_event_at=greatest(coalesce(j.delivery_event_at,p_occurred),p_occurred),
  delivered_at=case when p_type='email.delivered'
    then coalesce(j.delivered_at,p_occurred) else j.delivered_at end,
  bounced_at=case when p_type='email.bounced'
    then coalesce(j.bounced_at,p_occurred) else j.bounced_at end,
  complained_at=case when p_type='email.complained'
    then coalesce(j.complained_at,p_occurred) else j.complained_at end,
  updated_at=now()
 where j.id=v_job.id;
 -- A permanent bounce, suppression or complaint is a safety event for
 -- future campaigns, even if an individual send was already accepted.
 if p_type in ('email.suppressed','email.complained') or p_permanent_bounce then
  insert into public.harkat_communication_preferences(email,blocked_at,marketing_opt_out_at,updated_at)
   values(v_email,now(),
    case when p_type='email.complained' then now() else null end,now())
  on conflict(email) do update
   set blocked_at=coalesce(public.harkat_communication_preferences.blocked_at,excluded.blocked_at),
       marketing_opt_out_at=case
        when p_type='email.complained'
         then coalesce(public.harkat_communication_preferences.marketing_opt_out_at,now())
        else public.harkat_communication_preferences.marketing_opt_out_at end,
       updated_at=now();
 end if;
 return true;
end;$$;
revoke all on function public.harkat_record_resend_receipt(
 text,text,text,text,timestamptz,uuid,boolean) from public,anon,authenticated;
grant execute on function public.harkat_record_resend_receipt(
 text,text,text,text,timestamptz,uuid,boolean) to service_role;

comment on table public.harkat_communication_delivery_receipts is
 'Idempotent, verified Resend delivery events for Harkat only. No raw webhook bodies or untrusted signatures are stored.';
commit;
