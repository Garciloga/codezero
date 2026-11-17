begin;
-- Private idempotency ledger: one approved template version per normalized email.
create table public.harkat_commercial_template_sends(
 version text not null check(version ~ '^[a-f0-9]{64}$'),
 email text not null,account_id uuid not null references public.crm_accounts(id),
 actor_id uuid not null references public.profiles(id),
 campaign_id uuid not null unique references public.harkat_communication_campaigns(id),
 created_at timestamptz not null default now(),primary key(version,email)
);
alter table public.harkat_commercial_template_sends enable row level security;
revoke all on public.harkat_commercial_template_sends from public,anon,authenticated;
grant select,insert on public.harkat_commercial_template_sends to service_role;
create unique index harkat_attachment_campaign_path_unique on public.harkat_communication_attachments(campaign_id,storage_path);

create function public.harkat_commercial_template_campaign(
 p_actor uuid,p_account uuid,p_email text,p_version text,p_subject text,p_body text
) returns uuid language plpgsql security invoker set search_path='' as $$
declare existing uuid; created uuid; series uuid; batch integer;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active')
  or p_version is null or p_version !~ '^[a-f0-9]{64}$'
  or length(p_subject) not between 3 and 180 or length(p_body) not between 10 and 12000
  then raise exception 'INVALID_TEMPLATE_OR_OWNER'; end if;
 p_email:=lower(btrim(p_email));
 if p_email is null or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  or length(p_email)>254 then raise exception 'INVALID_EMAIL'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_version||':'||p_email,0));
 select campaign_id into existing from public.harkat_commercial_template_sends
  where version=p_version and email=p_email;
 if found then
  if not exists(select 1 from public.harkat_commercial_template_sends
    where campaign_id=existing and actor_id=p_actor and account_id=p_account)
   then raise exception 'TEMPLATE_ALREADY_RESERVED'; end if;
  return existing;
 end if;
 if not exists(select 1 from public.crm_accounts a
  join public.crm_contacts c on c.account_id=a.id and lower(btrim(c.email))=p_email
  join public.harkat_communication_preferences pref on pref.email=p_email
  join public.harkat_communication_account_locales g on g.account_id=a.id and g.locale='es'
  where a.id=p_account and a.stage not in ('won','lost','on_hold','nurture')
  and not exists(select 1 from public.crm_outbound_account_archives ar where ar.account_id=a.id)
  and pref.marketing_opt_in_at is not null and pref.marketing_consent_source is not null
  and pref.marketing_opt_out_at is null and pref.blocked_at is null)
  then raise exception 'TEMPLATE_NOT_ELIGIBLE'; end if;
 series:=substr(p_version,1,32)::uuid;
 perform pg_advisory_xact_lock(hashtextextended(series::text,0));
 select coalesce(max(batch_number),0)+1 into batch from public.harkat_communication_campaigns where batch_series_id=series;
 -- Also honor recipients frozen in any earlier campaign of this template series.
 if exists(select 1 from public.harkat_communication_campaigns c
  join public.harkat_communication_recipients r on r.campaign_id=c.id
  where c.batch_series_id=series and lower(btrim(r.email))=p_email
   and c.status in ('prepared','queued','paused','completed'))then raise exception 'TEMPLATE_ALREADY_SENT';end if;
 insert into public.harkat_communication_campaigns(created_by,audience,category,title,subject,body,
  target_locale,target_country_code,status,batch_series_id,batch_number)
 values(p_actor,'prospects','marketing','Presentación comercial individual',p_subject,p_body,'es',null,'draft',series,batch)
 returning id into created;
 insert into public.harkat_commercial_template_sends(version,email,account_id,actor_id,campaign_id)
 values(p_version,p_email,p_account,p_actor,created);
 return created;
