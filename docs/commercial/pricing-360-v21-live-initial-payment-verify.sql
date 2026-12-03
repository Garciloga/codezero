begin;
do $v$
declare n int:=0; r text; f text;
begin
 if exists(select 1 from codezero_private.pricing_v21_live_release where activation_enabled) then raise exception 'RELEASE_ENABLED';end if;n:=n+1;
 foreach r in array array['anon','authenticated','authenticator'] loop
 foreach f in array array['public.pricing_v21_live_payment_order(uuid,uuid)','public.pricing_v21_live_accept_initial(jsonb)','codezero_private.pricing_v21_live_payment_order(uuid,uuid)','codezero_private.pricing_v21_live_accept_initial(jsonb)'] loop
 if has_function_privilege(r,f,'EXECUTE') then raise exception 'PUBLIC_EXECUTE';end if;
 end loop;end loop;n:=n+1;
 if not has_function_privilege('service_role','public.pricing_v21_live_accept_initial(jsonb)','EXECUTE') then raise exception 'MISSING_SERVICE';end if;n:=n+1;
 if has_table_privilege('service_role','codezero_private.pricing_v21_live_receipts','INSERT,UPDATE,DELETE') then raise exception 'DIRECT_WRITE';end if;n:=n+1;
 perform set_config('request.jwt.claim.role','service_role',true);perform set_config('request.jwt.claims','{"role":"service_role"}',true);perform set_config('role','service_role',true);
 begin perform public.pricing_v21_live_payment_order(gen_random_uuid(),gen_random_uuid());raise exception 'READ_WHEN_DISABLED';exception when invalid_parameter_value then if sqlerrm<>'V21_RELEASE_DISABLED' then raise;end if;end;n:=n+1;
 begin perform public.pricing_v21_live_accept_initial('{}');raise exception 'WRITE_WHEN_DISABLED';exception when invalid_parameter_value then if sqlerrm<>'V21_RELEASE_DISABLED' then raise;end if;end;n:=n+1;
 perform set_config('role','none',true);
 if exists(select 1 from codezero_private.pricing_v21_live_orders) or exists(select 1 from codezero_private.pricing_v21_live_receipts) or exists(select 1 from codezero_private.pricing_v21_live_licenses) then raise exception 'RESIDUAL';end if;n:=n+1;
 if n<>7 then raise exception 'COUNT';end if;
end $v$;
rollback;
select 'PASS 7/7: initial-payment gateway disabled, restricted service access, no orders/receipts/licenses' as result;