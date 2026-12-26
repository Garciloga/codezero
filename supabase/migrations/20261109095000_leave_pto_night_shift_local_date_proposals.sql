-- A UTC-midnight shift uses the employee's local date when checking approved leave.
create or replace function public.leave_propose_locked_shift_change(
 t uuid,request_id_input uuid,shift_input uuid,actor uuid,
 start_at timestamptz,end_at timestamptz,break_minutes integer,
 why text,key_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 shift_row public.tt_shifts_scheduled%rowtype;
 req public.leave_requests%rowtype;
 previous public.leave_shift_change_alerts%rowtype;
 old_doc jsonb;new_doc jsonb;digest text;new_id uuid;dst uuid;
begin
 if t is null or request_id_input is null or shift_input is null or actor is null
 or start_at is null or end_at is null or key_id is null
 or end_at<=start_at or end_at>start_at+interval '24 hours'
 or break_minutes is null or break_minutes<0 or break_minutes>480
 or (end_at-start_at)<=make_interval(mins=>break_minutes)
 or why is null or length(btrim(why)) not between 10 and 1000
 then raise exception 'LEAVE_SHIFT_PROPOSAL_INVALID' using errcode='23514';end if;
 if not exists(select 1 from public.organization_memberships m
  where m.organization_id=t and m.user_id=actor and m.active and m.role in ('admin','owner'))
 then raise exception 'LEAVE_SHIFT_PROPOSAL_HR_REQUIRED' using errcode='42501';end if;
 select * into shift_row from public.tt_shifts_scheduled
 where organization_id=t and id=shift_input for update;
 if not found then raise exception 'LEAVE_SHIFT_NOT_FOUND' using errcode='23514';end if;
 select * into req from public.leave_requests
 where tenant_id=t and id=request_id_input for update;
 if not found or req.status<>'APPROVED' or req.employee_id<>shift_row.employee_id
 then raise exception 'LEAVE_SHIFT_APPROVED_LEAVE_REQUIRED' using errcode='23514';end if;
 if not exists(select 1 from public.leave_request_intervals i
   where i.tenant_id=t and i.request_id=req.id and i.shift_id=shift_input)
  and not ((shift_row.start_utc at time zone coalesce(
   (select e.timezone from public.tt_employees e
    where e.organization_id=t and e.id=shift_row.employee_id),'UTC'))::date
   between req.start_date and req.end_date)
 then raise exception 'LEAVE_SHIFT_NOT_AFFECTED' using errcode='23514';end if;
 old_doc:=jsonb_build_object('employeeId',shift_row.employee_id,
  'startUtc',shift_row.start_utc,'endUtc',shift_row.end_utc,
  'breakMinutes',shift_row.expected_break_minutes);
 new_doc:=jsonb_build_object('employeeId',shift_row.employee_id,
  'startUtc',start_at,'endUtc',end_at,'breakMinutes',break_minutes);
 if old_doc=new_doc then raise exception 'LEAVE_SHIFT_NO_CHANGE' using errcode='23514';end if;
 select * into previous from public.leave_shift_change_alerts
 where tenant_id=t and idempotency_key=key_id;
 if found then
  if previous.request_id<>request_id_input or previous.shift_id<>shift_input or
   previous.proposed_by_actor_id<>actor or previous.reason<>btrim(why) or
   previous.new_shift is distinct from new_doc
  then raise exception 'LEAVE_SHIFT_PROPOSAL_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('alertId',previous.id,'replayed',true,'shiftChanged',false);
 end if;
 if exists(select 1 from public.leave_shift_change_alerts alert
  where alert.tenant_id=t and alert.request_id=request_id_input and alert.shift_id=shift_input
   and alert.change_type='PROPOSED' and not exists(
     select 1 from public.leave_shift_change_reviews review
      where review.tenant_id=t and review.alert_id=alert.id))
 then raise exception 'LEAVE_SHIFT_PROPOSAL_REQUIRES_REVIEW' using errcode='23514';end if;
 digest:=encode(sha256(convert_to((old_doc||jsonb_build_object('after',new_doc))::text,'UTF8')),'hex');
 insert into public.leave_shift_change_alerts(
 tenant_id,request_id,shift_id,old_shift,new_shift,delta_sha256,
 change_type,proposed_by_actor_id,reason,idempotency_key)
 values(t,request_id_input,shift_input,old_doc,new_doc,digest,
 'PROPOSED',actor,btrim(why),key_id) returning id into new_id;
 select e.user_id into dst from public.tt_employees e
 where e.organization_id=t and e.id=shift_row.employee_id;
 perform codezero_private.leave_enqueue_notice(t,dst,'leave.schedule_proposed',
 request_id_input,'RR. HH. propuso modificar un turno relacionado con tu ausencia');
 for dst in select m.user_id from public.organization_memberships m
  where m.organization_id=t and m.active and m.role in ('admin','owner')
 loop
  if dst<>actor then
   perform codezero_private.leave_enqueue_notice(t,dst,'leave.schedule_review',
    request_id_input,'Una propuesta de cambio de turno necesita revisión');
  end if;
 end loop;
 return jsonb_build_object('alertId',new_id,'replayed',false,
  'shiftChanged',false,'ledgerChanged',false,'reviewRequired',true);
end $$;