end;$$;
revoke all on function public.harkat_commercial_template_campaign(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.harkat_commercial_template_campaign(uuid,uuid,text,text,text,text) to service_role;

create function public.harkat_finalize_commercial_template(
 p_actor uuid,p_campaign uuid,p_version text,p_subject text,p_body text,p_files jsonb
) returns text language plpgsql security invoker set search_path='' as $$
declare reservation public.harkat_commercial_template_sends%rowtype;
 campaign public.harkat_communication_campaigns%rowtype; geo public.harkat_communication_account_locales%rowtype; n integer;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active')then raise exception 'INVALID_OWNER';end if;
 select * into reservation from public.harkat_commercial_template_sends
  where campaign_id=p_campaign and actor_id=p_actor and version=p_version for update;
 if not found then raise exception 'INVALID_TEMPLATE';end if;
 select * into campaign from public.harkat_communication_campaigns where id=p_campaign for update;
 if campaign.created_by<>p_actor or campaign.audience<>'prospects' or campaign.category<>'marketing'
  or campaign.subject is distinct from p_subject or campaign.body is distinct from p_body
  or campaign.target_locale is distinct from 'es' or campaign.target_country_code is not null
  then raise exception 'TEMPLATE_CHANGED';end if;
 if campaign.status in ('queued','paused','completed')then return campaign.status;end if;
 if campaign.status<>'draft' then raise exception 'INVALID_TEMPLATE_STATE';end if;
 if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files)<>8
  or (select count(distinct f->>'filename') from jsonb_array_elements(p_files) f)<>8
  or (select count(*) from public.harkat_communication_attachments where campaign_id=p_campaign)<>8
  or (select count(*) from public.harkat_communication_attachments where campaign_id=p_campaign and mime_type='application/pdf' and not is_inline)<>1
  or exists(select 1 from jsonb_to_recordset(p_files) as f(filename text,mime_type text,file_size bigint,is_inline boolean,content_id text,storage_path text)
    where not exists(select 1 from public.harkat_communication_attachments a where a.campaign_id=p_campaign
     and a.filename=f.filename and a.mime_type=f.mime_type and a.file_size=f.file_size and a.is_inline=f.is_inline
     and a.content_id is not distinct from f.content_id and a.storage_path=f.storage_path))
  then raise exception 'TEMPLATE_FILES_CHANGED';end if;
 if exists(select 1 from public.crm_accounts where id=reservation.account_id and stage in ('on_hold','nurture'))
  then raise exception 'TEMPLATE_NOT_ELIGIBLE';end if;
 select * into geo from public.harkat_communication_account_locales where account_id=reservation.account_id and locale='es';
 if not found then raise exception 'TEMPLATE_LANGUAGE_NOT_VERIFIED';end if;
 n:=public.harkat_prepare_communication(p_campaign,p_actor,jsonb_build_array(jsonb_build_object(
  'account_id',reservation.account_id,'email',reservation.email,'contact_name',null,'country_code',geo.country_code,'locale',geo.locale)));
 if n<>1 then raise exception 'TEMPLATE_PREPARE_FAILED';end if;
 n:=public.harkat_queue_communication(p_campaign,p_actor,now());
 if n<>1 then raise exception 'TEMPLATE_QUEUE_FAILED';end if;
 return 'queued';
