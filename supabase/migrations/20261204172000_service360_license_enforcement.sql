begin;

-- Enforces optional monthly plan limits from service360_plan_limits at the
-- single point every entry path shares: new tickets (manual, channel API,
-- WhatsApp, email, web) and new call records. Messages on existing tickets are
-- never blocked. Without a plan row or with a null limit nothing changes.
-- Rollback: drop trigger service360_ticket_limit on public.service360_tickets;
--   drop trigger service360_call_limit on public.service360_calls;
--   drop function codezero_private.service360_enforce_ticket_limit();
--   drop function codezero_private.service360_enforce_call_limit();
create function codezero_private.service360_enforce_ticket_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cap integer;
  used integer;
  month_start timestamptz := date_trunc('month', statement_timestamp() at time zone 'UTC') at time zone 'UTC';
begin
  select l.monthly_conversations into cap from public.service360_plan_limits l where l.organization_id = new.organization_id;
  if cap is null then return new; end if;
  -- Serialize concurrent creations of one organization so the cap cannot be overshot.
  perform pg_advisory_xact_lock(hashtextextended('service360:limit:tickets:' || new.organization_id::text, 0));
  select count(*) into used from public.service360_tickets t
    where t.organization_id = new.organization_id and t.created_at >= month_start;
  if used >= cap then
    raise exception using errcode = 'P0001', message = 'SERVICE360_LIMIT_CONVERSATIONS';
  end if;
  return new;
end
$$;
revoke all on function codezero_private.service360_enforce_ticket_limit() from public, anon, authenticated, service_role;
create trigger service360_ticket_limit before insert on public.service360_tickets
  for each row execute function codezero_private.service360_enforce_ticket_limit();

create function codezero_private.service360_enforce_call_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cap integer;
  used_seconds bigint;
  month_start timestamptz := date_trunc('month', statement_timestamp() at time zone 'UTC') at time zone 'UTC';
begin
  select l.monthly_voice_minutes into cap from public.service360_plan_limits l where l.organization_id = new.organization_id;
  if cap is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('service360:limit:voice:' || new.organization_id::text, 0));
  select coalesce(sum(c.duration_seconds), 0) into used_seconds from public.service360_calls c
    where c.organization_id = new.organization_id and c.created_at >= month_start;
  if used_seconds >= cap::bigint * 60 then
    raise exception using errcode = 'P0001', message = 'SERVICE360_LIMIT_VOICE';
  end if;
  return new;
end
$$;
revoke all on function codezero_private.service360_enforce_call_limit() from public, anon, authenticated, service_role;
create trigger service360_call_limit before insert on public.service360_calls
  for each row execute function codezero_private.service360_enforce_call_limit();

commit;
