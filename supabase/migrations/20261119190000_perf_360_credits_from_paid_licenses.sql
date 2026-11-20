-- Connect plan-included 360 cycles to PAID enterprise licenses without touching payment code.
-- enterprise_live_apply_paid_license / enterprise_live_revoke_license are NOT modified.
-- An AFTER trigger on enterprise_live_license_grants reconciles credits; any failure is logged
-- and swallowed so license delivery (real billing) can never be blocked by this feature.
-- Bundle is read from the paid order SKU: '_enterprise_complete_' -> Complete (2/yr),
-- '_enterprise_people_growth_' -> People & Growth (1/yr). Other SKUs include no 360 cycles.
begin;

create table if not exists public.perf_360_issuance_log (
 id bigint generated always as identity primary key,
 organization_id uuid not null,
 trigger_source text not null check (trigger_source in ('license_grant','manual_reconcile')),
 outcome jsonb,
 error_code text check (char_length(error_code) <= 120),
 created_at timestamptz not null default now()
);
alter table public.perf_360_issuance_log enable row level security;
revoke all on public.perf_360_issuance_log from public,anon,authenticated;

-- Best active paid bundle for an org right now (Complete beats People & Growth).
create or replace function codezero_private.perf_360_paid_bundle(p_org uuid)
returns text language sql stable security definer set search_path='' as $$
 select case
  when bool_or(o.sku_key like 'gc_enterprise_modular_v1_enterprise_complete_%') then 'complete'
  when bool_or(o.sku_key like 'gc_enterprise_modular_v1_enterprise_people_growth_%') then 'people_growth'
 end
 from public.enterprise_live_license_grants g
 join public.enterprise_live_order_intents o on o.id = g.order_id and o.organization_id = g.organization_id
 where g.organization_id = p_org and g.status = 'active' and g.paid_until > now()
$$;
revoke all on function codezero_private.perf_360_paid_bundle(uuid) from public,anon,authenticated;

-- Idempotent reconcile for the current year: issue included cycles for the paid bundle, or void
-- unconsumed included cycles when no qualifying paid bundle remains. Consumed cycles are kept.
create or replace function public.perf_360_reconcile_included_credits(p_org uuid, p_source text default 'manual_reconcile')
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_bundle text := codezero_private.perf_360_paid_bundle(p_org);
        v_year int := extract(year from now() at time zone 'America/Mexico_City')::int;
        v_out jsonb; v_void int := 0;
begin
 if p_source not in ('license_grant','manual_reconcile') then raise exception 'PERF360_BAD_INPUT'; end if;
 -- Downgrade or cancellation: void available included cycles the org is no longer paying for.
 update public.perf_360_cycle_credits k set status = 'void', note = 'Plan sin ciclos incluidos vigentes'
  where k.organization_id = p_org and k.period_year = v_year and k.status = 'available'
    and k.source in ('growth_included','complete_included')
    and (v_bundle is null
      or (v_bundle = 'people_growth' and (k.source = 'complete_included')));
 get diagnostics v_void = row_count;
 if v_bundle is null then
   v_out := jsonb_build_object('issued',0,'voided',v_void,'reason','NO_PAID_BUNDLE_WITH_360');
 else
   v_out := public.perf_360_issue_included_credits(p_org, v_year, v_bundle) || jsonb_build_object('voided',v_void,'bundle',v_bundle);
 end if;
 insert into public.perf_360_issuance_log(organization_id,trigger_source,outcome) values (p_org,p_source,v_out);
 return v_out;
end $$;
revoke all on function public.perf_360_reconcile_included_credits(uuid,text) from public,anon,authenticated;

create or replace function codezero_private.perf_360_on_license_grant()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 begin
  perform public.perf_360_reconcile_included_credits(new.organization_id, 'license_grant');
 exception when others then
  begin
   insert into public.perf_360_issuance_log(organization_id,trigger_source,error_code)
   values (new.organization_id,'license_grant',left(sqlstate||' '||sqlerrm,120));
  exception when others then null; -- never block license delivery
  end;
 end;
 return null;
end $$;
revoke all on function codezero_private.perf_360_on_license_grant() from public,anon,authenticated;
drop trigger if exists perf_360_on_license_grant on public.enterprise_live_license_grants;
create trigger perf_360_on_license_grant after insert or update of status, paid_until on public.enterprise_live_license_grants
 for each row execute function codezero_private.perf_360_on_license_grant();
commit;
