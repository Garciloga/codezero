begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select set_config('test.follow_up_customer',public.service360_save_customer('30000000-0000-4000-8000-000000000001',
  null,null,'Follow-up A',null,null,null,null)->>'id',true);
select set_config('test.follow_up_other_customer',public.service360_save_customer('30000000-0000-4000-8000-000000000001',
  null,null,'Other profile',null,null,null,null)->>'id',true);
select public.service360_set_staff('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','agent');

do $$
declare
  org constant uuid := '30000000-0000-4000-8000-000000000001';
  agent constant uuid := '20000000-0000-4000-8000-000000000003';
  customer uuid := current_setting('test.follow_up_customer')::uuid;
begin
  if public.service360_set_customer_responsible(org,customer,'20000000-0000-4000-8000-000000000002',1) <> 'invalid' then
    raise exception 'Foreign agent was accepted';
  end if;
  if public.service360_set_customer_responsible(org,customer,agent,1) <> 'saved' then
    raise exception 'Supervisor could not assign an eligible agent';
  end if;
  if public.service360_set_customer_responsible(org,customer,agent,1) <> 'saved'
    or public.service360_set_customer_responsible(org,customer,null,1) <> 'conflict' then
    raise exception 'Assignment is not idempotent or a stale update was accepted';
  end if;
  if not exists(select 1 from public.service360_customers where id=customer and revision=2 and responsible_agent_id=agent) then
    raise exception 'Customer assignment or revision missing';
  end if;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$
declare
  org constant uuid := '30000000-0000-4000-8000-000000000001';
  task constant uuid := '71000000-0000-4000-8000-000000000001';
  customer uuid := current_setting('test.follow_up_customer')::uuid;
  other_customer uuid := current_setting('test.follow_up_other_customer')::uuid;
begin
  if public.service360_customer_responsible(org,customer) is distinct from 'External A agent' then
    raise exception 'Assigned agent cannot read the responsible name';
  end if;
  begin
    perform public.service360_set_customer_responsible(org,customer,null,2);
    raise exception 'Unsupervised agent removed the responsible agent';
  exception when insufficient_privilege then null;
  end;
  if public.service360_save_customer_commitment(org,customer,task,null,'Confidential follow-up','2027-01-02','pending') <> 'saved'
    or public.service360_save_customer_commitment(org,customer,task,null,'Confidential follow-up','2027-01-02','pending') <> 'saved'
    or public.service360_save_customer_commitment(org,other_customer,task,null,'Confidential follow-up','2027-01-02','pending') <> 'conflict'
    or public.service360_save_customer_commitment(org,other_customer,task,1,'Confidential follow-up','2027-01-02','completed') <> 'unavailable' then
    raise exception 'Commitment creation is not idempotent within its scope';
  end if;
  if (select count(*) from public.service360_customer_commitments where id=task) <> 1 then
    raise exception 'Repeated action duplicated commitment';
  end if;
  if public.service360_save_customer_commitment(org,customer,task,1,'Confidential follow-up','2027-01-02','completed') <> 'saved' then
    raise exception 'Completion failed';
  end if;
  if not exists(select 1 from public.service360_customer_commitments where id=task and revision=2 and completed_at is not null)
    or public.service360_save_customer_commitment(org,customer,task,1,'Stale change','2027-01-02','pending') <> 'conflict' then
    raise exception 'Completion timestamp or revision fence missing';
  end if;
  if public.service360_save_customer_commitment(org,customer,task,2,'Confidential follow-up','2027-02-01','pending') <> 'saved' then
    raise exception 'Reopening and rescheduling failed';
  end if;
  if not exists(select 1 from public.service360_customer_commitments where id=task and revision=3
    and due_on=date '2027-02-01' and completed_at is null) then raise exception 'Commitment state is inconsistent'; end if;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
declare
  org_a constant uuid := '30000000-0000-4000-8000-000000000001';
  org_b constant uuid := '30000000-0000-4000-8000-000000000002';
  customer uuid := current_setting('test.follow_up_customer')::uuid;
begin
  if exists(select 1 from public.service360_customer_commitments)
    or public.service360_customer_responsible(org_a,customer) is not null
    or public.service360_set_customer_responsible(org_b,customer,null,2) <> 'unavailable' then
    raise exception 'Agent or commitment leaked across organizations';
  end if;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select public.service360_set_staff('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','viewer');
do $$
begin
  if public.service360_customer_responsible('30000000-0000-4000-8000-000000000001',current_setting('test.follow_up_customer')::uuid) is not null then
    raise exception 'Inactive assignment did not clear display eligibility';
  end if;
end
$$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$
begin
  if exists(select id from public.service360_customer_commitments) then raise exception 'Viewer read private commitments'; end if;
  begin
    update public.service360_customer_commitments set title='Direct write';
    raise exception 'Direct write granted';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
select set_config('request.jwt.claim.sub','',true);
delete from public.organization_memberships where organization_id='30000000-0000-4000-8000-000000000001'
  and user_id='20000000-0000-4000-8000-000000000003';
do $$
begin
  if not exists(select 1 from public.service360_customers where id=current_setting('test.follow_up_customer')::uuid
    and responsible_agent_id is null and revision=3) then raise exception 'Member removal did not clear and version assignment'; end if;
  if exists(select 1 from public.service360_audit where entity='service360_customer_commitments'
    and changes::text like '%Confidential%') then raise exception 'Commitment content copied to audit'; end if;
  if (select count(*) from public.service360_audit where entity='service360_customer_commitments') <> 3
    or (select count(*) from public.service360_audit where entity='service360_customer_responsible') <> 2 then
    raise exception 'Unexpected audit effects from retries or member removal';
  end if;
end
$$;
rollback;
