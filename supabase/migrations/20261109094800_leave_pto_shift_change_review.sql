-- Detect changed published shifts that intersect already-approved Time Off.
-- Alert and record evidence, never silently rebook ledger units or paid hours.
create table public.leave_shift_change_alerts(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 request_id uuid not null,
 shift_id uuid not null,
 event_seq bigint generated always as identity,
 old_shift jsonb not null,
 new_shift jsonb not null,
 delta_sha256 text not null check(delta_sha256~'^[a-f0-9]{64}$'),
 created_at timestamptz not null default clock_timestamp(),
 unique(tenant_id,id),unique(tenant_id,event_seq),
 foreign key(tenant_id,request_id) references public.leave_requests(tenant_id,id),
 foreign key(tenant_id,shift_id) references public.tt_shifts_scheduled(organization_id,id)
);
create index leave_shift_change_request_idx on public.leave_shift_change_alerts(tenant_id,request_id,event_seq desc);
create index leave_shift_change_shift_idx on public.leave_shift_change_alerts(tenant_id,shift_id,event_seq desc);
alter table public.leave_shift_change_alerts enable row level security;
revoke all on public.leave_shift_change_alerts from public,anon,authenticated,service_role;
grant select on public.leave_shift_change_alerts to service_role;
create trigger leave_shift_change_immutable before update or delete on public.leave_shift_change_alerts
 for each row execute function codezero_private.leave_immutable();
create trigger leave_shift_change_no_truncate before truncate on public.leave_shift_change_alerts
 for each statement execute function codezero_private.leave_immutable();

