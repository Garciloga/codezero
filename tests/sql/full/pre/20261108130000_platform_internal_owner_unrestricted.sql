-- Production precondition: the internal "Garciloga" Free org (fixed production UUID) owned by the
-- verified platform owner. Fictitious QA owner; no production data.
update auth.users set email_confirmed_at=now() where id='00000000-0000-4000-8000-0000000000aa';
update public.profiles set status='active', role='owner' where id='00000000-0000-4000-8000-0000000000aa';
insert into public.free_organizations(id,owner_id,name) values ('028b4041-8f7b-4065-bce1-8522df021fba','00000000-0000-4000-8000-0000000000aa','Garciloga') on conflict do nothing;
insert into public.free_organization_memberships(organization_id,user_id,display_name,role) values ('028b4041-8f7b-4065-bce1-8522df021fba','00000000-0000-4000-8000-0000000000aa','Propietario QA','owner') on conflict do nothing;
