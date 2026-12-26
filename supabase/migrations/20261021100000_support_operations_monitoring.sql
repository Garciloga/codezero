-- Private, allowlisted operational telemetry; application writes remain authoritative.
create table public.operation_events (
 id bigint generated always as identity primary key,
 created_at timestamptz not null default now(),
 event text not null check(event in ('invitation','team','progress','ticket','storage','webhook','session','registration','runtime','operations','backup','integrity','payment')),
 status integer not null check(status between 100 and 599),
 duration_ms integer not null check(duration_ms between 0 and 3600000),
 actor text check(actor is null or actor ~ '^[0-9a-f]{32}$'),
 tenant text check(tenant is null or tenant ~ '^[0-9a-f]{32}$'),
 environment text not null check(environment in ('production','preview','development','unknown')),
 correlation_id uuid not null
);
alter table public.operation_events enable row level security;
revoke all on public.operation_events from public,anon,authenticated;
grant select,insert,delete on public.operation_events to service_role;
grant usage,select on sequence public.operation_events_id_seq to service_role;
create index operation_events_window_idx on public.operation_events(environment,created_at desc,event);
create index operation_events_retention_idx on public.operation_events(created_at);
create function public.record_operation_event(p_event text,p_status integer,p_duration integer,p_actor text,p_tenant text,p_environment text,p_correlation uuid)
returns void language sql security invoker set search_path='' as $$
 insert into public.operation_events(event,status,duration_ms,actor,tenant,environment,correlation_id)
 values(p_event,p_status,p_duration,p_actor,p_tenant,p_environment,p_correlation);
$$;
create function public.operation_monitor_snapshot()
returns table(event text,total bigint,failures bigint,denied bigint,last_seen timestamptz)
language sql stable security invoker set search_path='' as $$
 select event,count(*),count(*) filter(where status>=500),count(*) filter(where status in (401,403)),max(created_at)
 from public.operation_events where created_at>=now()-interval '15 minutes' and environment='production' group by event order by event;
$$;
create function public.purge_operation_events() returns bigint language plpgsql security invoker set search_path='' as $$
declare removed bigint;
begin delete from public.operation_events where created_at<now()-interval '30 days';get diagnostics removed=row_count;return removed;end;
$$;
revoke all on function public.record_operation_event(text,integer,integer,text,text,text,uuid),public.operation_monitor_snapshot(),public.purge_operation_events() from public,anon,authenticated;
grant execute on function public.record_operation_event(text,integer,integer,text,text,text,uuid),public.operation_monitor_snapshot(),public.purge_operation_events() to service_role;
-- Mutations pass through the server's image decoder, size/pixel limits and active-account check.
drop policy if exists profile_photos_insert on storage.objects;
drop policy if exists profile_photos_update on storage.objects;
drop policy if exists profile_photos_delete on storage.objects;
-- A restrictive policy intersects every existing own-photo SELECT policy, including future additions.
create policy profile_photos_active_account on storage.objects as restrictive for select to authenticated
 using (bucket_id<>'profile-photos' or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and p.deleted_at is null));
