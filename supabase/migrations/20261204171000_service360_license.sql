begin;

-- Service 360° plan limits. Seats, validity and suspension stay in the existing
-- commercial entitlement 'service_360' (organization_module_entitlements and
-- organization_module_seats); this table only adds the module list and optional
-- monthly limits. Only the platform's commercial process (service_role) writes
-- it, so an organization cannot raise its own limits. No prices are stored.
-- Rollback: drop function public.service360_license_overview(uuid);
--   drop function codezero_private.service360_license_overview(uuid); drop table public.service360_plan_limits;
create table public.service360_plan_limits (
  organization_id uuid primary key references public.organizations(id),
  modules text[] not null default array['inbox','whatsapp','email','voice','web_chat','omnichannel_api','nara','analytics','quality','workforce']
    check (modules <@ array['inbox','whatsapp','email','voice','web_chat','omnichannel_api','nara','analytics','quality','workforce']),
  monthly_conversations integer check (monthly_conversations between 0 and 10000000),
  monthly_voice_minutes integer check (monthly_voice_minutes between 0 and 10000000),
  updated_at timestamptz not null default now()
);
alter table public.service360_plan_limits enable row level security;
revoke all on public.service360_plan_limits from public, anon, authenticated;
grant select, insert, update, delete on public.service360_plan_limits to service_role;
create policy service360_plan_limits_commercial on public.service360_plan_limits for all to service_role using (true) with check (true);

create function codezero_private.service360_license_overview(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  entitlement public.organization_module_entitlements;
  plan public.service360_plan_limits;
  month_start timestamptz := date_trunc('month', statement_timestamp() at time zone 'UTC') at time zone 'UTC';
  seats integer;
  conversations integer;
  voice_seconds bigint;
begin
  if not codezero_private.service360_can(p_org, 'configure') then
    raise exception using errcode = '42501', message = 'SERVICE360_FORBIDDEN';
  end if;
  select * into entitlement from public.organization_module_entitlements e
    where e.organization_id = p_org and e.entitlement_key = 'service_360';
  select * into plan from public.service360_plan_limits l where l.organization_id = p_org;
  select count(*) into seats from public.organization_module_seats s
    where s.organization_id = p_org and s.entitlement_key = 'service_360';
  select count(*) into conversations from public.service360_tickets t
    where t.organization_id = p_org and t.created_at >= month_start;
  select coalesce(sum(c.duration_seconds), 0) into voice_seconds from public.service360_calls c
    where c.organization_id = p_org and c.created_at >= month_start;
  return jsonb_build_object(
    'entitlement', case when entitlement.organization_id is null then null else jsonb_build_object(
      'active', entitlement.active and entitlement.valid_until > statement_timestamp(),
      'suspended', not entitlement.active, 'validUntil', entitlement.valid_until,
      'seatLimit', entitlement.seat_limit) end,
    'assignedSeats', seats,
    'modules', to_jsonb(coalesce(plan.modules, array['inbox','whatsapp','email','voice','web_chat','omnichannel_api','nara','analytics','quality','workforce'])),
    'limits', jsonb_strip_nulls(jsonb_build_object('monthly_conversations', plan.monthly_conversations, 'voice_minutes', plan.monthly_voice_minutes)),
    'usage', jsonb_build_object('monthly_conversations', conversations, 'voice_minutes', ceil(voice_seconds / 60.0)::integer),
    'periodStart', month_start
  );
end
$$;
revoke all on function codezero_private.service360_license_overview(uuid) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_license_overview(uuid) to authenticated;

create function public.service360_license_overview(p_org uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select codezero_private.service360_license_overview(p_org)
$$;
revoke all on function public.service360_license_overview(uuid) from public, anon, authenticated;
grant execute on function public.service360_license_overview(uuid) to authenticated;

commit;
