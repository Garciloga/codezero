-- Extra integrity/security layer. The six user-specified base tables remain unchanged.
-- Every balance is reconstructed from leave_ledger_entries, never bucket counters.
alter table public.holiday_calendars add constraint leave_holiday_tenant_fk foreign key(tenant_id) references public.organizations(id);
alter table public.time_off_policies add constraint leave_policy_tenant_fk foreign key(tenant_id) references public.organizations(id);
alter table public.time_off_policies add constraint leave_policy_tenant_uq unique(tenant_id,id);
alter table public.employee_accrual_buckets add constraint leave_bucket_owner_fk foreign key(tenant_id,employee_id) references public.tt_employees(organization_id,id);
alter table public.employee_accrual_buckets add constraint leave_bucket_policy_fk foreign key(tenant_id,policy_id) references public.time_off_policies(tenant_id,id);
alter table public.employee_accrual_buckets add constraint leave_bucket_tenant_uq unique(tenant_id,employee_id,policy_id,id);
alter table public.employee_accrual_buckets add constraint leave_bucket_no_static_balances check(
 granted_units=0 and used_units=0 and pending_reserved_units=0 and forfeited_units=0
);
create unique index leave_one_system_bucket_idx on public.employee_accrual_buckets(tenant_id,employee_id,policy_id)
 where cycle_label='__SYSTEM_CLEARING__';
alter table public.leave_requests add constraint leave_request_range_ck check(end_date>=start_date and end_date-start_date<=366);
alter table public.leave_requests add constraint leave_request_nonnegative_ck check(net_deductible_units>=0);
alter table public.leave_requests add constraint leave_request_owner_fk foreign key(tenant_id,employee_id) references public.tt_employees(organization_id,id);
alter table public.leave_requests add constraint leave_request_policy_fk foreign key(tenant_id,policy_id) references public.time_off_policies(tenant_id,id);
alter table public.leave_requests add constraint leave_request_delegate_fk foreign key(tenant_id,delegate_employee_id) references public.tt_employees(organization_id,id);
alter table public.leave_requests add constraint leave_request_tenant_uq unique(tenant_id,employee_id,policy_id,id);
alter table public.leave_ledger_entries add constraint leave_ledger_bucket_owner_fk
 foreign key(tenant_id,employee_id,policy_id,bucket_id)
 references public.employee_accrual_buckets(tenant_id,employee_id,policy_id,id);
alter table public.leave_ledger_entries add constraint leave_ledger_request_owner_fk
 foreign key(tenant_id,employee_id,policy_id,leave_request_id)
 references public.leave_requests(tenant_id,employee_id,policy_id,id);
alter table public.leave_ledger_entries add constraint leave_ledger_nonzero_ck check(units_delta<>0);

-- Journal companion tables are necessary to make the supplied single-entry schema truly double-entry.
create table public.leave_journals (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 employee_id uuid not null,
 policy_id uuid not null,
 idempotency_key uuid not null,
 posting_fingerprint text not null,
 created_by_actor_id uuid not null,
 created_at timestamptz not null default now(),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(tenant_id,policy_id) references public.time_off_policies(tenant_id,id)
);
create table public.leave_journal_postings (
 journal_id uuid not null references public.leave_journals(id),
 ledger_entry_id uuid not null unique references public.leave_ledger_entries(id),
 ledger_account text not null check(ledger_account in ('AVAILABLE','RESERVED','GRANT_SOURCE','CONSUMED','FORFEITED','PAYOUT')),
 primary key(journal_id,ledger_entry_id)
);
create index leave_journal_employee_idx on public.leave_journals(tenant_id,employee_id,policy_id,created_at desc);

-- Defense in depth: only the server may access leave data; never grant direct browser writes.
do $$
declare t text;
begin
 foreach t in array array[
 'holiday_calendars','time_off_policies','employee_accrual_buckets','leave_requests',
 'leave_ledger_entries','leave_journals','leave_journal_postings'
 ] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update,delete on public.%I to service_role',t);
 end loop;
end $$;

create function codezero_private.leave_immutable() returns trigger
 language plpgsql set search_path='' as $$
begin
 raise exception 'IMMUTABLE_LEAVE_LEDGER' using errcode='55000';
end $$;
create trigger leave_ledger_no_mutations before update or delete on public.leave_ledger_entries
 for each row execute function codezero_private.leave_immutable();
create trigger leave_ledger_no_truncate before truncate on public.leave_ledger_entries
 for each statement execute function codezero_private.leave_immutable();
create trigger leave_journal_no_mutations before update or delete on public.leave_journals
 for each row execute function codezero_private.leave_immutable();
