-- QA only. Apply 20261103140635 first. No fixture is committed.
begin;
create temp table suite_modular_qa as select
 (select id from public.profiles where role='owner' and status='active' limit 1) actor,
 'qa_suite_'||replace(gen_random_uuid()::text,'-','') module_key,
 'qa_feature_'||replace(gen_random_uuid()::text,'-','') feature_key;
grant select on suite_modular_qa to service_role;
set local role service_role;
do $$declare ctx record;request uuid:=gen_random_uuid();p jsonb;outcome jsonb;begin
 select * into ctx from suite_modular_qa;if ctx.actor is null then raise exception 'BLOCKED: active QA owner required';end if;
 p:=jsonb_build_object('key',ctx.module_key,'label','Transactional QA module','billing_type','monthly','entitlement_key',ctx.feature_key,'features',jsonb_build_array(ctx.feature_key),'status','active','description','QA only, rolled back','entry_path','/oportunidades','audience','both');
 perform public.suite_save_product(ctx.actor,request,p);
 perform public.suite_save_product(ctx.actor,request,p);
 if (select count(*) from public.suite_module_audit where request_id=request)<>1 then raise exception 'FAIL: duplicate audit';end if;
 if public.suite_module_access(ctx.actor,ctx.feature_key,null) then raise exception 'FAIL: premature access';end if;
 perform public.suite_grant_module(ctx.actor,gen_random_uuid(),ctx.module_key,ctx.actor,null,1,now()+interval '1 hour',false,'QA transactional grant');
 if not public.suite_module_access(ctx.actor,ctx.feature_key,null) then raise exception 'FAIL: grant inactive';end if;
 perform public.suite_grant_module(ctx.actor,gen_random_uuid(),ctx.module_key,ctx.actor,null,1,null,true,'QA transactional revoke');
 if public.suite_module_access(ctx.actor,ctx.feature_key,null) then raise exception 'FAIL: revocation ineffective';end if;
end$$;
reset role;
rollback;
select 'PASS: catalog, idempotent audit, access activation and revocation under service_role; all fixtures rolled back' result;
