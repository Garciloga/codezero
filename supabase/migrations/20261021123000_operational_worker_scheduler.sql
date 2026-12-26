-- External scheduling is supported by Vercel Hobby; its own cron definitions remain daily.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create table public.operational_worker_requests (
 request_id bigint primary key,job text not null check(job in ('invitations','lifecycle','monitoring','files')),
 requested_at timestamptz not null default now(),status integer,timed_out boolean,reported boolean not null default false
);
create index operational_worker_requests_time_idx on public.operational_worker_requests(requested_at);
alter table public.operational_worker_requests enable row level security;
revoke all on public.operational_worker_requests from public,anon,authenticated;
grant select on public.operational_worker_requests to service_role;
create function codezero_private.run_operational_worker(p_job text) returns bigint language plpgsql security definer set search_path='' as $$
declare callback_path text;credential text;request bigint;r record;
begin
 callback_path=case p_job when 'invitations' then '/api/cron/company-invitations' when 'lifecycle' then '/api/cron/company-lifecycle' when 'monitoring' then '/api/cron/monitoring' when 'files' then '/api/cron/private-files' else null end;
 if callback_path is null then raise exception 'INVALID_WORKER';end if;
 select decrypted_secret into credential from vault.decrypted_secrets where name='garciloga_block_a_worker_20261021' limit 1;
 if credential is null then raise exception 'WORKER_CREDENTIAL_NOT_CONFIGURED';end if;
 -- Capture only status/timeout; never copy response payloads or authorization headers into telemetry.
 update public.operational_worker_requests w set status=r.status_code,timed_out=r.timed_out from net._http_response r where w.request_id=r.id and not w.reported;
 for r in select * from public.operational_worker_requests where not reported and (status is not null or timed_out) for update loop
  if coalesce(r.status,503)>=500 or r.timed_out or r.status in (401,403,404) then
   perform public.record_operation_event(case when r.job='files' then 'backup' else 'operations' end,503,0,null,null,'production',gen_random_uuid());
  end if;
  update public.operational_worker_requests set reported=true where request_id=r.request_id;
 end loop;
 delete from public.operational_worker_requests where requested_at<now()-interval '30 days';
 request=net.http_get(url:='https://codezero-nine.vercel.app'||callback_path,headers:=jsonb_build_object('Authorization','Bearer '||credential),timeout_milliseconds:=300000);
 insert into public.operational_worker_requests(request_id,job) values(request,p_job);return request;
end $$;
revoke all on function codezero_private.run_operational_worker(text) from public,anon,authenticated,service_role;
create function codezero_private.activate_support_block_workers() returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from vault.secrets where name='garciloga_block_a_worker_20261021') then raise exception 'WORKER_CREDENTIAL_NOT_CONFIGURED';end if;
 perform cron.schedule('garciloga-block-a-invitations','*/15 * * * *','select codezero_private.run_operational_worker(''invitations'');');
 perform cron.schedule('garciloga-block-a-lifecycle','*/5 * * * *','select codezero_private.run_operational_worker(''lifecycle'');');
 perform cron.schedule('garciloga-block-a-monitoring','*/5 * * * *','select codezero_private.run_operational_worker(''monitoring'');');
 perform cron.schedule('garciloga-block-a-files','45 13 * * *','select codezero_private.run_operational_worker(''files'');');
end $$;
revoke all on function codezero_private.activate_support_block_workers() from public,anon,authenticated,service_role;
create function codezero_private.support_block_scheduler_state() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('active_jobs',(select count(*) from cron.job where jobname like 'garciloga-block-a-%' and active),'last_requested',(select max(requested_at) from public.operational_worker_requests),'recent_failures',(select count(*) from public.operational_worker_requests where requested_at>now()-interval '1 hour' and (status>=500 or status in (401,403,404) or timed_out)));
$$;
revoke all on function codezero_private.support_block_scheduler_state() from public,anon,authenticated;
grant execute on function codezero_private.support_block_scheduler_state() to service_role;
create function public.support_block_scheduler_state() returns jsonb language sql stable security invoker set search_path='' as $$select codezero_private.support_block_scheduler_state()$$;
revoke all on function public.support_block_scheduler_state() from public,anon,authenticated;
grant execute on function public.support_block_scheduler_state() to service_role;
