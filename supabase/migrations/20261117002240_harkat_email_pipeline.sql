-- Prospects: verified send -> contacting; verified human reply -> contacted.
-- No backfill, provider calls, schedules or delivery activation.
begin;
alter table public.harkat_communication_delivery_jobs add column if not exists outbound_message_id text;
create unique index if not exists harkat_outbound_message_id_unique
 on public.harkat_communication_delivery_jobs(outbound_message_id) where outbound_message_id is not null;
create table public.harkat_verified_replies(
 message_id text primary key check(length(message_id) between 3 and 300),
 job_id uuid not null references public.harkat_communication_delivery_jobs(id) on delete cascade,
 in_reply_to text not null check(length(in_reply_to) between 3 and 300),
 received_at timestamptz not null,
 recorded_at timestamptz not null default now()
);
alter table public.harkat_verified_replies enable row level security;
revoke all on public.harkat_verified_replies from public,anon,authenticated;
grant select,insert on public.harkat_verified_replies to service_role;
create table public.harkat_pipeline_events(
 event_key text primary key,
 job_id uuid not null references public.harkat_communication_delivery_jobs(id) on delete cascade,
 account_id uuid references public.crm_accounts(id) on delete set null,
 event_kind text not null check(event_kind in ('sent','reply')),
 from_stage text not null,to_stage text not null,changed boolean not null,
 created_at timestamptz not null default now()
);
alter table public.harkat_pipeline_events enable row level security;
revoke all on public.harkat_pipeline_events from public,anon,authenticated;
grant select,insert on public.harkat_pipeline_events to service_role;

