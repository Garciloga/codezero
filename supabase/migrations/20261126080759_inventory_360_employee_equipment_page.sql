-- Inventory 360° — paginated employee equipment dossier.
-- DRAFT migration. Do not apply directly: the coordinator regenerates the real
-- timestamp with `supabase migration new inventory_360_employee_equipment_page`
-- at integration time and renames this file. Do not edit older migrations.
--
-- Problem (block3-report.md §7): `inventory_employee_equipment` returns the
-- whole dossier unbounded — assets and documents with no limit at all, and
-- open incidents with no limit either (the 100-row cap in the report refers to
-- the legacy `inventory_incident_read` list). A person with many assets,
-- documents or incidents makes the dossier grow without a total or a page.
-- This migration adds `inventory_employee_equipment_page` (private definer +
-- public invoker wrapper) and leaves `inventory_employee_equipment` untouched
-- for rollback. Same authorization (owner/admin membership + the same
-- `inventory_assets_eligible` rule + per-location `inventory_can` view), same
-- row shapes, same semantics: assets in custody (assigned/loaned), documents
-- signed by the employee, open incidents reported by the employee. Only
-- pagination is added: one section per call, cursor + total.
--
-- Sections: 'assets' (order by tag, id), 'documents' (created_at desc, id
-- desc), 'incidents' (created_at desc, id desc, status = 'open' only, as in
-- the legacy dossier). Cursor: the id (uuid) of the last row of the previous
-- page, resolved to its sort key and rejected with 22023 when it does not
-- belong to this section of this dossier, following the cursor pattern of
-- 20261125213602_inventory_360_incident_and_settings_pagination.sql.
--
-- Indexes: the incidents reporter page index already exists (migration 45,
-- `inventory_incidents_reporter_page_idx`). Two are added here: custody by
-- custodian (the assets section filters on custodian_id + status; the table
-- only had its PK on asset_id) and documents by signer + recency (the
-- existing signer index has no created_at, so the page order could not use
-- it). EXPLAIN and QA execution are NOT RUN (B2: no Supabase QA access).

begin;

create index inventory_asset_custody_custodian_idx
  on public.inventory_asset_custody (organization_id, custodian_id, status);

create index inventory_asset_documents_signer_page_idx
  on public.inventory_asset_documents (organization_id, signer_id, created_at desc, id desc);

