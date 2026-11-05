-- Accrual and controlled expiration; balance mutations are journal events only.
create unique index leave_bucket_cycle_unique on public.employee_accrual_buckets
 (tenant_id,employee_id,policy_id,cycle_label,effective_from)
 where cycle_label<>'__SYSTEM_CLEARING__';

create function public.leave_grant_bucket(
 p_tenant uuid,p_employee uuid,p_policy uuid,p_actor uuid,p_idempotency uuid,
 p_cycle_label text,p_units numeric,p_effective date,p_expires date,
 p_type public.ledger_tx_type default 'ACCRUAL_GRANT'
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_bucket uuid; v_jurisdiction text; v_category public.leave_category; v_paid boolean; v_postings jsonb;
 v_existing_units numeric(12,4); v_existing_expiry date;
begin
 if p_tenant is null or p_actor is null or p_employee is null or p_policy is null
  or p_idempotency is null or p_effective is null or p_effective>current_date
  or p_units is null or p_units<=0 or p_units>10000
  or length(coalesce(p_cycle_label,'')) not between 3 and 50
  or (p_expires is not null and p_expires<p_effective)
  or p_type not in ('ACCRUAL_GRANT','CARRYOVER_IN','MANUAL_ADJUSTMENT')
 then raise exception 'INVALID_LEAVE_GRANT';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||p_employee::text||p_policy::text,0));
 select jurisdiction_code,category,is_paid into v_jurisdiction,v_category,v_paid
 from public.time_off_policies where id=p_policy and tenant_id=p_tenant and is_active;
 if not found then raise exception 'POLICY_UNAVAILABLE';end if;
 if v_jurisdiction='US_CA' and v_paid and v_category in ('VACATION_STATUTORY','PERSONAL_PTO') and p_expires is not null
 then raise exception 'CALIFORNIA_VESTED_PTO_CANNOT_EXPIRE';end if;
 insert into public.employee_accrual_buckets(tenant_id,employee_id,policy_id,cycle_label,effective_from,expires_at)
 values(p_tenant,p_employee,p_policy,p_cycle_label,p_effective,p_expires)
 on conflict(tenant_id,employee_id,policy_id,cycle_label,effective_from)
 where cycle_label<>'__SYSTEM_CLEARING__' do nothing
 returning id into v_bucket;
 if v_bucket is null then
   select id into v_bucket from public.employee_accrual_buckets where tenant_id=p_tenant and employee_id=p_employee
     and policy_id=p_policy and cycle_label=p_cycle_label and effective_from=p_effective;
   if exists(select 1 from public.leave_ledger_entries where bucket_id=v_bucket and transaction_type=p_type) then
     select coalesce(sum(units_delta),0) into v_existing_units from public.leave_ledger_entries
      where bucket_id=v_bucket and transaction_type=p_type;
     select expires_at into v_existing_expiry from public.employee_accrual_buckets where id=v_bucket;
     if v_existing_units=p_units and v_existing_expiry is not distinct from p_expires then return v_bucket;end if;
     raise exception 'GRANT_CYCLE_ALREADY_EXISTS_WITH_DIFFERENT_TERMS';
   end if;
 end if;
 v_postings:=jsonb_build_array(
   jsonb_build_object('account','AVAILABLE','bucket_id',v_bucket,'delta',p_units,
     'effective',p_effective,'type',p_type,'description','Accrual grant: '||p_cycle_label),
   jsonb_build_object('account','GRANT_SOURCE','delta',-p_units,
     'effective',p_effective,'type',p_type,'description','Source liability: '||p_cycle_label)
 );
 perform public.leave_commit_journal(p_tenant,p_employee,p_policy,p_actor,p_idempotency,v_postings);
 return v_bucket;
end $$;
revoke all on function public.leave_grant_bucket(uuid,uuid,uuid,uuid,uuid,text,numeric,date,date,public.ledger_tx_type)
 from public,anon,authenticated;
grant execute on function public.leave_grant_bucket(uuid,uuid,uuid,uuid,uuid,text,numeric,date,date,public.ledger_tx_type)
 to service_role;

-- Expiration is explicit and auditable. Never forfeit vested California PTO or
-- statutory MX leave automatically; legal entitlement expiration needs counsel review.
create function public.leave_forfeit_expired(
 p_tenant uuid,p_policy uuid,p_actor uuid,p_limit integer default 100
) returns integer language plpgsql security definer set search_path='' as $$
declare b record; remaining numeric(12,4); n integer:=0; p jsonb; op_key uuid;
begin
 if p_limit not between 1 and 1000 or p_tenant is null or p_policy is null or p_actor is null
 then raise exception 'INVALID_EXPIRY_JOB';end if;
 for b in
   select b.id,b.tenant_id,b.employee_id,b.policy_id,b.expires_at
   from public.employee_accrual_buckets b
   join public.time_off_policies pol on pol.id=b.policy_id and pol.tenant_id=b.tenant_id
   where b.tenant_id=p_tenant and b.policy_id=p_policy and not b.is_closed
     and b.expires_at<current_date
     and not(pol.jurisdiction_code='US_CA' and pol.is_paid and pol.category in ('PERSONAL_PTO','VACATION_STATUTORY'))
     and not(pol.jurisdiction_code='MX_LFT' and pol.category='VACATION_STATUTORY')
     and not exists(
       select 1 from public.leave_ledger_entries e
       join public.leave_requests r on r.id=e.leave_request_id and r.tenant_id=e.tenant_id
       where e.bucket_id=b.id and e.transaction_type='PENDING_HOLD' and r.status='PENDING_APPROVAL'
     )
   order by b.expires_at,b.id limit p_limit
 loop
   perform pg_advisory_xact_lock(hashtextextended(b.tenant_id::text||b.employee_id::text||b.policy_id::text,0));
   perform 1 from public.employee_accrual_buckets where id=b.id and not is_closed for update;
   if not found then continue;end if;
   select coalesce(sum(e.units_delta),0) into remaining from public.leave_ledger_entries e where e.bucket_id=b.id;
   if remaining>0 then
     p:=jsonb_build_array(
       jsonb_build_object('account','AVAILABLE','bucket_id',b.id,'delta',-remaining,
         'effective',b.expires_at,'type','EXPIRATION_FORFEIT','description','Expiry: unused leave'),
       jsonb_build_object('account','FORFEITED','delta',remaining,
         'effective',b.expires_at,'type','EXPIRATION_FORFEIT','description','Expiry liability')
     );
     op_key:=(substr(md5('leave-expire:'||b.id::text),1,8)||'-'||substr(md5('leave-expire:'||b.id::text),9,4)||'-'
       ||substr(md5('leave-expire:'||b.id::text),13,4)||'-'||substr(md5('leave-expire:'||b.id::text),17,4)||'-'
       ||substr(md5('leave-expire:'||b.id::text),21,12))::uuid;
     perform public.leave_commit_journal(b.tenant_id,b.employee_id,b.policy_id,p_actor,op_key,p);
   end if;
   update public.employee_accrual_buckets set is_closed=true where id=b.id;
   n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.leave_forfeit_expired(uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.leave_forfeit_expired(uuid,uuid,uuid,integer) to service_role;
