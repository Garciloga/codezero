-- Post-sale handoff. Runs only from a verified fulfilled receipt; no mail sent here.
begin;
create table public.custom_offer_post_sale (
 offer_id uuid primary key references public.custom_commercial_offer_deliveries(offer_id),
 organization_id uuid not null references public.organizations(id),
 account_id uuid references public.crm_accounts(id),
 crm_state text not null check(crm_state in ('linked','review')),
 crm_reason text,
 welcome_id uuid not null unique default gen_random_uuid(),
 welcome_state text not null default 'pending' check(welcome_state in ('pending','sending','accepted','review','suppressed')),
 provider_id text unique,
 attempts integer not null default 0 check(attempts between 0 and 5),
 send_started_at timestamptz,
 next_attempt_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.custom_offer_post_sale enable row level security;
revoke all on public.custom_offer_post_sale from public,anon,authenticated;
grant select on public.custom_offer_post_sale to service_role;
create function public.custom_offer_prepare_post_sale(p_offer uuid)
returns text language plpgsql security definer set search_path='' as $$
declare d public.custom_commercial_offer_deliveries; o public.custom_commercial_offer_orders;
 q public.custom_commercial_offers; a public.crm_accounts; linked_count int; candidate_count int;
 matched uuid; reason text; handoff public.custom_offer_post_sale;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 select * into o from public.custom_commercial_offer_orders where offer_id=p_offer for update;
 select * into d from public.custom_commercial_offer_deliveries where offer_id=p_offer;
 select * into q from public.custom_commercial_offers where id=p_offer;
 if o.offer_id is null or q.id is null or d.offer_id is null or d.state<>'active' or d.paid_until<=now()
 or o.organization_id<>d.organization_id or not exists(
 select 1 from public.custom_commercial_offer_receipts r where r.stripe_invoice_id=d.stripe_invoice_id
 and r.offer_id=p_offer and r.fulfillment_status='fulfilled')
 then raise exception 'CUSTOM_POST_SALE_UNVERIFIED';end if;
 select * into handoff from public.custom_offer_post_sale where offer_id=p_offer;
 if found then return 'duplicate';end if;
 -- Only a canonical tenant identifier authorizes attachment to an existing account.
 -- Potential name/contact duplicates are queued for human reconciliation, not merged.
 perform pg_advisory_xact_lock(hashtextextended('custom-crm:'||lower(btrim(q.company_name)),0));
 select count(*) into linked_count from public.crm_accounts where organization_id=d.organization_id;
 if linked_count=1 then
  select * into a from public.crm_accounts where organization_id=d.organization_id for update;
  if a.stage='lost' then reason:='CLOSED_LOST_ACCOUNT';else matched:=a.id;end if;
 elsif linked_count>1 then reason:='MULTIPLE_TENANT_ACCOUNTS';
 else
  select count(*) into candidate_count from public.crm_accounts x where
   lower(btrim(x.name))=lower(btrim(q.company_name)) or exists(
   select 1 from public.crm_contacts c where c.account_id=x.id and c.email=q.recipient_email);
  if candidate_count>0 then reason:='POSSIBLE_EXISTING_PROSPECT';
  elsif char_length(q.company_name) not between 2 and 160 then reason:='CRM_NAME_REVIEW';
  else
   insert into public.crm_accounts(name,source,stage,organization_id,expected_seats,expected_mxn_cents,owner_id,closed_at)
   values(q.company_name,'other','won',d.organization_id,q.seats,q.monthly_seat_cents::bigint*q.seats,q.owner_id,now())
   returning id into matched;
  end if;
 end if;
 if matched is not null then
  update public.crm_accounts set stage='won',closed_at=coalesce(closed_at,now()),lost_reason=null,
   expected_seats=q.seats,expected_mxn_cents=q.monthly_seat_cents::bigint*q.seats,updated_at=now()
  where id=matched and organization_id=d.organization_id;
  if not found then raise exception 'CUSTOM_POST_SALE_CRM_MISMATCH';end if;
  if not exists(select 1 from public.crm_contacts where account_id=matched and email=q.recipient_email) then
   insert into public.crm_contacts(account_id,email,relationship_roles) values(matched,q.recipient_email,array['administrator']);
  end if;
  insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
   values(matched,q.owner_id,'note','Contrato personalizado activado tras pago verificado.',
    jsonb_build_object('offer_id',p_offer,'seats',q.seats,'module_keys',d.module_keys));
 end if;
 insert into public.custom_offer_post_sale(offer_id,organization_id,account_id,crm_state,crm_reason)
 values(p_offer,d.organization_id,matched,case when matched is null then 'review' else 'linked' end,reason);
 return case when matched is null then 'review' else 'linked' end;
end $$;
revoke all on function public.custom_offer_prepare_post_sale(uuid) from public,anon,authenticated;
grant execute on function public.custom_offer_prepare_post_sale(uuid) to service_role;
-- Durable pre-send lease. Never automatically retry an ambiguous provider outcome.
create function public.custom_offer_claim_welcome()
returns setof public.custom_offer_post_sale language plpgsql security definer set search_path='' as $$
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 update public.custom_offer_post_sale set welcome_state='review',updated_at=now()
 where welcome_state='sending' and send_started_at<now()-interval '15 minutes';
 return query with job as (
  select p.offer_id from public.custom_offer_post_sale p
  where p.welcome_state='pending' and p.attempts<5 and p.next_attempt_at<=now()
  order by p.created_at limit 1 for update skip locked
 ) update public.custom_offer_post_sale p set welcome_state='sending',attempts=p.attempts+1,
  send_started_at=now(),updated_at=now() from job where p.offer_id=job.offer_id returning p.*;
end $$;
revoke all on function public.custom_offer_claim_welcome() from public,anon,authenticated;
grant execute on function public.custom_offer_claim_welcome() to service_role;
create function public.custom_offer_finish_welcome(p_offer uuid,p_attempt int,p_state text,p_provider text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED';end if;
 if p_state is null or p_state not in ('accepted','review','suppressed','pending')
 or (p_state='accepted' and (p_provider is null or p_provider !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$'))
 or (p_state<>'accepted' and p_provider is not null)
 then raise exception 'CUSTOM_WELCOME_TRANSITION_INVALID';end if;
 update public.custom_offer_post_sale set
 welcome_state=case when p_state='pending' and attempts>=5 then 'review' else p_state end,
 provider_id=p_provider,next_attempt_at=now()+interval '10 minutes',updated_at=now()
 where offer_id=p_offer and welcome_state='sending' and attempts=p_attempt;
 return found;
end $$;
revoke all on function public.custom_offer_finish_welcome(uuid,int,text,text) from public,anon,authenticated;
grant execute on function public.custom_offer_finish_welcome(uuid,int,text,text) to service_role;
commit;
