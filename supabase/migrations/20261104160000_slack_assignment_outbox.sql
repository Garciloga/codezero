-- Slack phase 2: tenant-scoped, private, retryable course-assignment outbox.
-- Independent from Garciloga email/ops jobs. No external API calls in triggers.
begin;
create table public.organization_slack_outbox (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 assignment_id uuid not null references public.organization_course_assignments(id) on delete cascade,
 category text not null default 'assignment' check(category='assignment'),
 state text not null default 'queued' check(state in ('queued','delivering','retry','sent','dead','cancelled')),
 attempts integer not null default 0 check(attempts between 0 and 10),
 max_attempts integer not null default 5 check(max_attempts between 1 and 10),
 run_after timestamptz not null default now(),
 lease uuid, lease_until timestamptz,
 provider_ts text check(length(provider_ts)<=64),
 last_error text check(length(last_error)<=120),
 created_at timestamptz not null default now(),
 finished_at timestamptz,
 unique(organization_id,assignment_id),
 check(state <> 'delivering' or (lease is not null and lease_until is not null))
);
create index organization_slack_outbox_ready_idx on public.organization_slack_outbox(run_after,created_at)
 where state in ('queued','retry','delivering');
create index organization_slack_outbox_org_idx on public.organization_slack_outbox(organization_id,created_at desc);
alter table public.organization_slack_outbox enable row level security;
revoke all on public.organization_slack_outbox from public,anon,authenticated;
grant select,insert,update on public.organization_slack_outbox to service_role;

-- The existing course-assignment SQL runs with service_role. Fail-open:
-- Slack cannot prevent learning assignments if its queue is unavailable.
create function codezero_private.slack_enqueue_course_assignment()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  begin
    if exists (
      select 1 from public.organization_slack_connections c
      where c.organization_id=new.organization_id and c.disconnected_at is null
        and c.access_token_ciphertext is not null and c.notifications_enabled
        and c.notification_channel_id is not null
        and 'assignment'=any(c.notification_categories)
    ) then
      insert into public.organization_slack_outbox(organization_id,assignment_id)
      values(new.organization_id,new.id)
      on conflict(organization_id,assignment_id) do nothing;
    end if;
  exception when others then
    -- No data or secrets in the warning. The assignment itself must commit.
    raise warning 'Slack assignment enqueue unavailable';
  end;
  return new;
end $$;
revoke all on function codezero_private.slack_enqueue_course_assignment() from public,anon,authenticated;
create trigger slack_course_assignment_created
  after insert on public.organization_course_assignments
  for each row execute function codezero_private.slack_enqueue_course_assignment();

-- Claim at most one message per organization per pass; sends never exceed
-- a channel burst of one message per worker pass.
create function public.slack_outbox_claim(p_limit integer default 4)
returns setof public.organization_slack_outbox
language plpgsql security invoker set search_path='' as $$
begin
 return query
 with eligible as (
  select q.id, row_number() over(partition by q.organization_id order by q.created_at,q.id) as rn
  from public.organization_slack_outbox q
  where q.attempts < q.max_attempts
    and ((q.state in ('queued','retry') and q.run_after<=now())
      or (q.state='delivering' and q.lease_until<now()))
 ), winners as (
  select q.id from public.organization_slack_outbox q
  join eligible e on e.id=q.id and e.rn=1
  where q.attempts<q.max_attempts
    and ((q.state in ('queued','retry') and q.run_after<=now())
      or (q.state='delivering' and q.lease_until<now()))
  order by q.created_at for update of q skip locked limit least(4,greatest(1,p_limit))
 )
 update public.organization_slack_outbox o
  set state='delivering',lease=gen_random_uuid(),lease_until=now()+interval '90 seconds',attempts=o.attempts+1
 from winners w where w.id=o.id returning o.*;
end $$;
create function public.slack_outbox_finish(
 p_id uuid,p_lease uuid,p_ok boolean,p_error text default null,
 p_retryable boolean default true,p_retry_seconds integer default 30,p_message_ts text default null
) returns text language plpgsql security invoker set search_path='' as $$
declare q public.organization_slack_outbox; v_state text;
begin
 select * into q from public.organization_slack_outbox
 where id=p_id and lease=p_lease and state='delivering' for update;
 if not found then return 'lease_lost';end if;
 v_state=case when p_ok then 'sent' when not p_retryable or q.attempts>=q.max_attempts then 'dead' else 'retry' end;
 update public.organization_slack_outbox
 set state=v_state,lease=null,lease_until=null,
     last_error=case when p_ok then null else left(coalesce(p_error,'SLACK_DELIVERY_FAILED'),120) end,
     provider_ts=case when p_ok then left(p_message_ts,64) else provider_ts end,
     run_after=case when v_state='retry' then now()+make_interval(secs=>least(3600,greatest(10,p_retry_seconds))) else run_after end,
     finished_at=case when v_state in ('sent','dead') then now() else null end
 where id=q.id;
 return v_state;
end $$;
revoke all on function public.slack_outbox_claim(integer),public.slack_outbox_finish(uuid,uuid,boolean,text,boolean,integer,text) from public,anon,authenticated;
grant execute on function public.slack_outbox_claim(integer),public.slack_outbox_finish(uuid,uuid,boolean,text,boolean,integer,text) to service_role;
commit;
