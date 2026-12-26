begin;
-- Preserve the owner-reviewed release registry as the only source of activation.
create function codezero_private.inventory_contract_release() returns trigger
language plpgsql security definer set search_path='' as $$
declare expected text:=case new.module_key when 'inventory_office' then 'inventory_assets' when 'inventory_business' then 'inventory_operations' end;
begin
 if new.revoked_at is not null then return new;end if;
 if expected is null or new.catalog_key is distinct from expected or new.entitlement_keys is distinct from array[expected]
 or new.mapping_kind<>'entitlement' or codezero_private.custom_offer_owner(new.verified_by) is not true then
 raise exception 'Invalid inventory contract release';
 end if;
 update public.commercial_modules set active=true where key=expected and seat_based and product='company' and kind='module' and entitlement_keys=array[expected];
 if not found then raise exception 'Inventory module unavailable';end if;
 return new;
end $$;
revoke all on function codezero_private.inventory_contract_release() from public,anon,authenticated,service_role;
create trigger inventory_contract_release after insert or update on public.custom_offer_module_releases
for each row when (new.module_key in ('inventory_office','inventory_business') or new.catalog_key in ('inventory_assets','inventory_operations'))
execute function codezero_private.inventory_contract_release();
commit;
