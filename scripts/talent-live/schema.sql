-- Talent live billing adoption extension. Apply only after the reviewed integrated schema.
-- Customer enrollment records authority; paid access comes only from a verified invoice webhook.
begin;
-- Explicit column-level rights for the verified server-only enrollment command.
grant select(id,organization_id,owner_id),insert(name,source,organization_id,owner_id,next_step) on public.crm_accounts to service_role;
grant insert(account_id,actor_id,kind,body) on public.crm_activities to service_role;
create table public.talent_live_accounts(
 organization_id uuid primary key references public.organizations(id),client_id uuid not null,
 actor_id uuid not null references auth.users(id),terms_version text not null,
 created_at timestamptz not null default now(),activated_at timestamptz,
 foreign key(organization_id,client_id) references public.talent_clients(organization_id,id)
);
alter table public.talent_live_accounts enable row level security;
revoke all on public.talent_live_accounts from public,anon,authenticated;
grant select,insert on public.talent_live_accounts to service_role;
grant update(activated_at) on public.talent_live_accounts to service_role;
create index talent_live_accounts_actor on public.talent_live_accounts(actor_id);
create index talent_live_accounts_client on public.talent_live_accounts(organization_id,client_id);
-- Extend the existing guard only for a new, server-verified self-service company binding.
create or replace function talent02_private.guard_client() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' and current_setting('role')='service_role' and new.crm_contact_id is null and exists(
 select 1 from public.crm_accounts a join talent02_private.crm_scopes s on s.account_id=a.id and s.organization_id=new.organization_id
 join public.organization_memberships m on m.organization_id=s.organization_id and m.user_id=new.created_by and m.active and m.role in('owner','admin')
 join public.profiles p on p.id=m.user_id and p.status='active' join auth.users u on u.id=p.id and u.email_confirmed_at is not null
 where a.id=new.crm_account_id and a.organization_id=new.organization_id and a.owner_id=new.created_by
 and s.approved_by=new.created_by and s.approval_reference='Self-service company owner: talent-billing-v1') then return new;end if;
 if tg_op='UPDATE' and old.crm_account_id is not null and (new.organization_id,new.crm_account_id,new.crm_contact_id,new.created_by) is distinct from (old.organization_id,old.crm_account_id,old.crm_contact_id,old.created_by) then raise exception 'TALENT_IMMUTABLE_OWNERSHIP';end if;
 if not talent02_private.account_access(new.organization_id,new.crm_account_id,true) then raise exception 'TALENT_FORBIDDEN';end if;
 return new;
end $$;
create function public.talent_live_enroll_v1(p_org uuid,p_actor uuid,p_terms text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare account public.talent_live_accounts; company text; crm uuid; client uuid; begin
 if p_terms is distinct from 'talent-billing-v1' or not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
 join auth.users u on u.id=p.id where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in('owner','admin') and p.status='active' and u.email_confirmed_at is not null) then raise exception 'TALENT_FORBIDDEN'; end if;
 select name into company from public.organizations where id=p_org and active for update;
 if not found then raise exception 'TALENT_FORBIDDEN'; end if;
 select * into account from public.talent_live_accounts where organization_id=p_org;
 if found then return jsonb_build_object('clientId',account.client_id,'createdAt',account.created_at);end if;
 insert into public.crm_accounts(name,source,organization_id,owner_id,next_step) values(company,'web',p_org,p_actor,'Talent: activación pendiente de pago verificado') returning id into crm;
 insert into public.crm_activities(account_id,actor_id,kind,body) values(crm,p_actor,'note','Solicitud Talent; autoridad empresarial y términos aceptados. Sin activación por redirección de Checkout.');
 insert into talent02_private.crm_scopes values(p_org,crm,p_actor,'Self-service company owner: talent-billing-v1');
 insert into public.talent_clients(organization_id,name,created_by,crm_account_id) values(p_org,company,p_actor,crm) returning id into client;
 insert into public.talent_live_accounts(organization_id,client_id,actor_id,terms_version) values(p_org,client,p_actor,p_terms) returning * into account;
 return jsonb_build_object('clientId',client,'createdAt',account.created_at);
end $$;
create function public.talent_live_activate_v1(p_org uuid,p_customer text,p_subscription text,p_invoice text) returns boolean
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
create function talent12_private.live_paid(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select (current_setting('role')='service_role' or exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=(select auth.uid()) and m.active)) and (not exists(select 1 from public.talent_live_accounts where organization_id=p_org and activated_at is not null) or exists(
 select 1 from public.talent_finance_subscriptions where organization_id=p_org and status='active' and not risk_hold
 and stripe_subscription_id is not null and current_period_end>extract(epoch from now())))
$$;
revoke all on function talent12_private.live_paid(uuid) from public,anon;
grant execute on function talent12_private.live_paid(uuid) to authenticated,service_role;
-- Private schemas remain unexposed in PostgREST. Only the server can resolve a verified actor.
create function public.talent_live_context_v1(p_org uuid,p_actor uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('staff',(select r.role from talent_private.member_roles r join public.organization_memberships m on m.organization_id=r.organization_id and m.user_id=r.user_id and m.active where r.organization_id=p_org and r.user_id=p_actor and r.active and talent12_private.live_paid(p_org)),
 'candidateIds',coalesce((select jsonb_agg(candidate_id) from talent_private.candidate_links where organization_id=p_org and user_id=p_actor),'[]'),
 'flags',coalesce((select jsonb_agg(jsonb_build_object('flag',flag,'enabled',enabled)) from public.talent_feature_flags where organization_id=p_org),'[]'))
 where exists(select 1 from public.profiles p join public.organizations o on o.id=p_org where p.id=p_actor and p.status='active' and o.active)
$$;
-- A cancelled/failed/risk-held live subscription loses staff data access, while candidate ownership remains independent.
create or replace function talent_private.role_in(p_org uuid) returns text language sql stable security invoker set search_path='' as $$
 select r.role from talent_private.member_roles r join public.profiles p on p.id=r.user_id and p.status='active'
 where r.organization_id=p_org and r.user_id=(select auth.uid()) and r.active and talent12_private.live_paid(p_org)
$$;
-- Reuse the existing usage ledger for Interview OS; one scorecard resource per application/month.
create trigger talent_live_run_usage before insert on public.talent05_runs for each row execute function talent_private.finance_usage_guard();
-- Service-only hiring commands must also respect live subscription revocation.
create or replace function talent_private.talent07_actor(p_org uuid,p_actor uuid) returns text language sql stable security invoker set search_path='' as $$
 select r.role from talent_private.member_roles r join public.organization_memberships m on m.organization_id=r.organization_id and m.user_id=r.user_id
 join public.profiles p on p.id=r.user_id where r.organization_id=p_org and r.user_id=p_actor and r.active and m.active and p.status='active' and talent12_private.live_paid(p_org)
$$;
revoke all on function public.talent_live_enroll_v1(uuid,uuid,text),public.talent_live_activate_v1(uuid,text,text,text),public.talent_live_context_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.talent_live_enroll_v1(uuid,uuid,text),public.talent_live_activate_v1(uuid,text,text,text),public.talent_live_context_v1(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
