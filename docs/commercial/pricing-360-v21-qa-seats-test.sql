-- QA ONLY: garciloga-qa. Uses existing QA membership and fictional payment identifiers; rolls back all fixture writes.
do $qa$
declare
 m record; target uuid; o uuid; k uuid:=gen_random_uuid(); tag text:=replace(gen_random_uuid()::text,'-',''); n int:=0;
 s timestamptz:=now()-interval '1 day'; e timestamptz:=now()+interval '1 year'; r text; person record;
begin
 select a.organization_id,a.user_id into m from public.organization_memberships a
 where a.active and a.role in ('owner','admin') and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=a.organization_id and i.enabled)
 and not exists(select 1 from public.organization_contracts c where c.organization_id=a.organization_id and c.active and c.valid_until>now())
 and not exists(select 1 from public.company_seat_orders c where c.organization_id=a.organization_id or c.free_organization_id=a.organization_id)
 and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=a.organization_id)
 and exists(select 1 from public.organization_memberships b where b.organization_id=a.organization_id and b.user_id<>a.user_id and b.active and b.member_kind='employee' and b.role in ('manager','supervisor','learner'))
 order by (select count(*) from public.organization_memberships b where b.organization_id=a.organization_id and b.active) desc,a.organization_id limit 1;
 if not found then raise exception 'NO_QA_FIXTURE_MEMBERSHIP'; end if;
 select user_id into strict target from public.organization_memberships where organization_id=m.organization_id and user_id<>m.user_id and active and member_kind='employee' and role in ('manager','supervisor','learner') order by user_id limit 1;
 if exists(select 1 from pg_proc p where p.oid='codezero_private.pricing_v21_qa_seat_candidate(uuid,uuid,uuid,uuid,text)'::regprocedure and (p.prosecdef or has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') or has_function_privilege('service_role',p.oid,'EXECUTE'))) then raise exception 'UNSAFE_GRANTS'; end if; n:=n+1;
 begin
 insert into public.commercial_pricing_v21_qa_orders(organization_id,actor_id,request_key,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id,stripe_session_id,status)
 values(m.organization_id,m.user_id,k,'2026-11-26-v2.1','essential','year',5,56640,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'session_bound') returning id into o;
 begin
 perform codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,target,'assign'); raise exception 'UNPAID_ASSIGNED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_PAID_RECEIPT_REQUIRED' then raise; end if; end; n:=n+1;
 r:=codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_QA'||tag,'in_QA'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,56640,0,283200,s,e);
 if r<>'paid_pending_entitlements' then raise exception 'PAYMENT_FIXTURE_FAILED'; end if; n:=n+1;
 r:=codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,target,'assign');
 if r<>'assigned_candidate' then raise exception 'ASSIGN_FAILED'; end if; n:=n+1;
 r:=codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,target,'assign');
 if r<>'already_assigned_candidate' or (select count(*) from public.commercial_pricing_v21_qa_seat_candidates where order_id=o)<>1 then raise exception 'DUPLICATE_SEAT'; end if; n:=n+1;
 begin
 perform codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,target,target,'assign'); raise exception 'EMPLOYEE_ASSIGN_ALLOWED';
 exception when insufficient_privilege then if sqlerrm<>'QA_SEAT_FORBIDDEN' then raise; end if; end; n:=n+1;
 begin
 perform codezero_private.pricing_v21_qa_seat_candidate(o,gen_random_uuid(),m.user_id,target,'assign'); raise exception 'CROSS_TENANT_ALLOWED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_ORDER_MISMATCH' then raise; end if; end; n:=n+1;
 begin
 perform codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,gen_random_uuid(),'assign'); raise exception 'NONMEMBER_ALLOWED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_SEAT_MEMBER_REQUIRED' then raise; end if; end; n:=n+1;
 begin
 update public.commercial_pricing_v21_qa_seat_candidates set slot_no=6 where order_id=o and user_id=target; raise exception 'OVER_CAPACITY_SLOT_ALLOWED';
 exception when check_violation then null; end; n:=n+1;
 begin
 update public.commercial_pricing_v21_qa_seat_candidates set seat_limit=6 where order_id=o and user_id=target; raise exception 'FAKE_CAPACITY_ALLOWED';
 exception when foreign_key_violation then null; end; n:=n+1;
 begin
 update public.commercial_pricing_v21_qa_seat_candidates set grants_entitlements=true where order_id=o and user_id=target; raise exception 'GRANT_ALLOWED';
 exception when check_violation then null; end; n:=n+1;
 r:=codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,target,'release');
 if r<>'released_candidate' then raise exception 'RELEASE_FAILED'; end if; n:=n+1;
 r:=codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,target,'release');
 if r<>'already_released' then raise exception 'RELEASE_REPLAY_FAILED'; end if; n:=n+1;
 for person in select user_id from public.organization_memberships where organization_id=m.organization_id and active and member_kind='employee' and role in ('owner','admin','manager','supervisor','learner') order by user_id limit 5 loop
  r:=codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,person.user_id,'assign');
  if r<>'assigned_candidate' then raise exception 'ASSIGN_BATCH_FAILED'; end if;
 end loop;
 if (select count(*) from public.commercial_pricing_v21_qa_seat_candidates where order_id=o)<>(select count(*) from (select 1 from public.organization_memberships where organization_id=m.organization_id and active and member_kind='employee' and role in ('owner','admin','manager','supervisor','learner') limit 5) q) or exists(select 1 from public.commercial_pricing_v21_qa_seat_candidates where order_id=o and (slot_no>5 or grants_entitlements)) then raise exception 'CAPACITY_MISMATCH'; end if; n:=n+1;
 update public.commercial_pricing_v21_qa_orders set status='canceled' where id=o;
 begin
 perform codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,target,'assign'); raise exception 'CANCELED_ALLOWED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_PAID_RECEIPT_REQUIRED' then raise; end if; end; n:=n+1;
 r:=codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,target,'release');
 if r<>'released_candidate' then raise exception 'RELEASE_AFTER_CANCEL_FAILED'; end if; n:=n+1;
 raise exception using errcode='PZ003',message='ROLLBACK_QA_FIXTURE';
 exception when sqlstate 'PZ003' then null; end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where request_key=k) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where event_id='evt_QA'||tag) or exists(select 1 from public.commercial_pricing_v21_qa_seat_candidates where order_id=o) then raise exception 'FIXTURE_NOT_ROLLED_BACK'; end if; n:=n+1;
 if n<>17 then raise exception 'CERT_COUNT_MISMATCH %',n; end if;
end $qa$;
select 'CERT_RESULT pass=17 fail=0; fixtures rolled back' as certification;
