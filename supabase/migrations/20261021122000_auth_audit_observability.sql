alter table public.operation_events add column source_event_id text;
create unique index operation_events_source_idx on public.operation_events(source_event_id) where source_event_id is not null;
-- No email, IP, user agent, token or original audit payload leaves auth schema.
create function codezero_private.import_auth_operation_events(p_environment text)
returns integer language plpgsql security definer set search_path='' as $$
declare copied integer;
begin
 if p_environment not in ('production','preview','development') then raise exception 'INVALID_ENVIRONMENT';end if;
 insert into public.operation_events(created_at,event,status,duration_ms,environment,correlation_id,source_event_id)
 select a.created_at,case when a.payload->>'action'='user_signedup' then 'registration' else 'session' end,200,0,p_environment,gen_random_uuid(),'auth:'||a.id::text
 from auth.audit_log_entries a where a.created_at>=now()-interval '1 day' and a.payload->>'action' in ('token_revoked','logout','user_signedup','invite_accepted','user_modified')
 and not exists(select 1 from public.operation_events e where e.source_event_id='auth:'||a.id::text)
 order by a.created_at,a.id limit 1000 on conflict do nothing;
 get diagnostics copied=row_count;return copied;
end $$;
revoke all on function codezero_private.import_auth_operation_events(text) from public,anon,authenticated;
grant execute on function codezero_private.import_auth_operation_events(text) to service_role;
create function public.import_auth_operation_events(p_environment text) returns integer language sql security invoker set search_path='' as $$select codezero_private.import_auth_operation_events(p_environment)$$;
revoke all on function public.import_auth_operation_events(text) from public,anon,authenticated;
grant execute on function public.import_auth_operation_events(text) to service_role;