create trigger leave_posting_no_mutations before update or delete on public.leave_journal_postings
 for each row execute function codezero_private.leave_immutable();
create trigger leave_journal_no_truncate before truncate on public.leave_journals
 for each statement execute function codezero_private.leave_immutable();
create trigger leave_posting_no_truncate before truncate on public.leave_journal_postings
 for each statement execute function codezero_private.leave_immutable();

-- A deferred constraint validates the sum of every journal at COMMIT.
create function codezero_private.leave_assert_balanced() returns trigger
 language plpgsql set search_path='' as $$
declare total numeric(12,4); c integer; wrong integer; available_lines integer; contra_lines integer;
begin
 select count(*),coalesce(sum(e.units_delta),0),
   count(*) filter(where e.tenant_id<>j.tenant_id or e.employee_id<>j.employee_id or e.policy_id<>j.policy_id),
   count(*) filter(where p.ledger_account='AVAILABLE'),
   count(*) filter(where p.ledger_account<>'AVAILABLE')
 into c,total,wrong,available_lines,contra_lines
 from public.leave_journal_postings p
 join public.leave_ledger_entries e on e.id=p.ledger_entry_id
 join public.leave_journals j on j.id=p.journal_id
 where p.journal_id=new.journal_id;
 if c<2 or total<>0 or wrong<>0 or available_lines<1 or contra_lines<1 then
  raise exception 'UNBALANCED_LEAVE_JOURNAL' using errcode='23514';
 end if;
 return null;
end $$;
create constraint trigger leave_journal_double_entry
 after insert on public.leave_journal_postings deferrable initially deferred
 for each row execute function codezero_private.leave_assert_balanced();

-- No separate writable balance: this view is the reconstruction from the source ledger.
create view public.leave_bucket_balances with (security_invoker=true) as
select b.tenant_id,b.employee_id,b.policy_id,b.id as bucket_id,b.effective_from,b.expires_at,
 coalesce(sum(e.units_delta) filter(where e.effective_date<=current_date),0)::numeric(12,4) as available_units
from public.employee_accrual_buckets b
left join public.leave_ledger_entries e on e.bucket_id=b.id
where not b.is_closed and b.cycle_label<>'__SYSTEM_CLEARING__'
group by b.tenant_id,b.employee_id,b.policy_id,b.id,b.effective_from,b.expires_at;
revoke all on public.leave_bucket_balances from public,anon,authenticated;
grant select on public.leave_bucket_balances to service_role;

