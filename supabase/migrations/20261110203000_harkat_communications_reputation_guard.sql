-- Preserve signed early delivery receipts and protect campaign reputation.
begin;

create or replace function public.harkat_finish_communication_job(
 p_job uuid,p_lease uuid,p_state text,p_provider_message_id text default null,
 p_error_code text default null
) returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare n integer;
begin
 if p_state not in ('accepted','uncertain','suppressed','retry') or
  (p_state='accepted' and (p_provider_message_id is null or length(p_provider_message_id)<6))
 then raise exception 'INVALID_FINAL_STATE'; end if;

 -- A trusted signed webhook may have already associated the provider ID
 -- while the job was claimed. Never erase that evidence on a timeout.
 update public.harkat_communication_delivery_jobs j
 set state=case
    when p_state='uncertain' and j.provider_message_id is not null
      and j.delivery_state<>'unknown' then 'accepted'
    else p_state end,
  claim_token=null,
  provider_message_id=case
    when p_state='accepted' then p_provider_message_id
    else j.provider_message_id end,
  last_error_code=left(p_error_code,100),
  accepted_at=case
    when p_state='accepted' then now()
    when p_state='uncertain' and j.provider_message_id is not null
      and j.delivery_state<>'unknown' then coalesce(j.accepted_at,now())
    else j.accepted_at end,
  next_attempt_at=case when p_state='retry'
    then now()+interval '60 minutes' else next_attempt_at end,
  updated_at=now()
 where j.id=p_job and j.claim_token=p_lease and j.state='claimed'
  and (p_state<>'accepted' or j.provider_message_id is null
    or j.provider_message_id=p_provider_message_id);
 get diagnostics n=row_count;
 return n=1;
end;$$;
revoke all on function public.harkat_finish_communication_job(uuid,uuid,text,text,text)
 from public,anon,authenticated;
grant execute on function public.harkat_finish_communication_job(uuid,uuid,text,text,text)
 to service_role;

-- Stop further picks if a Harkat campaign generates a spam complaint.
-- This changes only that campaign and never touches other email services.
create or replace function public.harkat_guard_campaign_reputation()
 returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_campaign uuid; v_hard_bounces integer;
begin
 if new.event_type not in ('email.complained','email.bounced') then return new; end if;
 select j.campaign_id into v_campaign from public.harkat_communication_delivery_jobs j
  where j.id=new.job_id;
 if v_campaign is null then return new; end if;
 if new.event_type='email.complained' then
  update public.harkat_communication_campaigns
   set status='paused',updated_at=now()
   where id=v_campaign and status='queued';
 elsif new.permanent_bounce then
  select count(*) into v_hard_bounces
   from public.harkat_communication_delivery_receipts r
   join public.harkat_communication_delivery_jobs j on j.id=r.job_id
   where j.campaign_id=v_campaign and r.permanent_bounce;
  if v_hard_bounces>=2 then
   update public.harkat_communication_campaigns
    set status='paused',updated_at=now()
    where id=v_campaign and status='queued';
  end if;
 end if;
 return new;
end;$$;
revoke all on function public.harkat_guard_campaign_reputation()
 from public,anon,authenticated;
drop trigger if exists harkat_guard_campaign_reputation_on_receipt
 on public.harkat_communication_delivery_receipts;
create trigger harkat_guard_campaign_reputation_on_receipt
 after insert on public.harkat_communication_delivery_receipts
 for each row execute function public.harkat_guard_campaign_reputation();
commit;
