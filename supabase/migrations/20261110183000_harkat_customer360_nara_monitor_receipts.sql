-- Nara Customer Success internal monitor: durable proof of attempted execution.
-- The receipt stores counters only; no tenant IDs, PII, individual feedback, or message contents.
-- Daily shard uniqueness and an expiring lease prevent overlapping cron invocations.
begin;

create table if not exists public.crm_customer_success_monitor_runs (
 id uuid primary key default gen_random_uuid(),
 local_day date not null,
 shard_index integer not null check(shard_index>=0),
 shard_count integer not null check(shard_count>=1),
 account_total integer not null check(account_total>=0),
 created_by uuid not null references public.profiles(id),
 status text not null default 'running'
   check(status in ('running','completed','partial')),
 lease_token uuid not null default gen_random_uuid(),
 lease_expires_at timestamptz not null default (now()+interval '10 minutes'),
 attempt_count integer not null default 1 check(attempt_count>=1),
 scanned integer not null default 0 check(scanned between 0 and 6),
 created integer not null default 0 check(created between 0 and 12),
 existing integer not null default 0 check(existing between 0 and 12),
 skipped integer not null default 0 check(skipped between 0 and 6),
 errors integer not null default 0 check(errors between 0 and 6),
 started_at timestamptz not null default now(),
 completed_at timestamptz,
 constraint crm_cs_monitor_unique_day_shard unique(local_day,shard_index),
 constraint crm_cs_monitor_completion_consistency
  check((status='running' and completed_at is null)
    or (status in ('completed','partial') and completed_at is not null))
);
create index if not exists crm_cs_monitor_latest_idx
 on public.crm_customer_success_monitor_runs(started_at desc);
alter table public.crm_customer_success_monitor_runs enable row level security;
revoke all on public.crm_customer_success_monitor_runs from public,anon,authenticated;
grant select,insert,update on public.crm_customer_success_monitor_runs to service_role;
comment on table public.crm_customer_success_monitor_runs is
 'Internal bounded Nara CS monitor execution receipts only. No customer messages, no tenant identity and no financial effects.';

create or replace function public.crm_cs_monitor_claim(
 p_actor uuid,p_day date,p_shard integer,p_shard_count integer,p_account_total integer
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_id uuid;
 v_token uuid;
 v_attempt integer;
 v_today date:= (now() at time zone 'America/Mexico_City')::date;
begin
 if not codezero_private.is_platform_staff(p_actor)
 or not exists(select 1 from public.profiles p
    where p.id=p_actor and p.role='owner' and p.status='active')
 then raise exception 'FORBIDDEN'; end if;
 if p_day is distinct from v_today
   or p_account_total is null or p_account_total<0 or p_account_total>100000
   or p_shard_count is distinct from greatest(1,ceil(p_account_total::numeric/6)::integer)
   or p_shard is null or p_shard<0 or p_shard>=p_shard_count
 then raise exception 'INVALID_MONITOR_SHARD'; end if;
 insert into public.crm_customer_success_monitor_runs(
  local_day,shard_index,shard_count,account_total,created_by
 ) values(p_day,p_shard,p_shard_count,p_account_total,p_actor)
 on conflict(local_day,shard_index) do update set
  lease_token=gen_random_uuid(),lease_expires_at=now()+interval '10 minutes',
  attempt_count=public.crm_customer_success_monitor_runs.attempt_count+1,
  created_by=excluded.created_by,
  shard_count=excluded.shard_count,account_total=excluded.account_total,
  started_at=now(),completed_at=null,status='running',
  scanned=0,created=0,existing=0,skipped=0,errors=0
 where public.crm_customer_success_monitor_runs.status='partial'
  or (public.crm_customer_success_monitor_runs.status='running'
    and public.crm_customer_success_monitor_runs.lease_expires_at<now())
 returning id,lease_token,attempt_count into v_id,v_token,v_attempt;
 if v_id is null then
  return jsonb_build_object('claimed',false,'reason','ALREADY_RUNNING_OR_COMPLETED');
 end if;
 return jsonb_build_object('claimed',true,'run_id',v_id,
   'lease_token',v_token,'attempt',v_attempt);
end $$;
revoke all on function public.crm_cs_monitor_claim(uuid,date,integer,integer,integer)
 from public,anon,authenticated;
grant execute on function public.crm_cs_monitor_claim(uuid,date,integer,integer,integer)
 to service_role;

create or replace function public.crm_cs_monitor_finish(
 p_actor uuid,p_run uuid,p_token uuid,
 p_scanned integer,p_created integer,p_existing integer,p_skipped integer,p_errors integer
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_id uuid;
 v_status text;
begin
 if not codezero_private.is_platform_staff(p_actor)
 or not exists(select 1 from public.profiles p
   where p.id=p_actor and p.role='owner' and p.status='active')
 then raise exception 'FORBIDDEN'; end if;
 if p_run is null or p_token is null
  or p_scanned is null or p_scanned not between 0 and 6
  or p_created is null or p_created not between 0 and 12
  or p_existing is null or p_existing not between 0 and 12
  or p_skipped is null or p_skipped not between 0 and 6
  or p_errors is null or p_errors not between 0 and 6
  or p_created+p_existing>2*p_scanned
  or p_errors>p_scanned
 then raise exception 'INVALID_MONITOR_COUNTERS'; end if;
 v_status:=case when p_errors>0 then 'partial' else 'completed' end;
 update public.crm_customer_success_monitor_runs
 set status=v_status,scanned=p_scanned,created=p_created,
  existing=p_existing,skipped=p_skipped,errors=p_errors,
  completed_at=now()
 where id=p_run and lease_token=p_token and created_by=p_actor and status='running'
 returning id into v_id;
 if v_id is null then raise exception 'MONITOR_LEASE_LOST'; end if;
 return jsonb_build_object('recorded',true,'status',v_status,'run_id',v_id);
end $$;
revoke all on function public.crm_cs_monitor_finish(
 uuid,uuid,uuid,integer,integer,integer,integer,integer
) from public,anon,authenticated;
grant execute on function public.crm_cs_monitor_finish(
 uuid,uuid,uuid,integer,integer,integer,integer,integer
) to service_role;

commit;
