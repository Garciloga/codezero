begin;
insert into public.profiles(id,status,role) values ('20000000-0000-4000-8000-000000000006','active','owner');
insert into public.crm_accounts(id,name,source,stage,organization_id,owner_id,closed_at) values
 ('68000000-0000-4000-8000-000000000001','CRM A','other','won','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000006',now()),
 ('68000000-0000-4000-8000-000000000002','CRM B','other','won','30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000006',now());
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select set_config('test.service_customer_a',public.service360_save_customer('30000000-0000-4000-8000-000000000001',
  null,null,'Customer A','Company A',' OWNER@example.test ','+12345678','email')->>'id',true);
insert into public.service360_tickets (organization_id,subject,description)
  values ('30000000-0000-4000-8000-000000000001','Customer topic','A detail');
select set_config('test.service_customer_ticket',id::text,true) from public.service360_tickets where subject='Customer topic';
select public.service360_set_staff('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','viewer');

do $$
declare
  org uuid := '30000000-0000-4000-8000-000000000001';
  customer uuid := current_setting('test.service_customer_a')::uuid;
  ticket uuid := current_setting('test.service_customer_ticket')::uuid;
begin
  if public.service360_save_customer(org,null,null,'Duplicate',null,'owner@example.test',null,null)->>'status' <> 'duplicate'
    or not exists (select 1 from public.service360_customers where id=customer and email='owner@example.test' and revision=1)
    then raise exception 'Customer email normalization and duplicate fencing failed'; end if;
  if public.service360_save_customer(org,customer,1,'Updated A',null,null,null,null)->>'status' <> 'saved'
    or public.service360_save_customer(org,customer,1,'Stale A',null,null,null,null)->>'status' <> 'conflict'
    then raise exception 'Customer revision guard failed'; end if;
  if public.service360_link_customer(org,ticket,customer,null) is distinct from 'saved' then
    raise exception 'Ticket association failed';
  end if;
  if not exists (select 1 from public.service360_customer_history(org,customer) h where h.id=ticket) then
    raise exception 'Linked ticket missing from history';
  end if;
  if public.service360_link_customer(org,ticket,null,null) <> 'conflict' then
    raise exception 'A stale ticket link could be removed';
  end if;
  begin
    update public.service360_customers set display_name='Direct bypass' where id=customer;
    raise exception 'Direct customer writes were granted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform id from public.crm_accounts;
    raise exception 'Tenant staff can query the Harkat CRM';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.service360_harkat_summary('68000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000006');
    raise exception 'Tenant staff can invoke the Harkat summary';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
declare
  org_a uuid := '30000000-0000-4000-8000-000000000001';
  org_b uuid := '30000000-0000-4000-8000-000000000002';
  customer_a uuid := current_setting('test.service_customer_a')::uuid;
  ticket_a uuid := current_setting('test.service_customer_ticket')::uuid;
begin
  if exists(select 1 from public.service360_customers where id=customer_a)
    or exists(select 1 from public.service360_customer_history(org_a,customer_a))
    or exists(select 1 from public.service360_customer_tickets where ticket_id=ticket_a) then
    raise exception 'Customer data leaked across organizations';
  end if;
  if public.service360_save_customer(org_b,null,null,'Customer B',null,'owner@example.test',null,null)->>'status' <> 'saved'
    or public.service360_link_customer(org_b,ticket_a,customer_a,null) <> 'unavailable' then
    raise exception 'Customer identities are not scoped to the organization';
  end if;
  begin
    perform public.service360_set_harkat_sharing(org_a,true);
    raise exception 'Foreign administrator enabled data sharing';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$
begin
  if exists(select 1 from public.service360_customers)
    or exists(select 1 from public.service360_customer_tickets) then raise exception 'Viewer read customer contacts'; end if;
end
$$;

set local role service_role;
do $$
begin
  if public.service360_harkat_summary('68000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000006') is not null then raise exception 'Harkat read without opt-in'; end if;
end
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
select public.service360_set_harkat_sharing('30000000-0000-4000-8000-000000000001',true);
set local role service_role;
do $$
declare
  account_a uuid := '68000000-0000-4000-8000-000000000001';
  owner_id uuid := '20000000-0000-4000-8000-000000000006';
begin
  if public.service360_harkat_summary(account_a,owner_id)
    is distinct from '{"total":1,"open":1,"resolved":0}'::jsonb then
    raise exception 'Owner aggregate returned a wrong count or fields beyond the contract';
  end if;
  if public.service360_harkat_summary('68000000-0000-4000-8000-000000000002',owner_id) is not null
    or public.service360_harkat_summary(account_a,'20000000-0000-4000-8000-000000000001') is not null then
    raise exception 'Harkat aggregate leaked to a non-owner or unapproved account';
  end if;
end
$$;
set local role authenticated;
select public.service360_set_harkat_sharing('30000000-0000-4000-8000-000000000001',false);
set local role service_role;
do $$
begin
  if public.service360_harkat_summary('68000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000006') is not null then raise exception 'Revocation did not disable sharing'; end if;
end
$$;
reset role;
do $$
begin
  if exists(select 1 from public.service360_audit where entity='service360_customers' and changes <> '{}'::jsonb)
    then raise exception 'Customer contact details were copied to audit'; end if;
end
$$;
rollback;
