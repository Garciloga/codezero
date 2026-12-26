-- Make a purchased right visible to its assigned employee. Access to the
-- paid order itself and to another employee's assignment remains denied.
begin;
drop policy if exists enterprise_live_grants_admin_read on public.enterprise_live_license_grants;
create policy enterprise_live_grants_admin_read
 on public.enterprise_live_license_grants for select to authenticated
 using(codezero_private.commercial_admin(organization_id,(select auth.uid()))
       or codezero_private.commercial_staff((select auth.uid()))
       or (codezero_private.commercial_member(organization_id,(select auth.uid()))
        and exists(select 1 from public.enterprise_live_license_seats s
         where s.order_id=enterprise_live_license_grants.order_id
          and s.entitlement_key=enterprise_live_license_grants.entitlement_key
          and s.user_id=(select auth.uid()))));
commit;