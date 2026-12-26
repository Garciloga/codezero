-- Lote 2 · Integraciones y avisos: cola común de trabajos (F7), avisos por correo y en la app (F8),
-- ejecución programada, reintentos con cola de fallidos y seguimiento de entregas. Additive.

-- ── F7 · Trabajos ────────────────────────────────────────────────────────────
create table public.ops_jobs(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind ~ '^[a-z]+(\.[a-z_]+)+$' and length(kind)<=60),
 dedupe_key text not null unique check(length(dedupe_key) between 3 and 200),
 payload jsonb not null default '{}'::jsonb check(pg_column_size(payload)<=16384),
 priority integer not null default 100 check(priority between 0 and 1000),
 state text not null default 'queued' check(state in('queued','running','succeeded','failed','dead','cancelled')),
 attempts integer not null default 0 check(attempts between 0 and 20),
 max_attempts integer not null default 5 check(max_attempts between 1 and 20),
 run_after timestamptz not null default now(),
 lease uuid,lease_until timestamptz,
 last_error text check(length(last_error)<=300),
 result jsonb check(pg_column_size(result)<=8192),
 created_by uuid references public.profiles,
 created_at timestamptz not null default now(),started_at timestamptz,finished_at timestamptz,
 check(state<>'running' or lease is not null)
);
create index ops_jobs_ready_idx on public.ops_jobs(priority,run_after) where state in('queued','failed');
create index ops_jobs_running_idx on public.ops_jobs(lease_until) where state='running';
create index ops_jobs_recent_idx on public.ops_jobs(created_at desc);

create table public.ops_job_attempts(
 id bigint generated always as identity primary key,
 job_id uuid not null references public.ops_jobs on delete cascade,
 attempt integer not null,ok boolean not null,error text check(length(error)<=300),
 duration_ms integer check(duration_ms>=0),finished_at timestamptz not null default now()
);
create index ops_job_attempts_job_idx on public.ops_job_attempts(job_id,attempt);

create table public.ops_schedules(
 kind text primary key check(kind ~ '^[a-z]+(\.[a-z_]+)+$'),
 every_minutes integer not null check(every_minutes between 5 and 10080),
 offset_minutes integer not null default 0 check(offset_minutes>=0),
 priority integer not null default 100,
 enabled boolean not null default true,
 last_enqueued_slot timestamptz,
 updated_at timestamptz not null default now(),
 check(offset_minutes<every_minutes)
);

