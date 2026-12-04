begin;

create table public.service360_calls (
  organization_id uuid not null,
  id uuid not null,
  ticket_id uuid not null,
  direction text not null check (direction in ('inbound','outbound')),
  outcome text not null check (outcome in ('answered','missed','voicemail','failed')),
  duration_seconds integer check (duration_seconds between 0 and 86400),
  recorded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (organization_id,id),
  foreign key (organization_id,ticket_id) references public.service360_tickets(organization_id,id),
  check (outcome<>'answered' or duration_seconds is not null)
);
create index service360_calls_ticket_idx on public.service360_calls(organization_id,ticket_id,created_at desc,id);
alter table public.service360_calls enable row level security;
revoke all on public.service360_calls from public,anon,authenticated,service_role;
grant select on public.service360_calls to authenticated;
create policy service360_call_read on public.service360_calls for select to authenticated
  using (codezero_private.service360_can(organization_id,'read'));
create trigger service360_limit_call before insert on public.service360_calls
  for each row execute function codezero_private.service360_limit_write();

create function codezero_private.service360_record_call(
  p_org uuid,p_ticket uuid,p_call uuid,p_direction text,p_outcome text,p_duration integer
) returns text language plpgsql security definer set search_path='' as $$
declare existing public.service360_calls;
begin
  if not codezero_private.service360_can(p_org,'write') then
    raise exception using errcode='42501',message='SERVICE360_CALL_FORBIDDEN';
  end if;
  if p_ticket is null or p_call is null
    or p_direction is null or p_direction not in ('inbound','outbound')
    or p_outcome is null or p_outcome not in ('answered','missed','voicemail','failed')
    or (p_duration is not null and p_duration not between 0 and 86400)
    or (p_outcome='answered' and p_duration is null)
  then return 'invalid'; end if;
  perform 1 from public.service360_tickets t where (t.organization_id,t.id)=(p_org,p_ticket) for update;
  if not found then return 'invalid'; end if;

  select * into existing from public.service360_calls where (organization_id,id)=(p_org,p_call);
  if found then
    if (existing.ticket_id,existing.direction,existing.outcome,existing.duration_seconds,existing.recorded_by)
      is not distinct from (p_ticket,p_direction,p_outcome,p_duration,auth.uid()) then return 'saved'; end if;
    return 'conflict';
  end if;

  insert into public.service360_calls(organization_id,id,ticket_id,direction,outcome,duration_seconds)
  values(p_org,p_call,p_ticket,p_direction,p_outcome,p_duration)
  on conflict (organization_id,id) do nothing;
  if not found then return 'conflict'; end if;
  insert into public.service360_audit(organization_id,entity,entity_id,ticket_id,action,actor_id,changes)
  values(p_org,'service360_calls',p_call::text,p_ticket,'INSERT',auth.uid(),
    jsonb_strip_nulls(jsonb_build_object('direction',p_direction,'outcome',p_outcome,'duration_seconds',p_duration)));
  return 'saved';
end
$$;

create function public.service360_record_call(
  p_org uuid,p_ticket uuid,p_call uuid,p_direction text,p_outcome text,p_duration integer
) returns text language sql security invoker set search_path='' as $$
  select codezero_private.service360_record_call($1,$2,$3,$4,$5,$6)
$$;

revoke all on function codezero_private.service360_record_call(uuid,uuid,uuid,text,text,integer),
  public.service360_record_call(uuid,uuid,uuid,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_record_call(uuid,uuid,uuid,text,text,integer),
  public.service360_record_call(uuid,uuid,uuid,text,text,integer) to authenticated;

commit;
