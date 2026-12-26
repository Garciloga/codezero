begin;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.service360_tickets(organization_id,id,subject,description)
values('30000000-0000-4000-8000-000000000001','37930000-0000-4000-8000-000000000001','Call fixture','Fixture');

set local role authenticated;
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  ticket constant uuid:='37930000-0000-4000-8000-000000000001';
  call constant uuid:='37930000-0000-4000-8000-000000000005';
begin
  if public.service360_record_call(org,ticket,call,'inbound','answered',null) is distinct from 'invalid'
    or public.service360_record_call(org,ticket,call,'inbound','answered',86401) is distinct from 'invalid'
    or public.service360_record_call(org,gen_random_uuid(),call,'inbound','missed',null) is distinct from 'invalid'
    or public.service360_record_call(org,ticket,call,'inbound','missed',null) is distinct from 'saved'
    or public.service360_record_call(org,ticket,call,'inbound','missed',null) is distinct from 'saved'
    or public.service360_record_call(org,ticket,call,'outbound','answered',30) is distinct from 'conflict'
  then raise exception 'Invalid calls or idempotent retry not handled'; end if;

  if (select count(*) from public.service360_calls where (organization_id,ticket_id)=(org,ticket))<>1
    or (select count(*) from public.service360_audit where (organization_id,ticket_id)=(org,ticket) and entity='service360_calls')<>1
  then raise exception 'Call list and audit did not converge on one receipt'; end if;
  begin
    update public.service360_calls set outcome='failed' where (organization_id,id)=(org,call);
    raise exception 'Call edited outside the recording RPC';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if exists(select 1 from public.service360_calls where ticket_id=ticket) then
    raise exception 'Foreign user read calls';
  end if;
  begin
    perform public.service360_record_call(org,ticket,gen_random_uuid(),'outbound','answered',25);
    raise exception 'Foreign user wrote a call';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