create function codezero_private.inventory_employee_equipment_page(
  p_org uuid, p_employee uuid, p_section text, p_after uuid, p_limit integer
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  cursor_tag text;
  cursor_at timestamptz;
begin
  if actor is null or not exists(select 1 from public.organization_memberships m where m.organization_id = p_org and m.user_id = actor and m.active and m.role in ('owner','admin'))
    or p_employee is null or not exists(select 1 from public.organization_memberships m where m.organization_id = p_org and m.user_id = p_employee)
    or not codezero_private.inventory_assets_eligible(p_org, actor) then
    raise exception 'inventory access denied' using errcode = '42501';
  end if;
  if p_section is null or p_section not in ('assets','documents','incidents') or p_limit is null or p_limit not between 1 and 100 then
    raise exception 'invalid employee equipment page' using errcode = '22023';
  end if;

  if p_section = 'assets' then
    if p_after is not null then
      select a.tag into cursor_tag
      from public.inventory_asset_custody c join public.inventory_assets a on a.organization_id = c.organization_id and a.id = c.asset_id
      where c.organization_id = p_org and c.asset_id = p_after and c.custodian_id = p_employee and c.status in ('assigned','loaned')
        and codezero_private.inventory_can(p_org, c.location_id, 'assets', 'view');
      if not found then raise exception 'invalid employee equipment page' using errcode = '22023'; end if;
    end if;
    return (
      with candidates as materialized (
        select a.id, a.tag, a.name, a.serial, c.status, c.condition, c.due_at, c.location_id, l.parent_id
        from public.inventory_asset_custody c join public.inventory_assets a on a.organization_id = c.organization_id and a.id = c.asset_id
        left join public.inventory_accessory_links l on l.organization_id = c.organization_id and l.child_id = c.asset_id
        where c.organization_id = p_org and c.custodian_id = p_employee and c.status in ('assigned','loaned')
          and codezero_private.inventory_can(p_org, c.location_id, 'assets', 'view')
          and (p_after is null or (a.tag, a.id) > (cursor_tag, p_after))
        order by a.tag, a.id
        limit (p_limit + 1)
      ), page as (
        select * from candidates order by tag, id limit p_limit
      )
      select jsonb_build_object(
        'section', 'assets',
        'items', coalesce(jsonb_agg(to_jsonb(p) order by p.tag, p.id), '[]'::jsonb),
        'total', (select count(*) from public.inventory_asset_custody c
          where c.organization_id = p_org and c.custodian_id = p_employee and c.status in ('assigned','loaned')
            and codezero_private.inventory_can(p_org, c.location_id, 'assets', 'view')),
        'next_cursor', case when (select count(*) from candidates) > p_limit
          then (select id from page order by tag desc, id desc limit 1) end
      )
      from page p
    );
  end if;

  if p_section = 'documents' then
    if p_after is not null then
      select d.created_at into cursor_at
      from public.inventory_asset_documents d join public.inventory_asset_custody c on c.organization_id = d.organization_id and c.asset_id = d.asset_id
      where d.organization_id = p_org and d.id = p_after and d.signer_id = p_employee
        and codezero_private.inventory_can(p_org, c.location_id, 'assets', 'view');
      if not found then raise exception 'invalid employee equipment page' using errcode = '22023'; end if;
    end if;
    return (
      with candidates as materialized (
        select d.id, d.asset_id, a.tag asset_tag, d.kind, d.created_at, r.status signature_status, r.kind signature_kind
        from public.inventory_asset_documents d join public.emp_doc_signature_requests r on r.organization_id = d.organization_id and r.id = d.signature_request_id
        join public.inventory_assets a on a.organization_id = d.organization_id and a.id = d.asset_id
        join public.inventory_asset_custody c on c.organization_id = d.organization_id and c.asset_id = d.asset_id
        where d.organization_id = p_org and d.signer_id = p_employee
          and codezero_private.inventory_can(p_org, c.location_id, 'assets', 'view')
          and (p_after is null or (d.created_at, d.id) < (cursor_at, p_after))
        order by d.created_at desc, d.id desc
        limit (p_limit + 1)
      ), page as (
        select * from candidates order by created_at desc, id desc limit p_limit
      )
      select jsonb_build_object(
        'section', 'documents',
        'items', coalesce(jsonb_agg(jsonb_build_object('asset_id', p.asset_id, 'asset_tag', p.asset_tag, 'kind', p.kind, 'created_at', p.created_at, 'signature_status', p.signature_status, 'signature_kind', p.signature_kind) order by p.created_at desc, p.id desc), '[]'::jsonb),
        'total', (select count(*) from public.inventory_asset_documents d
          join public.inventory_asset_custody c on c.organization_id = d.organization_id and c.asset_id = d.asset_id
          where d.organization_id = p_org and d.signer_id = p_employee
            and codezero_private.inventory_can(p_org, c.location_id, 'assets', 'view')),
        'next_cursor', case when (select count(*) from candidates) > p_limit
          then (select id from page order by created_at, id limit 1) end
      )
      from page p
    );
  end if;

  -- p_section = 'incidents'
  if p_after is not null then
    select i.created_at into cursor_at
    from public.inventory_asset_incidents i
    where i.organization_id = p_org and i.id = p_after and i.reporter_id = p_employee and i.status = 'open'
      and codezero_private.inventory_can(p_org, i.location_id, 'assets', 'view');
    if not found then raise exception 'invalid employee equipment page' using errcode = '22023'; end if;
  end if;
  return (
    with candidates as materialized (
      select i.id, a.tag asset_tag, i.kind, i.description, i.created_at
      from public.inventory_asset_incidents i join public.inventory_assets a on a.organization_id = i.organization_id and a.id = i.asset_id
      where i.organization_id = p_org and i.reporter_id = p_employee and i.status = 'open'
        and codezero_private.inventory_can(p_org, i.location_id, 'assets', 'view')
        and (p_after is null or (i.created_at, i.id) < (cursor_at, p_after))
      order by i.created_at desc, i.id desc
      limit (p_limit + 1)
    ), page as (
      select * from candidates order by created_at desc, id desc limit p_limit
    )
    select jsonb_build_object(
      'section', 'incidents',
      'items', coalesce(jsonb_agg(to_jsonb(p) order by p.created_at desc), '[]'::jsonb),
      'total', (select count(*) from public.inventory_asset_incidents i
        where i.organization_id = p_org and i.reporter_id = p_employee and i.status = 'open'
          and codezero_private.inventory_can(p_org, i.location_id, 'assets', 'view')),
      'next_cursor', case when (select count(*) from candidates) > p_limit
        then (select id from page order by created_at, id limit 1) end
    )
    from page p
  );
end $$;

create function public.inventory_employee_equipment_page(
  p_org uuid, p_employee uuid, p_section text, p_after uuid default null, p_limit integer default 50
) returns jsonb language sql stable security invoker set search_path = '' as $$
  select codezero_private.inventory_employee_equipment_page(p_org, p_employee, p_section, p_after, p_limit);
$$;

revoke all on function public.inventory_employee_equipment_page(uuid,uuid,text,uuid,integer),
  codezero_private.inventory_employee_equipment_page(uuid,uuid,text,uuid,integer)
from public, anon, authenticated, service_role;
grant execute on function public.inventory_employee_equipment_page(uuid,uuid,text,uuid,integer),
  codezero_private.inventory_employee_equipment_page(uuid,uuid,text,uuid,integer)
to authenticated;

commit;
