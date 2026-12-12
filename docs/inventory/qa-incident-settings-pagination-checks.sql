begin;

do $$
declare
  org uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  employee_id uuid := gen_random_uuid();
  colleague_id uuid := gen_random_uuid();
  branch uuid := gen_random_uuid();
  location uuid := gen_random_uuid();
  category uuid := gen_random_uuid();
  regular_asset uuid := gen_random_uuid();
  older_asset uuid := gen_random_uuid();
  older_incident uuid := gen_random_uuid();
  colleague_incident uuid := gen_random_uuid();
  hidden_audit uuid := gen_random_uuid();
  cursor_id uuid;
  response jsonb;
  seen uuid[];
  page_ids uuid[];
begin
  insert into auth.users(id,email)
  select id,id::text||'@example.invalid' from unnest(array[admin_id,employee_id,colleague_id]) id;
  insert into public.organizations(id,name,active) values(org,'Inventory pagination rollback',true);
  insert into public.organization_memberships(organization_id,user_id,role,display_name)
  values(org,admin_id,'admin','QA admin'),(org,employee_id,'learner','QA employee'),(org,colleague_id,'learner','QA colleague');
  insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
  values(org,'inventory_assets',3,now()+interval '1 day',array['qa']);
  insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by)
  select org,'inventory_assets',id,admin_id from unnest(array[admin_id,employee_id,colleague_id]) id;
  insert into public.tt_branches(id,organization_id,code,name,timezone,currency)
  values(branch,org,'QA','Branch','America/Mexico_City','MXN');
  insert into public.inventory_locations(organization_id,id,branch_id,code,name,kind)
  values(org,location,branch,'QA','Warehouse','warehouse');
  insert into public.inventory_categories(organization_id,id,scope,name) values(org,category,'assets','QA');
  insert into public.inventory_assets(organization_id,id,tag,name,category_id)
  values(org,regular_asset,'T-NEW','New asset',category),(org,older_asset,'T-OLD','Older asset',category);
  insert into public.inventory_asset_incidents(organization_id,asset_id,location_id,reporter_id,kind,description)
  select org,regular_asset,location,employee_id,'other','Pagination fixture' from generate_series(1,100);
  insert into public.inventory_asset_incidents(organization_id,id,asset_id,location_id,reporter_id,kind,description,created_at)
  values(org,older_incident,older_asset,location,employee_id,'other','Older report',now()-interval '1 day'),
        (org,colleague_incident,regular_asset,location,colleague_id,'other','Peer report',now());
  insert into public.inventory_settings_audit(organization_id,actor_id,entity,scope,operation)
  select org,admin_id,'parameters','assets','update' from generate_series(1,101);
  insert into public.inventory_settings_audit(organization_id,id,actor_id,entity,scope,operation)
  values(org,hidden_audit,admin_id,'parameters','operations','update');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',employee_id::text,true);
  seen := array[]::uuid[];
  cursor_id := null;
  for i in 1..3 loop
    response := public.inventory_incident_page(org,null,true,cursor_id,'',50);
    select array_agg((r->>'id')::uuid) into page_ids from jsonb_array_elements(response->'items') r;
    if cardinality(page_ids) <> (case when i = 3 then 1 else 50 end) or seen && page_ids then
      raise exception 'Invalid incident page %', i;
    end if;
    seen := seen || page_ids;
    cursor_id := (response->>'next_cursor')::uuid;
  end loop;
  if cursor_id is not null or not (older_incident = any(seen)) or colleague_incident = any(seen) then
    raise exception 'Incident scope or terminal cursor mismatch';
  end if;
  response := public.inventory_incident_page(org,null,true,null,' t-OLD ',50);
  if response->'items'->0->>'id' is distinct from older_incident::text or jsonb_array_length(response->'items') <> 1 then
    raise exception 'Search omitted a matching record beyond the first 100';
  end if;
  begin
    perform public.inventory_incident_page(org,null,true,colleague_incident,'',50);
    raise exception 'Peer cursor accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.inventory_incident_page(org,location,false,null,'',50);
    raise exception 'Employee location read accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.inventory_settings_audit_page(org,'assets',null,50);
    raise exception 'Employee settings audit read accepted';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  response := public.inventory_incident_page(org,location,false,null,'t-old',50);
  if response->'items'->0->>'id' is distinct from older_incident::text or response->'items'->0->>'can_resolve' <> 'true' then
    raise exception 'Location search or incident action scope mismatch';
  end if;
  seen := array[]::uuid[];
  cursor_id := null;
  for i in 1..3 loop
    response := public.inventory_settings_audit_page(org,'assets',cursor_id,50);
    select array_agg((r->>'id')::uuid) into page_ids from jsonb_array_elements(response->'items') r;
    if cardinality(page_ids) <> (case when i = 3 then 1 else 50 end) or seen && page_ids then
      raise exception 'Invalid settings audit page %', i;
    end if;
    seen := seen || page_ids;
    cursor_id := (response->>'next_cursor')::uuid;
  end loop;
  if cursor_id is not null or hidden_audit = any(seen) then raise exception 'Settings scope or terminal cursor mismatch'; end if;
  begin
    perform public.inventory_settings_audit_page(org,'assets',hidden_audit,50);
    raise exception 'Cursor from another module accepted';
  exception when invalid_parameter_value then null; end;
end $$;

rollback;
