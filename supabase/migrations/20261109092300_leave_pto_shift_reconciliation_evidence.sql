-- Immutable, tenant-scoped reconciliation evidence for split Time Off sessions.
-- It records presence windows, not payable worked minutes. No payroll writes.
create table public.leave_shift_reconciliation_runs (
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 shift_id uuid not null,
 employee_id uuid not null,
 source_hash text not null check(source_hash ~ '^[a-f0-9]{32}$'),
 schema_version text not null default 'leave-presence-reconcile-v1',
 state text not null check(state in ('COVERED','REQUIRES_REVIEW')),
 scheduled_minutes integer not null check(scheduled_minutes>=0),
 approved_leave_minutes integer not null check(approved_leave_minutes>=0),
 presence_minutes integer not null check(presence_minutes>=0),
 uncovered_minutes integer not null check(uncovered_minutes>=0),
 has_overlap boolean not null default false,
 has_leave_work_collision boolean not null default false,
 unresolved_breaks boolean not null default false,
 evidence jsonb not null,
 created_by_actor_id uuid not null,
 created_at timestamptz not null default now(),
 unique(tenant_id,shift_id,source_hash),
 foreign key(tenant_id,shift_id) references public.tt_shifts_scheduled(organization_id,id),
 foreign key(tenant_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(tenant_id,created_by_actor_id) references public.organization_memberships(organization_id,user_id)
);
create index leave_shift_reconcile_history_idx on public.leave_shift_reconciliation_runs(tenant_id,shift_id,created_at desc);
alter table public.leave_shift_reconciliation_runs enable row level security;
revoke all on public.leave_shift_reconciliation_runs from public,anon,authenticated,service_role;
grant select on public.leave_shift_reconciliation_runs to service_role;
create trigger leave_shift_reconcile_immutable before update or delete on public.leave_shift_reconciliation_runs
 for each row execute function codezero_private.leave_immutable();
create trigger leave_shift_reconcile_no_truncate before truncate on public.leave_shift_reconciliation_runs
 for each statement execute function codezero_private.leave_immutable();

-- PostgreSQL multiranges union evidence spans to avoid counting overlapping
-- sessions or overlapping partial leave windows twice.
create function public.leave_capture_shift_reconciliation(
 p_tenant uuid,p_shift uuid,p_actor uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 sh public.tt_shifts_scheduled%rowtype;
 actor_role text; actor_active boolean;
 sources jsonb; source_fingerprint text;
 presence tstzmultirange:='{}'::tstzmultirange;
 leave_cover tstzmultirange:='{}'::tstzmultirange;
 expected tstzmultirange;
 union_presence tstzmultirange:='{}'::tstzmultirange;
 presence_without_leave tstzmultirange;
 uncovered tstzmultirange;
 shift_span tstzmultirange;
 sess record; cover record;
 sum_raw_minutes integer:=0; confirmed integer:=0; absence_minutes integer:=0;
 uncovered_count integer:=0; shift_minutes integer;
 active_count integer:=0;
 overlap boolean:=false; leave_collision boolean:=false; break_warning boolean:=false;
 state_label text; result_id uuid;
 res jsonb;
begin
 if p_tenant is null or p_shift is null or p_actor is null
 then raise exception 'LEAVE_RECONCILIATION_INVALID' using errcode='23514';end if;
 select role,active into actor_role,actor_active
 from public.organization_memberships where organization_id=p_tenant and user_id=p_actor;
 if not coalesce(actor_active,false) or actor_role not in ('owner','admin')
 then raise exception 'LEAVE_RECONCILIATION_ADMIN_REQUIRED' using errcode='42501';end if;
 select * into sh from public.tt_shifts_scheduled
 where organization_id=p_tenant and id=p_shift for update;
 if not found then raise exception 'LEAVE_RECONCILIATION_SHIFT_NOT_FOUND' using errcode='23514';end if;
 if sh.end_utc>clock_timestamp() then
   raise exception 'LEAVE_RECONCILIATION_SHIFT_NOT_FINISHED' using errcode='23514';
 end if;
 if sh.expected_break_minutes<0 or
    extract(epoch from sh.end_utc-sh.start_utc)::bigint%60<>0
 then raise exception 'LEAVE_RECONCILIATION_SHIFT_INTERVAL_INVALID' using errcode='23514';end if;
 shift_span:=tstzmultirange(tstzrange(sh.start_utc,sh.end_utc,'[)'));
 shift_minutes:=(extract(epoch from sh.end_utc-sh.start_utc)/60)::integer;
 for sess in select s.id,s.clock_in_utc,s.clock_out_utc,s.state
   from public.tt_work_sessions s
   where s.organization_id=p_tenant and s.scheduled_shift_id=p_shift
    and s.employee_id=sh.employee_id
   order by s.id for share
 loop
  if sess.clock_in_utc is null then continue;end if;
  if sess.clock_out_utc is null or sess.state not in ('COMPLETED','AUTO_CLOSED_ANOMALY')
  then active_count:=active_count+1;continue;end if;
  if sess.clock_out_utc<=sess.clock_in_utc then
    raise exception 'LEAVE_RECONCILIATION_SESSION_INVALID' using errcode='23514';end if;
  if extract(epoch from (sess.clock_out_utc-sess.clock_in_utc))::bigint%60<>0
  then raise exception 'LEAVE_RECONCILIATION_SESSION_NOT_MINUTE_ALIGNED' using errcode='23514';end if;
  union_presence:=union_presence+tstzmultirange(tstzrange(sess.clock_in_utc,sess.clock_out_utc,'[)'));
  sum_raw_minutes:=sum_raw_minutes+(extract(epoch from sess.clock_out_utc-sess.clock_in_utc)/60)::integer;
 end loop;
 if active_count>0 then raise exception 'LEAVE_RECONCILIATION_OPEN_SESSION' using errcode='23514';end if;
 for cover in select i.start_utc,i.end_utc
    from public.leave_request_intervals i
    join public.leave_requests r on r.id=i.request_id and r.tenant_id=i.tenant_id
    where i.tenant_id=p_tenant and i.shift_id=p_shift and i.employee_id=sh.employee_id
     and r.status='APPROVED'
    order by i.id
 loop
   leave_cover:=leave_cover+tstzmultirange(tstzrange(cover.start_utc,cover.end_utc,'[)'));
 end loop;
 leave_cover:=leave_cover*shift_span;
 presence:=union_presence*shift_span;
 expected:=shift_span-leave_cover;
 presence_without_leave:=presence-leave_cover;
 uncovered:=expected-presence_without_leave;
 select coalesce(sum((extract(epoch from upper(x)-lower(x))/60)::integer),0)
 into confirmed from unnest(presence) x;
 select coalesce(sum((extract(epoch from upper(x)-lower(x))/60)::integer),0)
 into absence_minutes from unnest(leave_cover) x;
 select coalesce(sum((extract(epoch from upper(x)-lower(x))/60)::integer),0)
 into uncovered_count from unnest(uncovered) x;
 overlap:=sum_raw_minutes>confirmed;
 leave_collision:=(presence*leave_cover)<>'{}'::tstzmultirange;
 break_warning:=sh.expected_break_minutes>0;
 state_label:=case when uncovered_count=0 and not overlap and not leave_collision and
   not break_warning then 'COVERED' else 'REQUIRES_REVIEW' end;
 sources:=jsonb_build_object('version','leave-presence-reconcile-v1','shift_id',p_shift,
  'shift_start',sh.start_utc,'shift_end',sh.end_utc,'expected_break_minutes',sh.expected_break_minutes,
  'sessions',(select coalesce(jsonb_agg(jsonb_build_object(
    'id',s.id,'in',s.clock_in_utc,'out',s.clock_out_utc,'state',s.state) order by s.id),'[]'::jsonb)
    from public.tt_work_sessions s
    where s.organization_id=p_tenant and s.scheduled_shift_id=p_shift and s.employee_id=sh.employee_id),
  'leave',(select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'request_id',i.request_id,'start',i.start_utc,'end',i.end_utc,'status',r.status)
    order by i.id),'[]'::jsonb)
    from public.leave_request_intervals i
    join public.leave_requests r on r.id=i.request_id and r.tenant_id=i.tenant_id
    where i.tenant_id=p_tenant and i.shift_id=p_shift and i.employee_id=sh.employee_id));
 source_fingerprint:=md5(sources::text);
 select id into result_id from public.leave_shift_reconciliation_runs
 where tenant_id=p_tenant and shift_id=p_shift and source_hash=source_fingerprint;
 if result_id is not null then
  return jsonb_build_object('id',result_id,'state',state_label,'replayed',true);
 end if;
 res:=jsonb_build_object('source',sources,
  'presence_spans',(select coalesce(jsonb_agg(jsonb_build_object('start',lower(x),'end',upper(x))
    order by lower(x)),'[]'::jsonb) from unnest(presence) x),
  'approved_leave_spans',(select coalesce(jsonb_agg(jsonb_build_object('start',lower(x),'end',upper(x))
    order by lower(x)),'[]'::jsonb) from unnest(leave_cover) x),
  'uncovered_spans',(select coalesce(jsonb_agg(jsonb_build_object('start',lower(x),'end',upper(x))
    order by lower(x)),'[]'::jsonb) from unnest(uncovered) x),
  'note','Presence intervals are not payable work time; HR must separately review payroll.');
 insert into public.leave_shift_reconciliation_runs(
   tenant_id,shift_id,employee_id,source_hash,state,scheduled_minutes,
   approved_leave_minutes,presence_minutes,uncovered_minutes,
   has_overlap,has_leave_work_collision,unresolved_breaks,evidence,created_by_actor_id)
 values(p_tenant,p_shift,sh.employee_id,source_fingerprint,state_label,shift_minutes,
   absence_minutes,confirmed,uncovered_count,overlap,leave_collision,
   break_warning,res,p_actor) returning id into result_id;
 return jsonb_build_object('id',result_id,'state',state_label,'replayed',false,
  'scheduledMinutes',shift_minutes,'approvedLeaveMinutes',absence_minutes,
  'presenceMinutes',confirmed,'uncoveredMinutes',uncovered_count,
  'hasOverlap',overlap,'hasLeaveWorkCollision',leave_collision,
  'hasUnlocatedBreaks',break_warning);
end $$;
revoke all on function public.leave_capture_shift_reconciliation(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_capture_shift_reconciliation(uuid,uuid,uuid)
 to service_role;
