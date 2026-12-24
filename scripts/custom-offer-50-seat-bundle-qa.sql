-- QA ONLY: synthetic payment proof; not a signed Stripe webhook test.
-- Validated in garciloga-qa; no durable fixture records or real payments.
begin;
-- QA-only, run within a transaction that MUST be rolled back. No Stripe API
-- calls, no emails, no production data. Reuses existing verified QA actors
-- but never changes their permanent memberships or licenses.
create temporary table custom_offer_qa_fixture(owner_id uuid,actor_id uuid,recipient text,offer_id uuid,module_key text,token_hash text) on commit drop;
insert into custom_offer_qa_fixture
select i.platform_owner_id,a.id,lower(a.email),gen_random_uuid(),m.module_key,m.token_hash
from public.platform_internal_organizations i
cross join lateral (select u.id,u.email from auth.users u join public.profiles p on p.id=u.id
 where p.status='active' and p.role<>'owner' and u.email_confirmed_at is not null order by u.id limit 1) a
cross join (values('time_off',repeat('a',64)),('performance',repeat('b',64))) m(module_key,token_hash)
where i.enabled and codezero_private.custom_offer_owner(i.platform_owner_id);
do $$ begin
 if (select count(*) from custom_offer_qa_fixture)<>2 then raise exception 'QA_FIXTURE_ACTORS_MISSING';end if;
end $$;
insert into public.custom_offer_module_releases(module_key,mapping_kind,catalog_key,entitlement_keys,version,evidence_ref,verified_by)
select x.module_key,x.mapping_kind,x.catalog_key,x.entitlement_keys,'qa-rollback-fixture','QA rollback synthetic evidence',f.owner_id
from (select distinct owner_id from custom_offer_qa_fixture) f
cross join (values('organization','structural',null::text,'{}'::text[]),
 ('time_off','entitlement','time_off',array['time_off']),
 ('time_tracking','entitlement','time_tracking',array['time_tracking']),
 ('performance','entitlement','performance_reviews',array['performance_reviews'])) x(module_key,mapping_kind,catalog_key,entitlement_keys);
insert into public.custom_commercial_offers(id,owner_id,company_name,recipient_email,core_modules,extra_modules,monthly_seat_cents,seats,expires_at)
select offer_id,owner_id,'QA rollback fixture '||module_key,recipient,array['organization'],array['time_off','time_tracking','performance'],8900,50,now()+interval '3 days'
from custom_offer_qa_fixture;
grant select on custom_offer_qa_fixture to service_role;
create temporary table custom_offer_qa_results(offer_id uuid,organization_id uuid,actor_id uuid,module_key text) on commit drop;
grant select,insert on custom_offer_qa_results to service_role;

