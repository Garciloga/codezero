-- QA ONLY: garciloga-qa (lfbviwinvgcydgcpfezp).
-- Candidate eligibility, never an authorization decision or effective grant.
begin;
create table public.commercial_pricing_v21_qa_module_targets(
 catalog_version text not null,
 plan_key text not null check(plan_key in ('essential','professional','360')),
 module_key text not null check(module_key ~ '^[a-z][a-z0-9_]+$'),
 certified boolean not null default false check(not certified),
 grants_entitlements boolean not null default false check(not grants_entitlements),
 primary key(catalog_version,plan_key,module_key),
 foreign key(catalog_version,plan_key) references public.commercial_pricing_v21_qa_catalog(catalog_version,plan_key)
);
insert into public.commercial_pricing_v21_qa_module_targets(catalog_version,plan_key,module_key) values
('2026-11-26-v2.1','essential','organization'),
('2026-11-26-v2.1','essential','time_tracking'),
('2026-11-26-v2.1','essential','time_off'),
('2026-11-26-v2.1','essential','documents'),
('2026-11-26-v2.1','essential','pocket'),
('2026-11-26-v2.1','professional','organization'),
('2026-11-26-v2.1','professional','time_tracking'),
('2026-11-26-v2.1','professional','time_off'),
('2026-11-26-v2.1','professional','documents'),
('2026-11-26-v2.1','professional','pocket'),
('2026-11-26-v2.1','professional','advanced_policies'),
('2026-11-26-v2.1','professional','presence_shield'),
('2026-11-26-v2.1','professional','signatures'),
('2026-11-26-v2.1','professional','performance'),
('2026-11-26-v2.1','professional','people_analytics'),
('2026-11-26-v2.1','professional','onboarding'),
('2026-11-26-v2.1','professional','one_on_ones'),
('2026-11-26-v2.1','360','organization'),
('2026-11-26-v2.1','360','time_tracking'),
('2026-11-26-v2.1','360','time_off'),
('2026-11-26-v2.1','360','documents'),
('2026-11-26-v2.1','360','pocket'),
('2026-11-26-v2.1','360','advanced_policies'),
('2026-11-26-v2.1','360','presence_shield'),
('2026-11-26-v2.1','360','signatures'),
('2026-11-26-v2.1','360','performance'),
('2026-11-26-v2.1','360','people_analytics'),
('2026-11-26-v2.1','360','onboarding'),
('2026-11-26-v2.1','360','one_on_ones'),
('2026-11-26-v2.1','360','academy'),
('2026-11-26-v2.1','360','prisma'),
('2026-11-26-v2.1','360','skills'),
('2026-11-26-v2.1','360','growth'),
('2026-11-26-v2.1','360','business_intelligence'),
('2026-11-26-v2.1','360','succession');
alter table public.commercial_pricing_v21_qa_module_targets enable row level security;
revoke all on public.commercial_pricing_v21_qa_module_targets from public,anon,authenticated,service_role;
grant select on public.commercial_pricing_v21_qa_module_targets to service_role;
create function codezero_private.pricing_v21_qa_module_preview(p_order uuid,p_org uuid,p_user uuid,p_module text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare o public.commercial_pricing_v21_qa_orders%rowtype; reason text;
begin
 -- Caller is privileged QA only; all outputs deny effective access.
 if p_order is null or p_org is null or p_user is null or p_module is null then reason:='invalid_request';
 elsif not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_user and m.active and m.member_kind='employee' and m.role in ('owner','admin','manager','supervisor','learner')) then reason:='membership_required';
 elsif exists(select 1 from public.platform_internal_organizations i where i.organization_id=p_org and i.enabled) then reason:='preserve_internal_policy';
 else
  select * into o from public.commercial_pricing_v21_qa_orders where id=p_order and organization_id=p_org;
  if not found then reason:='order_not_found';
  elsif o.status<>'paid_pending_entitlements' or o.paid_through is null or o.paid_through<=now() or o.livemode or o.grants_entitlements then reason:='paid_period_required';
  elsif not exists(select 1 from public.commercial_pricing_v21_qa_receipts r where r.order_id=o.id and r.organization_id=p_org and r.period_start<=now() and r.period_end=o.paid_through and not r.livemode and not r.grants_entitlements) then reason:='receipt_required';
  elsif not exists(select 1 from public.commercial_pricing_v21_qa_seat_candidates s where s.order_id=o.id and s.organization_id=p_org and s.user_id=p_user and not s.grants_entitlements) then reason:='seat_required';
  elsif not exists(select 1 from public.commercial_pricing_v21_qa_module_targets t where t.catalog_version=o.catalog_version and t.plan_key=o.plan_key and t.module_key=p_module) then reason:='module_not_in_plan';
  elsif p_module in ('advanced_policies','organization') and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p_user and m.active and m.role in ('owner','admin')) then reason:='role_review_required';
  else reason:='candidate_review_required';
  end if;
 end if;
 return jsonb_build_object('reason',reason,'candidate',reason='candidate_review_required','effective_access',false,'grants_entitlements',false);
end $$;
revoke all on function codezero_private.pricing_v21_qa_module_preview(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
commit;