-- Append-only journal writer. Service role only. Acquires a per-employee policy lock
-- and checks all bucket debits against the effective-date ledger balance.
create function public.leave_commit_journal(
 p_tenant uuid,p_employee uuid,p_policy uuid,p_actor uuid,p_idempotency uuid,p_postings jsonb
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_journal uuid; v_existing public.leave_journals%rowtype; v_clearing uuid; v_line jsonb;
 v_bucket uuid; v_account text; v_delta numeric(8,4); v_effective date;
 v_type public.ledger_tx_type; v_description text; v_request uuid;
 v_balance numeric(12,4); v_total numeric(12,4):=0; v_count int:=0;
 v_posting_id uuid; v_fingerprint text;
begin
 if p_tenant is null or p_employee is null or p_policy is null or p_actor is null or p_idempotency is null
  or jsonb_typeof(p_postings)<>'array' or jsonb_array_length(p_postings)<2 or jsonb_array_length(p_postings)>100
 then raise exception 'INVALID_JOURNAL'; end if;
 v_fingerprint:=md5(p_postings::text);
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||p_employee::text||p_policy::text,0));
 select * into v_existing from public.leave_journals where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if found then
   if v_existing.employee_id<>p_employee or v_existing.policy_id<>p_policy or v_existing.posting_fingerprint<>v_fingerprint then
    raise exception 'IDEMPOTENCY_KEY_REUSED';
   end if;
   return v_existing.id;
 end if;
 perform 1 from public.time_off_policies where tenant_id=p_tenant and id=p_policy for key share;
 if not found then raise exception 'POLICY_NOT_FOUND'; end if;
 perform 1 from public.tt_employees where organization_id=p_tenant and id=p_employee and active for key share;
 if not found then raise exception 'EMPLOYEE_NOT_FOUND'; end if;
 select id into v_clearing from public.employee_accrual_buckets
 where tenant_id=p_tenant and employee_id=p_employee and policy_id=p_policy and cycle_label='__SYSTEM_CLEARING__';
 if v_clearing is null then
  insert into public.employee_accrual_buckets(tenant_id,employee_id,policy_id,cycle_label,effective_from,is_closed)
  values(p_tenant,p_employee,p_policy,'__SYSTEM_CLEARING__','2000-01-01',true) returning id into v_clearing;
 end if;
 -- Reject malformed postings before writing anything.
 for v_line in select value from jsonb_array_elements(p_postings) loop
  v_delta:=(v_line->>'delta')::numeric(8,4);
  v_account:=v_line->>'account';
  v_effective:=(v_line->>'effective')::date;
  v_type:=(v_line->>'type')::public.ledger_tx_type;
  if v_delta is null or v_delta=0 or v_effective is null or v_account not in
    ('AVAILABLE','RESERVED','GRANT_SOURCE','CONSUMED','FORFEITED','PAYOUT')
    or v_type is null then raise exception 'INVALID_POSTING'; end if;
  v_total:=v_total+v_delta;v_count:=v_count+1;
 end loop;
 if v_total<>0 or v_count<2 then raise exception 'UNBALANCED_LEAVE_JOURNAL'; end if;
 insert into public.leave_journals(tenant_id,employee_id,policy_id,idempotency_key,posting_fingerprint,created_by_actor_id)
 values(p_tenant,p_employee,p_policy,p_idempotency,v_fingerprint,p_actor)
 returning id into v_journal;
 for v_line in select value from jsonb_array_elements(p_postings) loop
  v_account:=v_line->>'account';
  v_bucket:=nullif(v_line->>'bucket_id','')::uuid;
  if v_account='AVAILABLE' and v_bucket is null then raise exception 'AVAILABLE_BUCKET_REQUIRED'; end if;
  if v_account<>'AVAILABLE' and v_bucket is not null then raise exception 'CLEARING_ACCOUNT_CANNOT_USE_REAL_BUCKET'; end if;
  v_bucket:=coalesce(v_bucket,v_clearing);
  v_delta:=(v_line->>'delta')::numeric(8,4);
  v_effective:=(v_line->>'effective')::date;
  v_type:=(v_line->>'type')::public.ledger_tx_type;
  v_description:=coalesce(nullif(v_line->>'description',''),'Leave journal');
  v_request:=nullif(v_line->>'request_id','')::uuid;
  perform 1 from public.employee_accrual_buckets b where b.id=v_bucket and b.tenant_id=p_tenant
   and b.employee_id=p_employee and b.policy_id=p_policy
   and (v_account<>'AVAILABLE' or (not b.is_closed and b.effective_from<=v_effective
     and (b.expires_at is null or b.expires_at>=v_effective
       or (v_delta>0 and v_type in ('HOLD_RELEASED','SICK_LEAVE_INTERRUPTION_REFUND','MANUAL_ADJUSTMENT'))))) for update;
  if not found then raise exception 'INVALID_OR_EXPIRED_BUCKET'; end if;
  select coalesce(sum(units_delta),0) into v_balance from public.leave_ledger_entries where bucket_id=v_bucket;
  v_balance:=v_balance+v_delta;
  if v_account='AVAILABLE' and v_balance<0 then raise exception 'INSUFFICIENT_LEAVE_BALANCE'; end if;
  insert into public.leave_ledger_entries(tenant_id,employee_id,policy_id,bucket_id,leave_request_id,
    transaction_type,units_delta,balance_after_tx,effective_date,description,created_by_actor_id)
  values(p_tenant,p_employee,p_policy,v_bucket,v_request,v_type,v_delta,v_balance,v_effective,v_description,p_actor)
  returning id into v_posting_id;
  insert into public.leave_journal_postings(journal_id,ledger_entry_id,ledger_account)
  values(v_journal,v_posting_id,v_account);
 end loop;
 return v_journal;
