begin;

insert into public.commercial_modules(key,product,kind,flow,seat_based,entitlement_keys,catalog_version)
values ('service_360','company','module','legacy:organization-contract',true,'{service_360}','commercial-2026-11-03')
on conflict (key) do nothing;

commit;