set local role service_role;
do $qa$
declare f record; o public.custom_commercial_offer_orders; resumed public.custom_commercial_offer_orders; suffix text; result text; billing text; subtotal bigint; gross bigint; coverage timestamptz;
begin
 for f in select * from custom_offer_qa_fixture loop
  suffix:=replace(f.offer_id::text,'-','');
  if public.custom_offer_certify(f.offer_id,f.owner_id,'qa-fixture')<>f.offer_id then raise exception 'QA_CERTIFY_FAILED';end if;
  if public.custom_offer_issue(f.offer_id,f.owner_id,f.token_hash)<>f.offer_id then raise exception 'QA_ISSUE_FAILED';end if;
  if public.custom_offer_claim(f.token_hash,f.actor_id)<>f.offer_id then raise exception 'QA_CLAIM_FAILED';end if;
  billing:=case when f.module_key='performance' then 'year' else 'month' end;
  subtotal:=445000*case when billing='year' then 12 else 1 end;
  gross:=subtotal*116/100;
  coverage:=now()+case when billing='year' then interval '1 year' else interval '1 month' end;
  o:=public.custom_offer_reserve_new(f.offer_id,f.actor_id,billing,'qa-terms');
  resumed:=public.custom_offer_reserve_new(f.offer_id,f.actor_id,billing,'qa-terms');
  if resumed.organization_id<>o.organization_id or resumed.billing_interval<>billing then raise exception 'QA_RESERVATION_NOT_IDEMPOTENT';end if;
  begin
   perform public.custom_offer_reserve_new(f.offer_id,f.actor_id,case when billing='year' then 'month' else 'year' end,'qa-terms');
   raise exception 'QA_SECOND_BILLING_INTERVAL_ALLOWED';
  exception when others then
   if sqlerrm<>'CUSTOM_OFFER_ORDER_CONFLICT' then raise;end if;
  end;
  if not o.new_tenant or o.state<>'reserved' then raise exception 'QA_RESERVE_FAILED';end if;
  if exists(select 1 from public.organizations where id=o.organization_id and active) then raise exception 'QA_PREPAYMENT_ACTIVE';end if;
  perform public.custom_offer_attach_checkout(f.offer_id,f.actor_id,o.organization_id,'price_qa_'||suffix,'cs_qa_'||suffix);
  perform public.custom_offer_bind_subscription(f.offer_id,o.organization_id,'cs_qa_'||suffix,'price_qa_'||suffix,'sub_qa_'||suffix,'cus_qa_'||suffix);
  result:=public.custom_offer_record_paid(f.offer_id,o.organization_id,'in_qa_'||suffix,'evt_qa_'||suffix,
   extract(epoch from now())::bigint,'sub_qa_'||suffix,'cus_qa_'||suffix,'price_qa_'||suffix,50,subtotal,gross,gross,coverage);
  if result<>'recorded_pending_fulfillment' then raise exception 'QA_RECEIPT_FAILED';end if;
  begin
   perform public.custom_offer_fulfill_paid(f.offer_id,'in_qa_'||suffix);
   raise exception 'QA_UNPROVEN_PAYMENT_GRANTED';
  exception when others then
   if sqlerrm<>'CUSTOM_FINANCIAL_REVIEW_REQUIRED' then raise;end if;
  end;
  perform public.custom_offer_record_proof(f.offer_id,'in_qa_'||suffix,'pi_qa_'||suffix,'ch_qa_'||suffix,gross);
  -- An unresolved financial incident must block delivery despite a captured
  -- payment proof. Synthetic resolution is confined to the rollback fixture.
  if public.custom_offer_record_incident(f.offer_id,'in_qa_'||suffix,'ch_qa_'||suffix,
   'evt_qa_incident_'||suffix,'dispute','needs_response',gross)<>'recorded'
   then raise exception 'QA_INCIDENT_RECORD_FAILED';end if;
  begin
   perform public.custom_offer_fulfill_paid(f.offer_id,'in_qa_'||suffix);
   raise exception 'QA_OPEN_INCIDENT_GRANTED';
  exception when others then
   if sqlerrm<>'CUSTOM_FINANCIAL_REVIEW_REQUIRED' then raise;end if;
  end;
  if public.custom_offer_resolve_incidents(f.offer_id,f.owner_id,'ch_qa_'||suffix,
   'payment_restored','QA synthetic resolution only',array['evt_qa_incident_'||suffix])<>1
   then raise exception 'QA_INCIDENT_RESOLUTION_FAILED';end if;
  -- A release may be revoked while Stripe Checkout is still open.
  execute 'reset role';
  update public.custom_offer_module_releases set revoked_at=now() where module_key=f.module_key;
  execute 'set local role service_role';
  begin
   perform public.custom_offer_fulfill_paid(f.offer_id,'in_qa_'||suffix);
   raise exception 'QA_REVOKED_RELEASE_GRANTED';
  exception when others then
   if sqlerrm<>'CUSTOM_DELIVERY_RELEASE_CHANGED' then raise;end if;
  end;
  execute 'reset role';
  update public.custom_offer_module_releases set revoked_at=null where module_key=f.module_key;
  execute 'set local role service_role';
  result:=public.custom_offer_fulfill_paid(f.offer_id,'in_qa_'||suffix);
  if result<>'fulfilled' then raise exception 'QA_FULFILL_FAILED';end if;
  if public.custom_offer_fulfill_paid(f.offer_id,'in_qa_'||suffix)<>'duplicate' then raise exception 'QA_IDEMPOTENCY_FAILED';end if;
  -- Harkat must either attach the exact tenant or queue a possible duplicate.
  result:=public.custom_offer_prepare_post_sale(f.offer_id);
  if result not in ('linked','review') then raise exception 'QA_POST_SALE_STATE';end if;
  if not exists(select 1 from public.custom_offer_post_sale where offer_id=f.offer_id and organization_id=o.organization_id
    and crm_state=result and welcome_state='pending' and attempts=0) then raise exception 'QA_POST_SALE_HANDOFF';end if;
  if public.custom_offer_prepare_post_sale(f.offer_id)<>'duplicate' then raise exception 'QA_POST_SALE_IDEMPOTENCY';end if;
  -- Failure does not shorten or extend a previously purchased term.
  if public.custom_offer_apply_lifecycle(f.offer_id,'sub_qa_'||suffix,'cus_qa_'||suffix,'evt_qa_fail_'||suffix,
   extract(epoch from now())::bigint+1,'payment_failed')<>'past_due' then raise exception 'QA_PAYMENT_FAILED_STATE';end if;
  if (select paid_until from public.custom_commercial_offer_orders where offer_id=f.offer_id) is distinct from coverage then
   raise exception 'QA_UNPAID_EXTENSION';end if;
  -- A renewal requires new invoice and payment evidence and retains the exact scope.
  coverage:=coverage+case when billing='year' then interval '1 year' else interval '1 month' end;
  result:=public.custom_offer_record_paid(f.offer_id,o.organization_id,'in_qa_renew_'||suffix,'evt_qa_renew_'||suffix,
   extract(epoch from now())::bigint+2,'sub_qa_'||suffix,'cus_qa_'||suffix,'price_qa_'||suffix,50,subtotal,gross,gross,coverage);
  if result<>'recorded_pending_fulfillment' then raise exception 'QA_RENEWAL_RECEIPT';end if;
  perform public.custom_offer_record_proof(f.offer_id,'in_qa_renew_'||suffix,'pi_qa_renew_'||suffix,'ch_qa_renew_'||suffix,gross);
  if public.custom_offer_fulfill_paid(f.offer_id,'in_qa_renew_'||suffix)<>'fulfilled' then raise exception 'QA_RENEWAL_DELIVERY';end if;
  if (select paid_until from public.custom_commercial_offer_deliveries where offer_id=f.offer_id) is distinct from coverage then
   raise exception 'QA_RENEWAL_TERM';end if;
  if public.custom_offer_apply_lifecycle(f.offer_id,'sub_qa_'||suffix,'cus_qa_'||suffix,'evt_qa_stale_'||suffix,
   extract(epoch from now())::bigint,'payment_failed')<>'stale' then raise exception 'QA_STALE_EVENT';end if;
  insert into custom_offer_qa_results values(f.offer_id,o.organization_id,f.actor_id,f.module_key);
 end loop;
