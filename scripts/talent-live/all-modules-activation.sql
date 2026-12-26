begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create or replace function public.talent_live_activate_v1(p_org uuid,p_customer text,p_subscription text,p_invoice text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare a public.talent_live_accounts; crm uuid; begin
 select * into a from public.talent_live_accounts where organization_id=p_org for update;
 if not found then return false;end if;
 if not exists(select 1 from public.talent_finance_subscriptions s join public.talent_finance_customers c on c.organization_id=s.organization_id and c.client_id=s.client_id
 join public.talent_finance_receipts r on r.organization_id=s.organization_id and r.client_id=s.client_id
 where s.organization_id=p_org and s.client_id=a.client_id and s.stripe_subscription_id=p_subscription and c.stripe_customer_id=p_customer
 and s.status='active' and not s.risk_hold and r.stripe_invoice_id=p_invoice and r.gross_cents>0 and r.refunded_cents=0) then return false;end if;
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=a.actor_id and m.active and m.role in('owner','admin') and p.status='active') then return false;end if;
 if not exists(select 1 from talent_private.member_roles where organization_id=p_org and user_id=a.actor_id) then
  insert into talent_private.member_roles(organization_id,user_id,role,granted_by) values(p_org,a.actor_id,'owner',a.actor_id);
 end if;
 select crm_account_id into crm from public.talent_clients where organization_id=p_org and id=a.client_id;
 insert into talent02_private.account_grants values(p_org,crm,a.actor_id,true,true,true) on conflict do nothing;
 insert into public.talent_feature_flags(organization_id,flag,enabled) select p_org,unnest(array['talent.core','talent.pipeline','talent.billing','talent.interviews','talent.assessments','talent.shortlists','talent.offers','talent.placements','talent.candidate_portal','talent.integration','talent.intelligence','talent.outcomes','talent.network']),true on conflict do nothing;
 update public.talent_live_accounts set activated_at=coalesce(activated_at,clock_timestamp()) where organization_id=p_org;
 return true;
end $$;

revoke all on function public.talent_live_activate_v1(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.talent_live_activate_v1(uuid,text,text,text) to service_role;
notify pgrst,'reload schema';
commit;