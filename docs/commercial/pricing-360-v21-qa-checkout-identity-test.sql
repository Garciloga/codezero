-- QA ONLY: distinct fixture, never use the real paid QA order. Roll back.
do $qa$
declare a record;k uuid:=gen_random_uuid();tag text:=replace(gen_random_uuid()::text,'-','');c text:='cus_QA'||tag;j jsonb;o uuid;r text;n int:=0;
begin
 if exists(select 1 from unnest(array['anon','authenticated','service_role','authenticator','garciloga_v21_qa_webhook']) x where has_function_privilege(x,'codezero_private.pricing_v21_qa_checkout_reserve(uuid,uuid,uuid,text,text,integer,text)','EXECUTE') or has_function_privilege(x,'codezero_private.pricing_v21_qa_checkout_bind(uuid,uuid,uuid,text,text,text,integer,integer)','EXECUTE')) then raise exception 'APP_EXECUTE';end if;n:=n+1;
 if pg_has_role('garciloga_v21_qa_checkout','garciloga_v21_qa_checkout_writer','MEMBER') or has_any_column_privilege('garciloga_v21_qa_checkout','public.commercial_pricing_v21_qa_orders','SELECT,INSERT,UPDATE') or has_function_privilege('garciloga_v21_qa_checkout','codezero_private.pricing_v21_qa_reserve_order(uuid,uuid,uuid,text,text,integer,text)','EXECUTE') then raise exception 'DIRECT_ACCESS';end if;n:=n+1;
 select m.organization_id,m.user_id into a from public.organization_memberships m join public.organizations z on z.id=m.organization_id where z.active and m.active and m.role in ('owner','admin') and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=m.organization_id and i.enabled) and not exists(select 1 from public.organization_contracts x where x.organization_id=m.organization_id and x.active and x.valid_until>now()) and not exists(select 1 from public.company_seat_orders x where x.organization_id=m.organization_id or x.free_organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings q where q.organization_id=m.organization_id) order by m.organization_id,m.user_id limit 1;
 if not found then raise exception 'NO_FIXTURE';end if;
 begin
 perform codezero_private.pricing_v21_qa_bind_customer(a.organization_id,a.user_id,c);
 perform set_config('role','garciloga_v21_qa_checkout',true);
 begin perform codezero_private.pricing_v21_qa_checkout_reserve(a.organization_id,gen_random_uuid(),k,'essential','month',5,'qa-v21-test-only-2026-11-26');raise exception 'OUTSIDER';exception when insufficient_privilege then null;end;n:=n+1;
 j:=codezero_private.pricing_v21_qa_checkout_reserve(a.organization_id,a.user_id,k,'essential','month',5,'qa-v21-test-only-2026-11-26');o:=(j->>'id')::uuid;
 if j->>'status'<>'reserved' or j->>'unitAmountCents'<>'5900' or j->>'customerId'<>c or j->>'grantsEntitlements'<>'false' then raise exception 'RESERVE';end if;n:=n+1;
 if (codezero_private.pricing_v21_qa_checkout_reserve(a.organization_id,a.user_id,k,'essential','month',5,'qa-v21-test-only-2026-11-26')->>'id')::uuid<>o then raise exception 'REPLAY';end if;n:=n+1;
 begin perform codezero_private.pricing_v21_qa_checkout_reserve(a.organization_id,a.user_id,gen_random_uuid(),'essential','month',5,'qa-v21-test-only-2026-11-26');raise exception 'DUPLICATE';exception when invalid_parameter_value then if sqlerrm<>'QA_OPEN_ORDER_EXISTS' then raise;end if;end;n:=n+1;
 r:=codezero_private.pricing_v21_qa_checkout_bind(o,a.organization_id,a.user_id,'cs_test_QA'||tag,c,j->>'priceId',5,5900);if r<>'session_bound' then raise exception 'BIND';end if;n:=n+1;
 r:=codezero_private.pricing_v21_qa_checkout_bind(o,a.organization_id,a.user_id,'cs_test_QA'||tag,c,j->>'priceId',5,5900);if r<>'already_bound' then raise exception 'REPLAY_BIND';end if;n:=n+1;
 begin perform 1 from public.commercial_pricing_v21_qa_orders;raise exception 'DIRECT_READ';exception when insufficient_privilege then null;end;n:=n+1;
 perform set_config('role','none',true);
 raise exception using errcode='PZ002',message='ROLLBACK';
 exception when sqlstate 'PZ002' then null;end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where request_key=k) or exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings where stripe_customer_id=c) then raise exception 'RESIDUAL';end if;n:=n+1;
 if n<>10 then raise exception 'CERT_COUNT %',n;end if;
end $qa$;
select 'CERT_RESULT pass=10 fail=0; checkout identity; fixtures rolled back' as certification;