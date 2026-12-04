begin;
set local role service_role;
insert into public.service360_plan_limits(organization_id,modules,monthly_conversations,monthly_voice_minutes)
  values ('30000000-0000-4000-8000-000000000001',array['inbox','email'],100,null);

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare
  overview jsonb := public.service360_license_overview('30000000-0000-4000-8000-000000000001');
begin
  if overview->'modules' <> '["inbox","email"]'::jsonb then raise exception 'modules: %', overview->'modules'; end if;
  if overview->'limits' <> '{"monthly_conversations":100}'::jsonb then raise exception 'limits: %', overview->'limits'; end if;
  if (overview->'usage'->>'monthly_conversations')::int < 0 or overview->'usage' ? 'voice_minutes' is false then raise exception 'usage: %', overview->'usage'; end if;
  if overview->'entitlement' is null then raise exception 'entitlement missing'; end if;
  begin
    update public.service360_plan_limits set monthly_conversations = 1000000;
    raise exception 'admin changed its own limits';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.service360_plan_limits(organization_id) values ('30000000-0000-4000-8000-000000000002');
    raise exception 'admin created limits';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  if (public.service360_license_overview('30000000-0000-4000-8000-000000000002')->'limits') <> '{}'::jsonb then
    raise exception 'organization without plan limits must be unlimited';
  end if;
  begin
    perform public.service360_license_overview('30000000-0000-4000-8000-000000000001');
    raise exception 'foreign admin read another organization license';
  exception when insufficient_privilege then null;
  end;
end
$$;
rollback;
