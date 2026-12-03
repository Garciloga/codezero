-- Read-only functional verification against real production membership. No payment or seat fixtures.
begin;
do $verify$
declare a record; k int:=0; v jsonb; role_name text; fn text;
begin
 if exists(select 1 from codezero_private.pricing_v21_live_release where activation_enabled) then raise exception 'RELEASE_ENABLED';end if;k:=k+1;
 if exists(select 1 from codezero_private.pricing_v21_live_module_rules where certified) then raise exception 'RULES_ENABLED';end if;k:=k+1;
 foreach role_name in array array['anon','service_role','authenticator'] loop
  foreach fn in array array['public.pricing_v21_my_modules(uuid)','public.pricing_v21_seat_status(uuid)','public.pricing_v21_manage_seat(uuid,uuid,boolean)'] loop
   if has_function_privilege(role_name,fn,'EXECUTE') then raise exception 'UNEXPECTED_EXECUTE % %',role_name,fn;end if;
  end loop;
 end loop;k:=k+1;
 if exists(select 1 from information_schema.role_table_grants where table_schema='codezero_private' and table_name like 'pricing_v21_live_%' and grantee in ('anon','authenticated','service_role','authenticator')) then raise exception 'DIRECT_TABLE_GRANT';end if;k:=k+1;
 select m.organization_id,m.user_id into a from public.organization_memberships m where m.active and codezero_private.commercial_member(m.organization_id,m.user_id) and codezero_private.commercial_admin(m.organization_id,m.user_id) order by m.organization_id,m.user_id limit 1;
 if not found then raise exception 'NO_EXISTING_ADMIN_FOR_READBACK';end if;
 perform set_config('request.jwt.claim.sub',a.user_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a.user_id,'role','authenticated')::text,true);
 perform set_config('role','authenticated',true);
 v:=public.pricing_v21_my_modules(a.organization_id);
 if v->>'catalogVersion'<>'2026-11-26-v2.1' or v->'modules'<>'[]'::jsonb then raise exception 'UNEXPECTED_ACCESS';end if;k:=k+1;
 v:=public.pricing_v21_seat_status(a.organization_id);
 if v->>'canManage'<>'false' or v->'assigned'<>'[]'::jsonb then raise exception 'UNEXPECTED_SEAT_ACCESS';end if;k:=k+1;
 begin perform public.pricing_v21_my_modules(gen_random_uuid());raise exception 'OUTSIDER_ALLOWED';exception when insufficient_privilege then null;end;k:=k+1;
 begin perform public.pricing_v21_seat_status(gen_random_uuid());raise exception 'OUTSIDER_ALLOWED';exception when insufficient_privilege then null;end;k:=k+1;
 begin perform public.pricing_v21_manage_seat(a.organization_id,a.user_id,true);raise exception 'DISABLED_WRITE_ALLOWED';exception when invalid_parameter_value then if sqlerrm<>'V21_RELEASE_DISABLED' then raise;end if;end;k:=k+1;
 begin perform public.pricing_v21_manage_seat(gen_random_uuid(),a.user_id,true);raise exception 'OUTSIDER_WRITE_ALLOWED';exception when insufficient_privilege then null;end;k:=k+1;
 perform set_config('role','none',true);
 if k<>10 then raise exception 'COUNT %',k;end if;
end $verify$;
rollback;
select 'PASS 10/10: production readback, disabled release, authenticated tenant boundaries; no rows changed' as result;