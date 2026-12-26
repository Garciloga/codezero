begin;
update auth.users set email='csat-fixture@example.test',email_confirmed_at=now()
where id='20000000-0000-4000-8000-000000000005';

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  branch constant uuid:='31000000-0000-4000-8000-000000000001';
  ticket uuid;
  second_ticket uuid;
  customer uuid;
begin
  customer:=(public.service360_save_customer(org,null,null,'CSAT Fixture',null,'csat-fixture@example.test',null,null)->>'id')::uuid;
  insert into public.service360_tickets(organization_id,brand_id,subject,description)
  values(org,branch,'CSAT 1','Fixture') returning id into ticket;
  insert into public.service360_tickets(organization_id,brand_id,subject,description)
  values(org,branch,'CSAT 2','Fixture') returning id into second_ticket;
  perform set_config('test.csat_customer',customer::text,true);
  perform public.service360_link_customer(org,ticket,customer,null);
  perform public.service360_link_customer(org,second_ticket,customer,null);
  perform public.service360_set_portal_access(org,customer,1,true);
  update public.service360_tickets set status='resolved' where organization_id=org and id=ticket;

  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000006',true);
  if public.service360_submit_satisfaction(ticket,5) is distinct from 'unavailable'
    or exists(select 1 from public.service360_portal_satisfaction())
  then raise exception 'An unrelated customer could see or rate a ticket'; end if;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000005',true);
  if public.service360_submit_satisfaction(ticket,6) is distinct from 'invalid'
    or public.service360_submit_satisfaction(second_ticket,4) is distinct from 'unavailable'
    or not exists(select 1 from public.service360_portal_satisfaction() s where s.ticket_id=ticket and s.score is null)
  then raise exception 'Portal eligibility does not match the CSAT contract'; end if;
  if public.service360_submit_satisfaction(ticket,5) is distinct from 'saved'
    or public.service360_submit_satisfaction(ticket,5) is distinct from 'saved'
    or public.service360_submit_satisfaction(ticket,2) is distinct from 'conflict'
  then raise exception 'Immutability or retry behavior does not match the CSAT contract'; end if;
  if not exists(select 1 from public.service360_portal_satisfaction() s where s.ticket_id=ticket and s.score=5)
  then raise exception 'The portal did not show the stored rating'; end if;
  begin
    perform 1 from public.service360_satisfaction;
    raise exception 'The customer could read the raw survey relation';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
  update public.service360_tickets set status='closed' where organization_id=org and id=second_ticket;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000005',true);
  if public.service360_submit_satisfaction(second_ticket,2) is distinct from 'saved' then
    raise exception 'Closed ticket rating failed';
  end if;
end $$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare org constant uuid:='30000000-0000-4000-8000-000000000001';
  brand constant uuid:='31000000-0000-4000-8000-000000000001';
  report jsonb;
begin
  report:=public.service360_compare_response_metrics(org,7,brand,null,true);
  if report->'current'->'csat' is distinct from '{"percent":50,"sample":2,"satisfied":1}'::jsonb
    or report->'previous'->'csat' is distinct from '{"percent":null,"sample":0,"satisfied":0}'::jsonb
    or report->'history'->6->'csat' is distinct from report->'current'->'csat'
    or public.service360_compare_response_metrics(org,7,null,'32000000-0000-4000-8000-000000000001',false)
      ->'current'->'csat' is distinct from '{"percent":null,"sample":0,"satisfied":0}'::jsonb
    or public.service360_customer_satisfaction(org,current_setting('test.csat_customer')::uuid)
      is distinct from '{"percent":50,"sample":2}'::jsonb
    or (select count(*) from public.service360_audit where organization_id=org and entity='service360_satisfaction')<>2
  then raise exception 'CSAT numerator, denominator, periods, filters or audit mismatch: %',report->'current'->'csat'; end if;

  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
  if public.service360_customer_satisfaction(org,current_setting('test.csat_customer')::uuid)
    is distinct from '{"percent":null,"sample":0}'::jsonb then raise exception 'Foreign customer dossier exposed CSAT'; end if;
  begin
    perform public.service360_compare_response_metrics(org,7);
    raise exception 'The foreign tenant obtained CSAT';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