-- Idempotent: a repeated key returns the existing job and never duplicates work.
create function public.ops_enqueue(p_kind text,p_dedupe text,p_payload jsonb default '{}'::jsonb,p_priority integer default 100,p_run_after timestamptz default now(),p_max_attempts integer default 5,p_actor uuid default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare j uuid;
begin
 insert into public.ops_jobs(kind,dedupe_key,payload,priority,run_after,max_attempts,created_by)
  values(p_kind,p_dedupe,coalesce(p_payload,'{}'::jsonb),p_priority,coalesce(p_run_after,now()),p_max_attempts,p_actor)
  on conflict(dedupe_key) do nothing returning id into j;
 if j is null then select id into j from public.ops_jobs where dedupe_key=p_dedupe;end if;
 return j;
end $$;

-- Enqueue each due schedule once per slot; slot keys make concurrent ticks harmless.
create function public.ops_tick_schedules() returns integer language plpgsql security invoker set search_path='' as $$
declare s public.ops_schedules;slot timestamptz;n integer:=0;
begin
 for s in select * from public.ops_schedules where enabled for update skip locked loop
  slot=to_timestamp(floor((extract(epoch from now())/60-s.offset_minutes)/s.every_minutes)*s.every_minutes*60+s.offset_minutes*60);
  if s.last_enqueued_slot is null or s.last_enqueued_slot<slot then
   perform public.ops_enqueue(s.kind,s.kind||'@'||to_char(slot at time zone 'UTC','YYYY-MM-DD"T"HH24:MI'),jsonb_build_object('slot',slot),s.priority);
   update public.ops_schedules set last_enqueued_slot=slot,updated_at=now() where kind=s.kind;n=n+1;
  end if;
 end loop;
 return n;
end $$;

-- Claims ready jobs (and running jobs whose lease expired) without blocking other workers.
create function public.ops_claim(p_kinds text[],p_limit integer default 10) returns setof public.ops_jobs language plpgsql security invoker set search_path='' as $$
begin
 return query update public.ops_jobs j set state='running',lease=gen_random_uuid(),lease_until=now()+interval '4 minutes',attempts=j.attempts+1,started_at=now()
  where j.id in(select x.id from public.ops_jobs x where x.kind=any(p_kinds) and x.attempts<x.max_attempts and
   (x.state in('queued','failed') and x.run_after<=now() or x.state='running' and x.lease_until<now())
   order by x.priority,x.run_after for update skip locked limit least(50,greatest(1,p_limit)))
  returning j.*;
end $$;

-- Backoff 1, 4, 16, 64 min… capped at 6 h. Exhausted or non-retryable jobs go to the dead-letter state.
create function public.ops_finish(p_job uuid,p_lease uuid,p_ok boolean,p_error text default null,p_retryable boolean default true,p_result jsonb default null,p_duration_ms integer default null)
returns text language plpgsql security invoker set search_path='' as $$
declare j public.ops_jobs;next_state text;
begin
 select * into j from public.ops_jobs where id=p_job and lease=p_lease and state='running' for update;
 if not found then return 'lease_lost';end if;
 next_state=case when p_ok then 'succeeded' when not p_retryable or j.attempts>=j.max_attempts then 'dead' else 'failed' end;
 update public.ops_jobs set state=next_state,lease=null,lease_until=null,last_error=case when p_ok then null else left(p_error,300) end,result=p_result,
  run_after=case when next_state='failed' then now()+least(interval '6 hours',interval '1 minute'*power(4,j.attempts-1)) else run_after end,
  finished_at=case when next_state in('succeeded','dead') then now() end where id=j.id;
 insert into public.ops_job_attempts(job_id,attempt,ok,error,duration_ms) values(j.id,j.attempts,p_ok,left(p_error,300),p_duration_ms);
 return next_state;
end $$;

create function public.ops_staff_allowed(p_actor uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and p.deleted_at is null and
  (p.role='owner' or exists(select 1 from public.platform_staff s where s.user_id=p.id and s.active and
   (s.role_key in('engineering','general_admin') or exists(select 1 from public.platform_staff_role_grants g where g.user_id=s.user_id and g.role_key in('engineering','general_admin'))))))
$$;

-- Manual retry from the dead-letter state (or cancel), always audited.
create function public.ops_manual(p_actor uuid,p_job uuid,p_action text) returns boolean language plpgsql security invoker set search_path='' as $$
declare j public.ops_jobs;
begin
 if not public.ops_staff_allowed(p_actor) then raise exception 'FORBIDDEN';end if;
 select * into j from public.ops_jobs where id=p_job for update;if not found then return false;end if;
 if p_action='retry' and j.state in('dead','failed','cancelled') then
  update public.ops_jobs set state='queued',attempts=0,run_after=now(),last_error=null,finished_at=null where id=j.id;
 elsif p_action='cancel' and j.state in('queued','failed','dead') then
  update public.ops_jobs set state='cancelled',finished_at=now() where id=j.id;
 else return false;end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,'ops_job_'||p_action,'ops_job',j.id::text,jsonb_build_object('kind',j.kind,'previous_state',j.state,'attempts',j.attempts));
 return true;
end $$;

