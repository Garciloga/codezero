-- Fail closed for partial-day approvals until interval-level attendance coverage is implemented.
-- The net-day engine may preview halves/hours, but a whole-shift ON_LEAVE flag would
-- incorrectly treat the other half as absent and over-block punches.
create function codezero_private.leave_reject_unreconciled_partial_approval()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='APPROVED'
   and (new.start_day_portion<>'FULL_DAY'
    or new.end_day_portion<>'FULL_DAY'
    or new.requested_hours_per_day is not null)
 then
   raise exception 'PARTIAL_LEAVE_ATTENDANCE_INTERVAL_NOT_IMPLEMENTED'
     using errcode='23514';
 end if;
 return new;
end $$;
create trigger leave_no_unreconciled_partial_approval
 before insert or update of status,start_day_portion,end_day_portion,requested_hours_per_day
 on public.leave_requests for each row
 execute function codezero_private.leave_reject_unreconciled_partial_approval();