create table public.leave_shift_change_reviews(
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 alert_id uuid not null,
 actor_id uuid not null,
 action text not null check(action in ('ACKNOWLEDGED_FOR_MANUAL_REVIEW','ESCALATED_FOR_CORRECTION')),
 reason text not null check(length(btrim(reason)) between 10 and 2000),
 idempotency_key uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(tenant_id,alert_id),
 unique(tenant_id,idempotency_key),
 foreign key(tenant_id,alert_id) references public.leave_shift_change_alerts(tenant_id,id),
 foreign key(tenant_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_shift_change_review_actor_idx on public.leave_shift_change_reviews(tenant_id,actor_id);
alter table public.leave_shift_change_reviews enable row level security;
revoke all on public.leave_shift_change_reviews from public,anon,authenticated,service_role;
grant select on public.leave_shift_change_reviews to service_role;
create trigger leave_shift_change_review_immutable before update or delete on public.leave_shift_change_reviews
 for each row execute function codezero_private.leave_immutable();
create trigger leave_shift_change_review_no_truncate before truncate on public.leave_shift_change_reviews
 for each statement execute function codezero_private.leave_immutable();

create function codezero_private.leave_detect_shift_change() returns trigger
 language plpgsql security definer set search_path='' as $$
declare old_doc jsonb;new_doc jsonb;digest text;leave_row record;dst uuid;
begin
 if row(old.organization_id,old.employee_id,old.start_utc,old.end_utc,old.expected_break_minutes)
  is not distinct from
  row(new.organization_id,new.employee_id,new.start_utc,new.end_utc,new.expected_break_minutes)
 then return new;end if;
 -- Do not treat employee changes as innocuous or detach a request from its shift.
 old_doc:=jsonb_build_object('employeeId',old.employee_id,'startUtc',old.start_utc,
  'endUtc',old.end_utc,'breakMinutes',old.expected_break_minutes);
 new_doc:=jsonb_build_object('employeeId',new.employee_id,'startUtc',new.start_utc,
  'endUtc',new.end_utc,'breakMinutes',new.expected_break_minutes);
 digest:=encode(sha256(convert_to((old_doc||jsonb_build_object('after',new_doc))::text,'UTF8')),'hex');
 for leave_row in
  select distinct r.id,r.employee_id from public.leave_requests r
  join public.tt_employees e on e.organization_id=r.tenant_id and e.id=r.employee_id
  where r.tenant_id=old.organization_id and r.status='APPROVED'
  and (
   exists(select 1 from public.leave_request_intervals i
    where i.tenant_id=r.tenant_id and i.request_id=r.id and i.shift_id=old.id)
   or (r.employee_id=old.employee_id and
     (old.start_utc at time zone coalesce(e.timezone,'UTC'))::date between r.start_date and r.end_date)
   or (r.employee_id=new.employee_id and
     (new.start_utc at time zone coalesce(e.timezone,'UTC'))::date between r.start_date and r.end_date)
  )
 loop
  insert into public.leave_shift_change_alerts(tenant_id,request_id,shift_id,old_shift,new_shift,delta_sha256)
  values(old.organization_id,leave_row.id,old.id,old_doc,new_doc,digest);
  select e.user_id into dst from public.tt_employees e
   where e.organization_id=old.organization_id and e.id=leave_row.employee_id;
  perform codezero_private.leave_enqueue_notice(old.organization_id,dst,
    'leave.schedule_changed',leave_row.id,
    'Se modificó un turno relacionado con tu ausencia aprobada');
  for dst in select m.user_id from public.organization_memberships m
    where m.organization_id=old.organization_id and m.active and m.role in ('admin','owner')
  loop
   perform codezero_private.leave_enqueue_notice(old.organization_id,dst,
    'leave.schedule_review',leave_row.id,
    'RR. HH.: un cambio de turno necesita revisión de ausencia');
  end loop;
 end loop;
 return new;
end $$;
revoke all on function codezero_private.leave_detect_shift_change() from public,anon,authenticated,service_role;
create trigger leave_detect_schedule_change_after_update
 after update of employee_id,start_utc,end_utc,expected_break_minutes
 on public.tt_shifts_scheduled for each row execute function codezero_private.leave_detect_shift_change();

create function public.leave_review_shift_change(
 t uuid,alert uuid,actor uuid,decision text,why text,key_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare source_alert public.leave_shift_change_alerts%rowtype;
 previous public.leave_shift_change_reviews%rowtype;review_id uuid;
begin
 if t is null or alert is null or actor is null or key_id is null or
  decision not in ('ACKNOWLEDGED_FOR_MANUAL_REVIEW','ESCALATED_FOR_CORRECTION') or
  why is null or length(btrim(why)) not between 10 and 2000
 then raise exception 'LEAVE_SHIFT_REVIEW_INVALID' using errcode='23514';end if;
 if not exists(select 1 from public.organization_memberships m
  where m.organization_id=t and m.user_id=actor and m.active and m.role in ('admin','owner'))
 then raise exception 'LEAVE_SHIFT_REVIEW_ADMIN_REQUIRED' using errcode='42501';end if;
 select * into source_alert from public.leave_shift_change_alerts
  where tenant_id=t and id=alert for update;
 if not found then raise exception 'LEAVE_SHIFT_ALERT_NOT_FOUND' using errcode='23514';end if;
 select * into previous from public.leave_shift_change_reviews
  where tenant_id=t and idempotency_key=key_id;
 if found then
  if previous.alert_id<>alert or previous.actor_id<>actor or previous.action<>decision
   or previous.reason<>btrim(why)
  then raise exception 'LEAVE_SHIFT_REVIEW_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('reviewId',previous.id,'replayed',true,'ledgerChanged',false);
 end if;
 if exists(select 1 from public.leave_shift_change_reviews where tenant_id=t and alert_id=alert)
 then raise exception 'LEAVE_SHIFT_ALERT_ALREADY_REVIEWED' using errcode='23514';end if;
 insert into public.leave_shift_change_reviews(tenant_id,alert_id,actor_id,action,reason,idempotency_key)
 values(t,alert,actor,decision,btrim(why),key_id) returning id into review_id;
 return jsonb_build_object('reviewId',review_id,'replayed',false,
   'ledgerChanged',false,'attendanceChanged',false);
end $$;
revoke all on function public.leave_review_shift_change(uuid,uuid,uuid,text,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_review_shift_change(uuid,uuid,uuid,text,text,uuid) to service_role;

create function public.leave_list_shift_change_alerts(
 t uuid,actor uuid,max_rows integer default 100
) returns jsonb language plpgsql security definer set search_path='' as $$
declare output jsonb;
begin
 if t is null or actor is null or max_rows is null or max_rows<1 or max_rows>200
 then raise exception 'LEAVE_SHIFT_ALERT_LIST_INVALID' using errcode='23514';end if;
 if not exists(select 1 from public.organization_memberships m
  where m.organization_id=t and m.user_id=actor and m.active and m.role in ('admin','owner'))
 then raise exception 'LEAVE_SHIFT_ALERT_ADMIN_REQUIRED' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',a.id,'requestId',a.request_id,'shiftId',a.shift_id,'createdAt',a.created_at,
  'oldShift',a.old_shift,'newShift',a.new_shift,'deltaSha256',a.delta_sha256,
  'reviewAction',r.action,'reviewReason',r.reason)
  order by a.event_seq desc),'[]'::jsonb)
 into output from (select * from public.leave_shift_change_alerts
  where tenant_id=t order by event_seq desc limit max_rows) a
 left join public.leave_shift_change_reviews r on r.tenant_id=a.tenant_id and r.alert_id=a.id;
 return output;
end $$;
revoke all on function public.leave_list_shift_change_alerts(uuid,uuid,integer)
 from public,anon,authenticated;
grant execute on function public.leave_list_shift_change_alerts(uuid,uuid,integer) to service_role;