-- ── F8 · Avisos ──────────────────────────────────────────────────────────────
-- Suppressions are lifted, never deleted: each row keeps when and who lifted it.
create table public.notification_suppressions(
 id uuid primary key default gen_random_uuid(),
 email text not null check(email=lower(email) and length(email) between 3 and 254),
 reason text not null check(reason in('bounce','complaint','manual')),
 source_event text,created_at timestamptz not null default now(),
 lifted_at timestamptz,lifted_by uuid references public.profiles,
 check((lifted_at is null)=(lifted_by is null))
);
create unique index notification_suppressions_active_idx on public.notification_suppressions(email) where lifted_at is null;
create table public.notification_outbox(
 id uuid primary key default gen_random_uuid(),
 dedupe_key text not null unique check(length(dedupe_key) between 3 and 200),
 template text not null check(template ~ '^[a-z]+(\.[a-z_]+)+$'),
 category text not null check(category in('assignment','review','weekly','invitation','ticket','message','mentoring','news','operations')),
 recipient_user_id uuid references public.profiles,
 recipient_email text not null check(recipient_email=lower(recipient_email) and length(recipient_email) between 3 and 254),
 sender text not null check(length(sender) between 3 and 200 and sender !~ '[\r\n]'),
 subject text not null check(length(subject) between 3 and 200 and subject !~ '[\r\n]'),
 body_text text not null check(length(body_text) between 1 and 20000),
 state text not null default 'queued' check(state in('queued','sending','sent','delivered','delayed','bounced','complained','failed','dead','suppressed')),
 attempts integer not null default 0 check(attempts between 0 and 10),
 next_attempt_at timestamptz not null default now(),
 lease uuid,lease_until timestamptz,
 provider text not null default 'resend' check(provider in('resend')),
 provider_id text unique check(length(provider_id)<=120),
 last_error text check(length(last_error)<=300),
 created_at timestamptz not null default now(),sent_at timestamptz,delivered_at timestamptz,updated_at timestamptz not null default now()
);
create index notification_outbox_ready_idx on public.notification_outbox(next_attempt_at) where state in('queued','failed','sending');
create index notification_outbox_recent_idx on public.notification_outbox(created_at desc);
create table public.notification_delivery_events(
 event_id text primary key check(length(event_id) between 3 and 120),
 provider_id text not null,type text not null check(length(type) between 3 and 60),
 occurred_at timestamptz not null,received_at timestamptz not null default now(),
 outbox_id uuid references public.notification_outbox
);
create index notification_delivery_events_provider_idx on public.notification_delivery_events(provider_id);
-- In-app channel: one row per user and key; read state reuses notice_read_states.
create table public.user_inbox_notifications(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles on delete cascade,
 dedupe_key text not null check(length(dedupe_key) between 3 and 200),
 category text not null check(category in('assignment','review','weekly','invitation','ticket','message','mentoring','news','operations')),
 title text not null check(length(title) between 3 and 200),
 href text not null check(href ~ '^/[A-Za-z0-9/_?=&.%-]*$' and length(href)<=300),
 created_at timestamptz not null default now(),
 unique(user_id,dedupe_key)
);
create index user_inbox_notifications_user_idx on public.user_inbox_notifications(user_id,created_at desc);