end;$$;
revoke all on function public.harkat_finalize_commercial_template(uuid,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.harkat_finalize_commercial_template(uuid,uuid,text,text,text,jsonb) to service_role;
create or replace function public.harkat_delivery_eligible(p_job uuid)
 returns boolean language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare v_valid boolean;
begin
 -- QA environments can lag canonical CRM archive migrations. A missing
 -- archive ledger MUST disable delivery rather than bypass exclusions.
 if to_regclass('public.crm_outbound_account_archives') is null then return false; end if;
 execute $eligibility$
select exists(
  select 1 from public.harkat_communication_delivery_jobs j
  join public.harkat_communication_recipients r on r.id=j.recipient_id
  join public.harkat_communication_campaigns c on c.id=j.campaign_id
  join public.crm_accounts a on a.id=r.account_id
  left join public.organizations o on o.id=a.organization_id
  left join public.harkat_communication_preferences p on p.email=r.email
  where j.id=$1 and j.campaign_id=r.campaign_id
   and c.status='queued' and c.run_after<=now()
   and (not exists(select 1 from public.harkat_commercial_template_sends t where t.campaign_id=c.id) or a.stage not in ('on_hold','nurture'))
   and not exists(select 1 from public.crm_outbound_account_archives ar where ar.account_id=a.id)
   and exists(select 1 from public.crm_contacts ct
    where ct.account_id=a.id and lower(btrim(ct.email))=r.email)
   and p.blocked_at is null
   and (c.category in ('service_notice','critical_incident')
     or (p.marketing_opt_in_at is not null and p.marketing_consent_source is not null
      and p.marketing_opt_out_at is null))
   and (
    (c.audience='lost' and a.stage='lost')
    or (c.audience='prospects' and a.stage not in ('won','lost'))
    or (c.audience='churn' and a.stage='won' and o.active=false)
    or (c.audience='clients' and a.stage='won' and o.active=true and
     (exists(select 1 from public.organization_contracts cc where cc.organization_id=a.organization_id
       and cc.active and (cc.valid_until at time zone 'America/Mexico_City')::date
         >= (now() at time zone 'America/Mexico_City')::date)))
   )
 );
 $eligibility$ into v_valid using p_job;
 return coalesce(v_valid,false);
end;$$;

create function public.harkat_claim_commercial_template_job(
 p_campaign uuid,p_actor uuid,p_daily_cap integer default 100
) returns table(job_id uuid,lease_token uuid,recipient_id uuid,campaign_id uuid)
language plpgsql security invoker set search_path=public,pg_temp as $$
declare day date; used integer; j record; token uuid; picked integer:=0;
begin
 if p_daily_cap<1 or p_daily_cap>100 then
  raise exception 'INVALID_DISPATCH_LIMIT'; end if;
 if not exists(select 1 from public.profiles p join public.harkat_commercial_template_sends s on s.actor_id=p.id where p.id=p_actor and p.role='owner' and p.status='active' and s.campaign_id=p_campaign) then raise exception 'INVALID_TEMPLATE_OR_OWNER';end if;
 day:=(now() at time zone 'America/Mexico_City')::date;
 insert into public.harkat_communication_dispatch_quotas(day_mx,reservations)
 values(day,0) on conflict(day_mx) do nothing;
 select reservations into used from public.harkat_communication_dispatch_quotas
  where day_mx=day for update;
 if used>=p_daily_cap then return; end if;
 for j in
  select d.id,d.recipient_id,d.campaign_id from public.harkat_communication_delivery_jobs d
  join public.harkat_communication_campaigns c on c.id=d.campaign_id
  where d.campaign_id=p_campaign and c.created_by=p_actor and c.recipient_count=1 and d.state in ('queued','retry') and d.attempts<3
   and d.next_attempt_at<=now() and c.status='queued'
   and c.run_after<=now()
  order by d.created_at,d.id
  limit least(1,p_daily_cap-used)
  for update of d skip locked
 loop
  if not public.harkat_delivery_eligible(j.id) then
   update public.harkat_communication_delivery_jobs
   set state='suppressed',last_error_code='NO_LONGER_ELIGIBLE',updated_at=now()
   where id=j.id;
   continue;
  end if;
  token:=gen_random_uuid();
  update public.harkat_communication_delivery_jobs
   set state='claimed',claim_token=token,claimed_at=now(),
    attempts=attempts+1,updated_at=now() where id=j.id;
  used:=used+1;picked:=picked+1;
  update public.harkat_communication_dispatch_quotas
   set reservations=used,updated_at=now() where day_mx=day;
  job_id:=j.id;lease_token:=token;recipient_id:=j.recipient_id;campaign_id:=j.campaign_id;
  return next;
 end loop;
end;$$;
revoke all on function public.harkat_claim_commercial_template_job(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.harkat_claim_commercial_template_job(uuid,uuid,integer) to service_role;
commit;
