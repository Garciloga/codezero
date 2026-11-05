-- Rejection must retain current step PENDING until the atomic approval RPC records its REJECTED audit.
-- Cancellation closes pending and waiting steps without fabricating a manager's rejection.
create or replace function codezero_private.leave_cancel_pending_steps()
returns trigger language plpgsql set search_path='' as $$
begin
 if old.status='PENDING_APPROVAL' and new.status='CANCELLED' then
  update public.leave_approval_steps set status='CANCELLED'
  where tenant_id=new.tenant_id and request_id=new.id and status in ('WAITING','PENDING');
 elsif old.status='PENDING_APPROVAL' and new.status='REJECTED' then
  update public.leave_approval_steps set status='CANCELLED'
  where tenant_id=new.tenant_id and request_id=new.id and status='WAITING';
 end if;
 return new;
end $$;