-- Email: suppressed addresses never reach the provider; a disabled category becomes «suppressed» too.
create function public.notify_email(p_dedupe text,p_template text,p_category text,p_user uuid,p_email text,p_sender text,p_subject text,p_body text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare o uuid;v_email text=lower(trim(p_email));blocked boolean;
begin
 blocked=exists(select 1 from public.notification_suppressions x where x.email=v_email and x.lifted_at is null)
  or (p_user is not null and exists(select 1 from public.notice_preferences n where n.user_id=p_user and p_category=any(n.disabled_types)));
 insert into public.notification_outbox(dedupe_key,template,category,recipient_user_id,recipient_email,sender,subject,body_text,state)
  values(p_dedupe,p_template,p_category,p_user,v_email,p_sender,p_subject,p_body,case when blocked then 'suppressed' else 'queued' end)
  on conflict(dedupe_key) do nothing returning id into o;
 if o is null then select id into o from public.notification_outbox where dedupe_key=p_dedupe;end if;
 return o;
end $$;
create function public.notify_in_app(p_user uuid,p_dedupe text,p_category text,p_title text,p_href text) returns uuid language plpgsql security invoker set search_path='' as $$
declare n uuid;
begin
 if exists(select 1 from public.notice_preferences x where x.user_id=p_user and p_category=any(x.disabled_types)) then return null;end if;
 insert into public.user_inbox_notifications(user_id,dedupe_key,category,title,href) values(p_user,p_dedupe,p_category,p_title,p_href)
  on conflict(user_id,dedupe_key) do nothing returning id into n;
 return n;
end $$;
create function public.notify_claim(p_limit integer default 20) returns setof public.notification_outbox language plpgsql security invoker set search_path='' as $$
begin
 return query update public.notification_outbox o set state='sending',lease=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=o.attempts+1,updated_at=now()
  where o.id in(select x.id from public.notification_outbox x where (x.state in('queued','failed') and x.next_attempt_at<=now() or x.state='sending' and x.lease_until<now()) and x.attempts<6
   and not exists(select 1 from public.notification_suppressions s where s.email=x.recipient_email and s.lifted_at is null)
   order by x.next_attempt_at for update skip locked limit least(50,greatest(1,p_limit)))
  returning o.*;
end $$;
create function public.notify_finish(p_id uuid,p_lease uuid,p_ok boolean,p_provider_id text,p_error text,p_retryable boolean default true) returns text language plpgsql security invoker set search_path='' as $$
declare o public.notification_outbox;next_state text;
begin
 select * into o from public.notification_outbox where id=p_id and lease=p_lease and state='sending' for update;
 if not found then return 'lease_lost';end if;
 next_state=case when p_ok then 'sent' when not p_retryable or o.attempts>=6 then 'dead' else 'failed' end;
 update public.notification_outbox set state=next_state,provider_id=coalesce(left(p_provider_id,120),provider_id),sent_at=case when p_ok then now() else sent_at end,
  last_error=case when p_ok then null else left(p_error,300) end,lease=null,lease_until=null,updated_at=now(),
  next_attempt_at=case when next_state='failed' then now()+least(interval '6 hours',interval '5 minutes'*power(3,o.attempts-1)) else next_attempt_at end where id=o.id;
 return next_state;
end $$;
-- Provider events: idempotent per event id; delivery states only move forward; bounces/complaints suppress the address.
create function public.notify_delivery_event(p_event_id text,p_provider_id text,p_type text,p_occurred timestamptz) returns text language plpgsql security invoker set search_path='' as $$
declare o public.notification_outbox;next_state text;
begin
 select * into o from public.notification_outbox where provider_id=p_provider_id for update;
 insert into public.notification_delivery_events(event_id,provider_id,type,occurred_at,outbox_id) values(p_event_id,p_provider_id,p_type,p_occurred,o.id) on conflict do nothing;
 if not found then return 'duplicate';end if;
 if o.id is null then return 'unknown_message';end if;
 next_state=case p_type when 'email.delivered' then 'delivered' when 'email.bounced' then 'bounced' when 'email.complained' then 'complained' when 'email.delivery_delayed' then 'delayed' else null end;
 if next_state is null then return 'ignored';end if;
 -- Terminal states (bounced/complained) win over delivered; delivered wins over delayed.
 if o.state in('bounced','complained') or (o.state='delivered' and next_state='delayed') then return 'kept';end if;
 update public.notification_outbox set state=next_state,delivered_at=case when next_state='delivered' then p_occurred else delivered_at end,updated_at=now() where id=o.id;
 if next_state in('bounced','complained') then
  insert into public.notification_suppressions(email,reason,source_event) values(o.recipient_email,case next_state when 'bounced' then 'bounce' else 'complaint' end,p_event_id) on conflict(email) where lifted_at is null do nothing;
 end if;
 return next_state;
end $$;
create function public.notify_unsuppress(p_actor uuid,p_email text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if not public.ops_staff_allowed(p_actor) then raise exception 'FORBIDDEN';end if;
 update public.notification_suppressions x set lifted_at=now(),lifted_by=p_actor where x.email=lower(trim(p_email)) and x.lifted_at is null;
 if not found then return false;end if;
 insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,metadata) values(p_actor,'notification_unsuppressed','notification_suppression',md5(lower(trim(p_email))),'{}'::jsonb);
 return true;
end $$;

-- ── Seguridad ────────────────────────────────────────────────────────────────
alter table public.ops_jobs enable row level security;
alter table public.ops_job_attempts enable row level security;
alter table public.ops_schedules enable row level security;
alter table public.notification_suppressions enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.notification_delivery_events enable row level security;
alter table public.user_inbox_notifications enable row level security;
revoke all on public.ops_jobs,public.ops_job_attempts,public.ops_schedules,public.notification_suppressions,public.notification_outbox,public.notification_delivery_events,public.user_inbox_notifications from public,anon,authenticated;
grant select,insert,update on public.ops_jobs,public.ops_schedules,public.notification_outbox to service_role;
grant select,insert on public.ops_job_attempts,public.notification_delivery_events,public.user_inbox_notifications to service_role;
grant select,insert,update on public.notification_suppressions to service_role;
-- Users read only their own in-app notifications.
grant select on public.user_inbox_notifications to authenticated;
create policy user_inbox_notifications_own on public.user_inbox_notifications for select to authenticated using (user_id=(select auth.uid()));
revoke all on function public.ops_enqueue(text,text,jsonb,integer,timestamptz,integer,uuid),public.ops_tick_schedules(),public.ops_claim(text[],integer),
 public.ops_finish(uuid,uuid,boolean,text,boolean,jsonb,integer),public.ops_staff_allowed(uuid),public.ops_manual(uuid,uuid,text),
 public.notify_email(text,text,text,uuid,text,text,text,text),public.notify_in_app(uuid,text,text,text,text),public.notify_claim(integer),
 public.notify_finish(uuid,uuid,boolean,text,text,boolean),public.notify_delivery_event(text,text,text,timestamptz),public.notify_unsuppress(uuid,text) from public,anon,authenticated;
grant execute on function public.ops_enqueue(text,text,jsonb,integer,timestamptz,integer,uuid),public.ops_tick_schedules(),public.ops_claim(text[],integer),
 public.ops_finish(uuid,uuid,boolean,text,boolean,jsonb,integer),public.ops_staff_allowed(uuid),public.ops_manual(uuid,uuid,text),
 public.notify_email(text,text,text,uuid,text,text,text,text),public.notify_in_app(uuid,text,text,text,text),public.notify_claim(integer),
 public.notify_finish(uuid,uuid,boolean,text,text,boolean),public.notify_delivery_event(text,text,text,timestamptz),public.notify_unsuppress(uuid,text) to service_role;

-- ── Programación ─────────────────────────────────────────────────────────────
insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority) values
 ('notify.dispatch',5,0,10),
 ('finance.daily',1440,820,50) -- 13:40 UTC