end $qa$;
reset role;
do $qa$
declare r record; entitlement text; denied text; ctx jsonb;
begin
 for r in select * from custom_offer_qa_results loop
  entitlement:='time_off'; denied:='internal_missions';
  if not exists(select 1 from public.organizations where id=r.organization_id and active) then raise exception 'QA_TENANT_INACTIVE';end if;
  if not exists(select 1 from public.custom_commercial_offer_deliveries where offer_id=r.offer_id and seats=50 and state='active' and entitlement_keys @> array['time_off','time_tracking','performance_reviews'] and entitlement_keys <@ array['time_off','time_tracking','performance_reviews']) then raise exception 'QA_SCOPE_OR_SEATS';end if;
  if exists(select 1 from public.commercial_modules c cross join lateral unnest(c.entitlement_keys) k where k not in ('time_off','time_tracking','performance_reviews') and codezero_private.org_module_access(r.organization_id,r.actor_id,k)) then raise exception 'QA_UNCONTRACTED_MODULE';end if;
  if exists(select 1 from unnest(array['time_off','time_tracking','performance_reviews']) k where not codezero_private.org_module_access(r.organization_id,r.actor_id,k)) then raise exception 'QA_PAID_MODULE_MISSING';end if;
  insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources)
  values(r.organization_id,denied,0,'infinity',true,array['qa_legacy_grant']) on conflict(organization_id,entitlement_key) do update set active=true,valid_until='infinity',seat_limit=0;
  if codezero_private.org_module_access(r.organization_id,r.actor_id,denied) then raise exception 'QA_LEGACY_BYPASS';end if;
  perform set_config('request.jwt.claim.sub',r.actor_id::text,true);
  if (public.custom_workforce_context(r.organization_id,'time_off')->>'role') is distinct from 'owner' or (public.custom_workforce_context(r.organization_id,'time_tracking')->>'role') is distinct from 'owner' or not codezero_private.perf_is_org_admin(r.organization_id) then raise exception 'QA_OWNER_CONTEXT';end if;
  update public.custom_commercial_offer_deliveries set paid_until=now()-interval '1 second' where offer_id=r.offer_id;
  if codezero_private.org_module_access(r.organization_id,r.actor_id,entitlement) then raise exception 'QA_EXPIRED_ACCESS';end if;
 end loop;
end $qa$;
set local role service_role;
do $qa$
declare r record; suffix text; ts bigint;
begin
 for r in select * from custom_offer_qa_results loop
  suffix:=replace(r.offer_id::text,'-',''); ts:=extract(epoch from now())::bigint+3;
  if public.custom_offer_apply_lifecycle(r.offer_id,'sub_qa_'||suffix,'cus_qa_'||suffix,'evt_qa_cancel_'||suffix,ts,'subscription_deleted')<>'canceled'
    then raise exception 'QA_CANCEL_FAILED';end if;
  if public.custom_offer_apply_lifecycle(r.offer_id,'sub_qa_'||suffix,'cus_qa_'||suffix,'evt_qa_cancel_'||suffix,ts,'subscription_deleted')<>'duplicate'
    then raise exception 'QA_CANCEL_NOT_IDEMPOTENT';end if;
  if (select state from public.custom_commercial_offer_deliveries where offer_id=r.offer_id) is distinct from 'revoked'
    then raise exception 'QA_CANCEL_DELIVERY_NOT_REVOKED';end if;
 end loop;
end $qa$;
reset role;
-- Caller must ROLLBACK. This script has no COMMIT.

rollback;
select 'QA_50_SEATS_3_MODULES_MONTH_YEAR_PASS' as result,(select count(*) from public.custom_commercial_offers) as retained_offers,(select count(*) from public.custom_offer_module_releases) as retained_releases;