create function codezero_private.harkat_advance_pipeline(p_job uuid,p_kind text,p_evidence text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v record; a public.crm_accounts%rowtype; target text; key text;
begin
 if p_kind not in ('sent','reply') then return false; end if;
 select j.id,j.state,j.delivery_state,j.provider_message_id,r.account_id,c.created_by
 into v from public.harkat_communication_delivery_jobs j
 join public.harkat_communication_recipients r on r.id=j.recipient_id and r.campaign_id=j.campaign_id
 join public.harkat_communication_campaigns c on c.id=j.campaign_id
 join public.profiles p on p.id=c.created_by and p.role='owner' and p.status='active'
 where j.id=p_job and r.account_id is not null and c.audience='prospects' and c.category='marketing';
 if not found then return false; end if;
 if exists(select 1 from public.crm_outbound_account_archives where account_id=v.account_id) then return false; end if;
 if p_kind='sent' and (v.provider_message_id is null or
   (v.state<>'accepted' and v.delivery_state not in ('sent','delivered'))) then return false; end if;
 if p_kind='reply' and not exists(select 1 from public.harkat_verified_replies
   where message_id=p_evidence and job_id=p_job) then return false; end if;
 key:=p_kind||':'||p_job::text;
 select * into a from public.crm_accounts where id=v.account_id for update;
 if not found or exists(select 1 from public.harkat_pipeline_events where event_key=key) then return false; end if;
 target:=a.stage;
 if p_kind='sent' and a.stage='lead' then target:='contacting'; end if;
 if p_kind='reply' and a.stage in ('lead','contacting') then target:='contacted'; end if;
 insert into public.harkat_pipeline_events(event_key,job_id,account_id,event_kind,from_stage,to_stage,changed)
 values(key,p_job,a.id,p_kind,a.stage,target,target<>a.stage);
 if target=a.stage then return false; end if;
 update public.crm_accounts set stage=target,updated_at=now() where id=a.id and stage=a.stage;
 insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
 values(a.id,v.created_by,'stage_change',
   case when p_kind='sent' then 'Correo enviado confirmado por proveedor; pendiente respuesta.' else 'Respuesta humana verificada del hilo de correo.' end,
   jsonb_build_object('from',a.stage,'to',target,'source','harkat_email_pipeline','job_id',p_job,'evidence',p_evidence));
 return true;
end;$$;
revoke all on function codezero_private.harkat_advance_pipeline(uuid,text,text) from public,anon,authenticated;
grant execute on function codezero_private.harkat_advance_pipeline(uuid,text,text) to service_role;

create function codezero_private.harkat_pipeline_on_send() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.provider_message_id is not null and
   (new.state='accepted' or new.delivery_state in ('sent','delivered')) then
  perform codezero_private.harkat_advance_pipeline(new.id,'sent',new.provider_message_id);
 end if;
 return new;
end;$$;
revoke all on function codezero_private.harkat_pipeline_on_send() from public,anon,authenticated;
grant execute on function codezero_private.harkat_pipeline_on_send() to service_role;
create trigger harkat_pipeline_after_send after update of state,delivery_state
 on public.harkat_communication_delivery_jobs for each row
 execute function codezero_private.harkat_pipeline_on_send();

-- Only the trusted backend can register a provider-returned RFC Message-ID.
create function public.harkat_register_outbound_thread(p_job uuid,p_provider text,p_message text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if p_message is null or length(p_message) not between 3 and 300 or p_message !~ '^<[^[:space:]<>]+@[^[:space:]<>]+>$' then return false; end if;
 update public.harkat_communication_delivery_jobs set outbound_message_id=p_message
 where id=p_job and provider_message_id=p_provider and (state='accepted' or delivery_state in ('sent','delivered'))
 and (outbound_message_id is null or outbound_message_id=p_message);
 get diagnostics n=row_count;return n=1;
end;$$;
revoke all on function public.harkat_register_outbound_thread(uuid,text,text) from public,anon,authenticated;
grant execute on function public.harkat_register_outbound_thread(uuid,text,text) to service_role;

-- The authenticated mailbox adapter must assert sender authentication and
-- reject auto replies BEFORE invoking this routine. No subject/body matching.
create function public.harkat_record_verified_reply(
 p_message text,p_from text,p_mailbox text,p_in_reply_to text,p_received timestamptz,
 p_sender_authenticated boolean,p_automatic boolean
) returns boolean language plpgsql security invoker set search_path='' as $$
declare v record; prior public.harkat_verified_replies%rowtype;
begin
 if p_sender_authenticated is distinct from true or p_automatic is distinct from false
  or p_mailbox is distinct from 'isaac.garciloga@garciloga.com'
  or p_message is null or length(p_message) not between 3 and 300
  or p_message !~ '^<[^[:space:]<>]+@[^[:space:]<>]+>$'
  or p_in_reply_to is null or length(p_in_reply_to)>300
  or p_received is null or p_received>now()+interval '5 minutes'
 then return false; end if;
 select j.id,j.created_at into v
 from public.harkat_communication_delivery_jobs j
 join public.harkat_communication_recipients r on r.id=j.recipient_id and r.campaign_id=j.campaign_id
 where j.outbound_message_id=p_in_reply_to and r.email=lower(btrim(p_from))
 and (j.state='accepted' or j.delivery_state in ('sent','delivered')) for update of j;
 if not found or p_received<v.created_at then return false; end if;
 select * into prior from public.harkat_verified_replies where message_id=p_message;
 if found then
  if prior.job_id<>v.id or prior.in_reply_to<>p_in_reply_to then raise exception 'REPLY_ID_CONFLICT'; end if;
  return true;
 end if;
 insert into public.harkat_verified_replies(message_id,job_id,in_reply_to,received_at)
 values(p_message,v.id,p_in_reply_to,p_received);
 perform codezero_private.harkat_advance_pipeline(v.id,'reply',p_message);
 return true;
end;$$;
revoke all on function public.harkat_record_verified_reply(text,text,text,text,timestamptz,boolean,boolean) from public,anon,authenticated;
grant execute on function public.harkat_record_verified_reply(text,text,text,text,timestamptz,boolean,boolean) to service_role;
commit;