on conflict(kind) do nothing;

-- Dedicated «ops» callback for pg_cron. Existing Block A objects are left untouched: the runner has its
-- own request log (about 290 rows a day, kept without deletion) and reuses only the Vault credential.
create table public.ops_runner_requests(
 request_id bigint primary key,requested_at timestamptz not null default now(),status integer,timed_out boolean,reported boolean not null default false
);
create index ops_runner_requests_time_idx on public.ops_runner_requests(requested_at);
alter table public.ops_runner_requests enable row level security;
revoke all on public.ops_runner_requests from public,anon,authenticated;
grant select on public.ops_runner_requests to service_role;
create function codezero_private.run_ops_worker() returns bigint language plpgsql security definer set search_path='' as $$
declare credential text;request bigint;x record;
begin
 select decrypted_secret into credential from vault.decrypted_secrets where name='garciloga_block_a_worker_20261021' limit 1;
 if credential is null then raise exception 'WORKER_CREDENTIAL_NOT_CONFIGURED';end if;
 -- Status/timeout only; response bodies and headers are never copied.
 update public.ops_runner_requests w set status=response.status_code,timed_out=response.timed_out from net._http_response response where w.request_id=response.id and not w.reported;
 for x in select * from public.ops_runner_requests where not reported and (status is not null or timed_out) for update loop
  if coalesce(x.status,503)>=500 or x.timed_out or x.status in (401,403,404) then
   perform public.record_operation_event('operations',503,0,null,null,'production',gen_random_uuid());
  end if;
  update public.ops_runner_requests set reported=true where request_id=x.request_id;
 end loop;
 request=net.http_get(url:='https://codezero-nine.vercel.app/api/cron/ops',headers:=jsonb_build_object('Authorization','Bearer '||credential),timeout_milliseconds:=300000);
 insert into public.ops_runner_requests(request_id) values(request);return request;
end $$;
revoke all on function codezero_private.run_ops_worker() from public,anon,authenticated,service_role;
create function codezero_private.activate_ops_worker() returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from vault.secrets where name='garciloga_block_a_worker_20261021') then raise exception 'WORKER_CREDENTIAL_NOT_CONFIGURED';end if;
 perform cron.schedule('garciloga-ops-runner','*/5 * * * *','select codezero_private.run_ops_worker();');
end $$;
revoke all on function codezero_private.activate_ops_worker() from public,anon,authenticated,service_role;
create function public.ops_runner_state() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('active',exists(select 1 from cron.job where jobname='garciloga-ops-runner' and active),'last_requested',(select max(requested_at) from public.ops_runner_requests),
  'recent_failures',(select count(*) from public.ops_runner_requests where requested_at>now()-interval '1 hour' and (status>=500 or status in (401,403,404) or timed_out)));
$$;
revoke all on function public.ops_runner_state() from public,anon,authenticated;
grant execute on function public.ops_runner_state() to service_role;
