-- Issue 360° group cycles INCLUDED in a plan (Complete: 2/yr, People & Growth: 1/yr).
-- Owner decision delegated 2026-11-19: map live bundles, not the draft Core/Workforce/Growth/Complete names.
--   enterprise bundle 'complete'      -> complete_included (slots 1,2)
--   enterprise bundle 'people_growth' -> growth_included   (slot 1)
--   any other base/bundle             -> none
-- Service role only (internal ops / future billing job). No Stripe, no charge.
-- Nothing is issued while fewer than 12 people hold a performance seat; package size is the
-- smallest Team/Business/Corporate/Enterprise capacity covering current licensed staff (max 100).
begin;

create or replace function public.perf_360_issue_included_credits(p_org uuid, p_year int, p_bundle text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_source text; v_slots int; v_n int; v_pkg text; v_cap int; v_issued int := 0; s int;
begin
 if p_year not between 2026 and 2100 then raise exception 'PERF360_BAD_INPUT' using errcode='22023'; end if;
 v_source := case p_bundle when 'complete' then 'complete_included' when 'people_growth' then 'growth_included' end;
 if v_source is null then return jsonb_build_object('issued',0,'reason','PLAN_WITHOUT_INCLUDED_360'); end if;
 v_slots := case v_source when 'complete_included' then 2 else 1 end;
 select count(*) into v_n from public.organization_memberships m
  where m.organization_id = p_org and m.active
    and codezero_private.org_module_access(p_org, m.user_id, 'performance_reviews');
 if v_n < 12 then return jsonb_build_object('issued',0,'reason','360_GROUP_MIN_12','licensed',v_n); end if;
 select k, c into v_pkg, v_cap from (values ('team',12),('business',21),('corporate',45),('enterprise',100)) p(k,c)
  where c >= least(v_n,100) order by c limit 1;
 for s in 1..v_slots loop
  insert into public.perf_360_cycle_credits(organization_id,source,package_key,capacity,period_year,included_slot,note)
  values (p_org, v_source, v_pkg, v_cap, p_year, s, 'Incluido en plan '||p_bundle)
  on conflict (organization_id,period_year,included_slot) where included_slot is not null and status <> 'void' do nothing;
  if found then v_issued := v_issued + 1; end if;
 end loop;
 return jsonb_build_object('issued',v_issued,'packageKey',v_pkg,'capacity',v_cap,'licensed',v_n,'source',v_source);
end $$;

revoke all on function public.perf_360_issue_included_credits(uuid,int,text) from public,anon,authenticated;
commit;
