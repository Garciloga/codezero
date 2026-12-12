begin;
-- The existing server route validates file bytes and authenticates recorded_by.
-- Recheck authorization inside the metadata insert, holding the relevant rows
-- until commit. No browser role receives insert privileges.
create function codezero_private.inventory_evidence_authorization_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare loc uuid; branch_id uuid; member_role text; internal_ok boolean:=false; licensed boolean:=false; permitted boolean:=false; cost_ok boolean:=false;
begin
 if new.byte_size>4194304 then raise exception 'evidence exceeds upload limit' using errcode='23514';end if;
 -- Custody and permission rows are locked so a concurrent move or revocation
 -- either precedes this decision or waits until the metadata insert commits.
 select c.location_id into loc from public.inventory_asset_custody c where c.organization_id=new.organization_id and c.asset_id=new.asset_id for share;
 if loc is null then raise exception 'inventory access denied' using errcode='42501';end if;
 perform 1 from public.organizations o where o.id=new.organization_id and o.active for share;
 if not found then raise exception 'inventory access denied' using errcode='42501';end if;
 select m.role into member_role from public.organization_memberships m where m.organization_id=new.organization_id and m.user_id=new.recorded_by and m.active for share;
 if member_role is null then raise exception 'inventory access denied' using errcode='42501';end if;
 select l.branch_id into branch_id from public.inventory_locations l where l.organization_id=new.organization_id and l.id=loc and l.active for share;
 if branch_id is null then raise exception 'inventory access denied' using errcode='42501';end if;
 perform 1 from public.tt_branches b where b.organization_id=new.organization_id and b.id=branch_id and b.active for share;
 if not found then raise exception 'inventory access denied' using errcode='42501';end if;
 if member_role='owner' then
  perform 1 from public.platform_internal_organizations i where i.organization_id=new.organization_id and i.platform_owner_id=new.recorded_by and i.enabled for share;
  internal_ok:=found;
 end if;
 if not internal_ok then
  perform 1 from public.organization_module_entitlements e where e.organization_id=new.organization_id and e.entitlement_key='inventory_assets' and e.active and e.valid_until>clock_timestamp() and e.seat_limit>0 for share;
  if found then
   perform 1 from public.organization_module_seats s where s.organization_id=new.organization_id and s.entitlement_key='inventory_assets' and s.user_id=new.recorded_by for share;
   licensed:=found;
  end if;
  if not licensed then raise exception 'inventory access denied' using errcode='42501';end if;
 end if;
 if member_role in ('owner','admin') then
  permitted:=true;cost_ok:=true;
 else
  select g.can_view and g.can_operate,g.can_view and g.can_view_cost into permitted,cost_ok from public.inventory_location_grants g where g.organization_id=new.organization_id and g.user_id=new.recorded_by and g.location_id=loc and g.scope='assets' for share;
 end if;
 if permitted is distinct from true or (new.kind='invoice' and cost_ok is distinct from true) then raise exception 'inventory access denied' using errcode='42501';end if;
 return new;
end $$;
revoke all on function codezero_private.inventory_evidence_authorization_guard() from public,anon,authenticated,service_role;
create trigger inventory_evidence_authorization_guard before insert on public.inventory_asset_evidence for each row execute function codezero_private.inventory_evidence_authorization_guard();
commit;