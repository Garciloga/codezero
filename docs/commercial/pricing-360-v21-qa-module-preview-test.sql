-- QA ONLY. Test fixtures are rolled back; no actual Stripe payment or effective grants.
do $qa$
declare m record; target uuid; o uuid; tag text:=replace(gen_random_uuid()::text,'-',''); n int:=0;
 s timestamptz:=now()-interval '1 day'; e timestamptz:=now()+interval '1 year'; r jsonb;
begin
 select a.organization_id,a.user_id into m from public.organization_memberships a
 where a.active and a.role in ('owner','admin') and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=a.organization_id and i.enabled)
 and not exists(select 1 from public.organization_contracts c where c.organization_id=a.organization_id and c.active and c.valid_until>now())
 and not exists(select 1 from public.company_seat_orders c where c.organization_id=a.organization_id or c.free_organization_id=a.organization_id)
 and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=a.organization_id)
 and exists(select 1 from public.organization_memberships b where b.organization_id=a.organization_id and b.user_id<>a.user_id and b.active and b.member_kind='employee' and b.role in ('manager','supervisor','learner'))
 order by a.organization_id limit 1;
 if not found then raise exception 'NO_QA_FIXTURE_MEMBERSHIP'; end if;
 select user_id into strict target from public.organization_memberships where organization_id=m.organization_id and active and member_kind='employee' and role in ('manager','supervisor','learner') order by user_id limit 1;
 if (select count(*) from public.commercial_pricing_v21_qa_module_targets)<>35 or exists(select 1 from public.commercial_pricing_v21_qa_module_targets where certified or grants_entitlements) then raise exception 'TARGETS_INVALID'; end if; n:=n+1;
 if exists(select 1 from pg_proc p where p.oid='codezero_private.pricing_v21_qa_module_preview(uuid,uuid,uuid,text)'::regprocedure and (p.prosecdef or has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') or has_function_privilege('service_role',p.oid,'EXECUTE'))) then raise exception 'UNSAFE_GRANTS'; end if; n:=n+1;
 begin
 insert into public.commercial_pricing_v21_qa_orders(organization_id,actor_id,request_key,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id,stripe_session_id,status)
 values(m.organization_id,m.user_id,gen_random_uuid(),'2026-11-26-v2.1','professional','year',5,95040,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'session_bound') returning id into o;
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,target,'time_tracking');
 if r->>'reason'<>'paid_period_required' or (r->>'effective_access')::boolean then raise exception 'UNPAID_ACCESS'; end if; n:=n+1;
 perform codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_QA'||tag,'in_QA'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,95040,0,475200,s,e);
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,target,'time_tracking');
 if r->>'reason'<>'seat_required' then raise exception 'UNLICENSED_ACCESS'; end if; n:=n+1;
 perform codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,target,'assign');
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,target,'time_tracking');
 if r->>'reason'<>'candidate_review_required' or not (r->>'candidate')::boolean or (r->>'effective_access')::boolean or (r->>'grants_entitlements')::boolean then raise exception 'PREVIEW_MISMATCH'; end if; n:=n+1;
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,target,'prisma');
 if r->>'reason'<>'module_not_in_plan' then raise exception 'HIGHER_PLAN_ACCESS'; end if; n:=n+1;
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,target,'screening');
 if r->>'reason'<>'module_not_in_plan' then raise exception 'SEPARATE_MODULE_ACCESS'; end if; n:=n+1;
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,target,'advanced_policies');
 if r->>'reason'<>'role_review_required' then raise exception 'ROLE_ACCESS'; end if; n:=n+1;
 perform codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,m.user_id,'assign');
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,m.user_id,'advanced_policies');
 if r->>'reason'<>'candidate_review_required' or (r->>'effective_access')::boolean then raise exception 'ADMIN_PREVIEW'; end if; n:=n+1;
 r:=codezero_private.pricing_v21_qa_module_preview(o,gen_random_uuid(),target,'time_tracking');
 if r->>'reason'<>'membership_required' then raise exception 'CROSS_ORG_ACCESS'; end if; n:=n+1;
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,gen_random_uuid(),'time_tracking');
 if r->>'reason'<>'membership_required' then raise exception 'NONMEMBER_ACCESS'; end if; n:=n+1;
 perform codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,target,'release');
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,target,'time_tracking');
 if r->>'reason'<>'seat_required' then raise exception 'RELEASED_SEAT_ACCESS'; end if; n:=n+1;
 update public.commercial_pricing_v21_qa_orders set status='canceled' where id=o;
 r:=codezero_private.pricing_v21_qa_module_preview(o,m.organization_id,m.user_id,'time_tracking');
 if r->>'reason'<>'paid_period_required' then raise exception 'CANCELED_ACCESS'; end if; n:=n+1;
 raise exception using errcode='PZ004',message='ROLLBACK_QA_FIXTURE';
 exception when sqlstate 'PZ004' then null; end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where id=o) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where order_id=o) or exists(select 1 from public.commercial_pricing_v21_qa_seat_candidates where order_id=o) then raise exception 'FIXTURE_NOT_ROLLED_BACK'; end if; n:=n+1;
 if n<>14 then raise exception 'CERT_COUNT_MISMATCH %',n; end if;
end $qa$;
select 'CERT_RESULT pass=14 fail=0; fixtures rolled back' as certification;
