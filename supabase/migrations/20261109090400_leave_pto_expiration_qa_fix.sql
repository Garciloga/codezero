-- QA fix: disambiguate PL/pgSQL record from its SQL table alias.
create or replace function public.leave_forfeit_expired(
 p_tenant uuid,p_policy uuid,p_actor uuid,p_limit integer default 100
) returns integer language plpgsql security definer set search_path='' as $$
declare bucket_row record; remaining numeric(12,4); n integer:=0; p jsonb; op_key uuid;
begin
 if p_limit not between 1 and 1000 or p_tenant is null or p_policy is null or p_actor is null
 then raise exception 'INVALID_EXPIRY_JOB';end if;
 for bucket_row in
   select eb.id,eb.tenant_id,eb.employee_id,eb.policy_id,eb.expires_at
   from public.employee_accrual_buckets eb
   join public.time_off_policies pol on pol.id=eb.policy_id and pol.tenant_id=eb.tenant_id
   where eb.tenant_id=p_tenant and eb.policy_id=p_policy and not eb.is_closed
     and eb.expires_at<current_date
     and not(pol.jurisdiction_code='US_CA' and pol.is_paid and pol.category in ('PERSONAL_PTO','VACATION_STATUTORY'))
     and not(pol.jurisdiction_code='MX_LFT' and pol.category='VACATION_STATUTORY')
     and not exists(
       select 1 from public.leave_ledger_entries e
       join public.leave_requests r on r.id=e.leave_request_id and r.tenant_id=e.tenant_id
       where e.bucket_id=eb.id and e.transaction_type='PENDING_HOLD' and r.status='PENDING_APPROVAL'
     )
   order by eb.expires_at,eb.id limit p_limit
 loop
   perform pg_advisory_xact_lock(hashtextextended(bucket_row.tenant_id::text||bucket_row.employee_id::text||bucket_row.policy_id::text,0));
   perform 1 from public.employee_accrual_buckets where id=bucket_row.id and not is_closed for update;
   if not found then continue;end if;
   select coalesce(sum(e.units_delta),0) into remaining from public.leave_ledger_entries e where e.bucket_id=bucket_row.id;
   if remaining>0 then
     p:=jsonb_build_array(
       jsonb_build_object('account','AVAILABLE','bucket_id',bucket_row.id,'delta',-remaining,
         'effective',bucket_row.expires_at,'type','EXPIRATION_FORFEIT','description','Expiry: unused leave'),
       jsonb_build_object('account','FORFEITED','delta',remaining,
         'effective',bucket_row.expires_at,'type','EXPIRATION_FORFEIT','description','Expiry liability')
     );
     op_key:=(substr(md5('leave-expire:'||bucket_row.id::text),1,8)||'-'||substr(md5('leave-expire:'||bucket_row.id::text),9,4)||'-'
       ||substr(md5('leave-expire:'||bucket_row.id::text),13,4)||'-'||substr(md5('leave-expire:'||bucket_row.id::text),17,4)||'-'
       ||substr(md5('leave-expire:'||bucket_row.id::text),21,12))::uuid;
     perform public.leave_commit_journal(bucket_row.tenant_id,bucket_row.employee_id,bucket_row.policy_id,p_actor,op_key,p);
   end if;
   update public.employee_accrual_buckets set is_closed=true where id=bucket_row.id;
   n:=n+1;
 end loop;
 return n;
end $$;