end $$;
revoke all on function public.leave_commit_journal(uuid,uuid,uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.leave_commit_journal(uuid,uuid,uuid,uuid,uuid,jsonb) to service_role;

-- Existing attendance table forbids ON_LEAVE until this explicit compatibility migration.
alter table public.tt_shifts_scheduled drop constraint if exists tt_shifts_scheduled_status_check;
alter table public.tt_shifts_scheduled add constraint tt_shifts_scheduled_status_check
 check(status in ('SCHEDULED','CANCELLED','OPEN_FOR_COVERAGE','COVERED','ON_LEAVE'));

-- Only confirmed approved leave synchronizes attendance. Use employee/branch timezone,
-- never UTC calendar date, to recognize overnight shifts.
create function codezero_private.leave_sync_shifts() returns trigger language plpgsql set search_path='' as $$
declare zone text; was_approved boolean:=false;
begin
 if tg_op='UPDATE' then was_approved:=(old.status='APPROVED'); end if;
 select coalesce(e.timezone,b.timezone,o.default_timezone,'UTC') into zone
 from public.tt_employees e
 left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.id=new.employee_id and e.organization_id=new.tenant_id;
 if new.status='APPROVED' and not was_approved then
   update public.tt_shifts_scheduled s set status='ON_LEAVE'
   where s.organization_id=new.tenant_id and s.employee_id=new.employee_id
     and s.status='SCHEDULED'
     and (s.start_utc at time zone zone)::date between new.start_date and new.end_date;
 elsif was_approved and new.status<>'APPROVED' then
   update public.tt_shifts_scheduled s set status='SCHEDULED'
   where s.organization_id=new.tenant_id and s.employee_id=new.employee_id
     and s.status='ON_LEAVE'
     and (s.start_utc at time zone zone)::date between new.start_date and new.end_date
     and not exists(
       select 1 from public.leave_requests r where r.id<>new.id and r.tenant_id=new.tenant_id
       and r.employee_id=new.employee_id and r.status='APPROVED'
       and (s.start_utc at time zone zone)::date between r.start_date and r.end_date
     );
 end if;
 return new;
end $$;
create trigger leave_sync_shift_status after insert or update of status on public.leave_requests
 for each row execute function codezero_private.leave_sync_shifts();

-- Authoritative fail-closed gate even if an attendance caller skips its API guard.
create function codezero_private.leave_reject_clock_in() returns trigger language plpgsql set search_path='' as $$
begin
 if new.state='WORKING' and exists(
  select 1 from public.leave_requests r
  join public.time_off_policies p on p.id=r.policy_id and p.tenant_id=r.tenant_id
  where r.tenant_id=new.organization_id and r.employee_id=new.employee_id
   and r.status='APPROVED'
   and coalesce(new.work_date_local,current_date) between r.start_date and r.end_date
   and coalesce((p.policy_config#>>'{payroll_and_compliance,block_clock_in_during_leave}')::boolean,false)
 ) then
  raise exception 'CLOCK_IN_BLOCKED_BY_APPROVED_LEAVE' using errcode='23514';
 end if;
 return new;
end $$;
create trigger leave_clock_in_gate before insert on public.tt_work_sessions
 for each row execute function codezero_private.leave_reject_clock_in();

-- Least privilege: client-side app code and service-role direct writes may not
-- bypass the atomic stored procedures. SECURITY DEFINER RPCs retain owner privileges.
revoke insert,update,delete on public.leave_ledger_entries,public.leave_journals,
 public.leave_journal_postings,public.leave_requests from service_role;


-- Once awarded, immutable bucket identity and expiry protect audit reconstruction.
create function codezero_private.leave_protect_bucket() returns trigger language plpgsql set search_path='' as $$
declare remaining numeric(12,4);
begin
 if row(new.tenant_id,new.employee_id,new.policy_id,new.cycle_label,new.effective_from,new.expires_at) is distinct from
    row(old.tenant_id,old.employee_id,old.policy_id,old.cycle_label,old.effective_from,old.expires_at)
    or (old.is_closed and not new.is_closed)
 then raise exception 'IMMUTABLE_LEAVE_BUCKET_METADATA';end if;
 if not old.is_closed and new.is_closed then
   select coalesce(sum(units_delta),0) into remaining from public.leave_ledger_entries where bucket_id=old.id;
   if remaining<>0 or old.expires_at is null or old.expires_at>=current_date then
    raise exception 'LEAVE_BUCKET_HAS_OUTSTANDING_BALANCE_OR_NOT_EXPIRED';end if;
 end if;
 return new;
end $$;
create trigger leave_bucket_protected before update on public.employee_accrual_buckets
 for each row execute function codezero_private.leave_protect_bucket();

-- Newly scheduled shifts during an existing approved leave must not generate no-shows.
create function codezero_private.leave_new_shift_guard() returns trigger language plpgsql set search_path='' as $$
declare zone text;
begin
 if new.status not in ('SCHEDULED','COVERED') then return new;end if;
 select coalesce(e.timezone,b.timezone,o.default_timezone,'UTC') into zone
 from public.tt_employees e
 left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
 left join public.tt_organization_settings o on o.organization_id=e.organization_id
 where e.id=new.employee_id and e.organization_id=new.organization_id;
 if exists(
  select 1 from public.leave_requests r where r.tenant_id=new.organization_id
    and r.employee_id=new.employee_id and r.status='APPROVED'
    and (new.start_utc at time zone zone)::date between r.start_date and r.end_date
 ) then new.status:='ON_LEAVE';end if;
 return new;
end $$;
create trigger leave_new_shift_guard before insert or update of status,start_utc,employee_id on public.tt_shifts_scheduled
 for each row execute function codezero_private.leave_new_shift_guard();
