begin;
insert into public.organizations (id,name) values
 ('11000000-0000-4000-8000-000000000001','Quality A'),
 ('11000000-0000-4000-8000-000000000002','Quality B');
insert into public.profiles(id,status,role) values
 ('20000000-0000-4000-8000-000000000001','active','learner'),
 ('20000000-0000-4000-8000-000000000002','active','learner'),
 ('20000000-0000-4000-8000-000000000003','active','learner'),
 ('20000000-0000-4000-8000-000000000005','active','learner')
 on conflict (id) do nothing;
insert into public.organization_memberships(organization_id,user_id,display_name,role) values
 ('11000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Admin A','admin'),
 ('11000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','Agent A','learner'),
 ('11000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','Supervisor A','learner'),
 ('11000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','Admin B','admin');
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
 select id,'service_360',0,now()+interval '1 day',array['quality_fixture'] from public.organizations
 where id in ('11000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000002');

set local role authenticated;
do $$
declare
  org constant uuid := '11000000-0000-4000-8000-000000000001';
  admin_a constant uuid := '20000000-0000-4000-8000-000000000001';
  admin_b constant uuid := '20000000-0000-4000-8000-000000000002';
  agent constant uuid := '20000000-0000-4000-8000-000000000003';
  supervisor constant uuid := '20000000-0000-4000-8000-000000000005';
  ticket uuid;
  weighted_ticket uuid;
  custom_ticket uuid;
  custom_criteria constant jsonb := '{"clarity":{"label":"Claridad del acuerdo","guidance":"Verifica el compromiso con el cliente"}}';
begin
  perform set_config('request.jwt.claim.sub',admin_a::text,true);
  perform public.service360_set_staff(org,agent,'agent');
  perform public.service360_set_staff(org,supervisor,'supervisor');
  insert into public.service360_tickets(organization_id,subject,description)
    values (org,'Quality fixture','Fictional conversation') returning id into ticket;
  perform set_config('request.jwt.claim.sub',supervisor::text,true);
  if public.service360_record_quality_review(org,ticket,1,4,3,2) then
    raise exception 'Open ticket accepted a quality review';
  end if;
  update public.service360_tickets set status='resolved' where organization_id=org and id=ticket;
  if public.service360_record_quality_review(org,ticket,1,4,3,2) then
    raise exception 'Stale ticket revision accepted';
  end if;
  begin
    perform public.service360_record_quality_review(org,ticket,2,5,3,2);
    raise exception 'Invalid criterion value accepted';
  exception when invalid_parameter_value then null;
  end;
  if not public.service360_record_quality_review(org,ticket,2,4,3,2) then
    raise exception 'Could not record quality review';
  end if;
  if public.service360_approve_quality(org,ticket,1) then raise exception 'Reviewer approved their own review'; end if;
  perform set_config('request.jwt.claim.sub',admin_a::text,true);
  if not public.service360_approve_quality(org,ticket,1) or not public.service360_approve_quality(org,ticket,1)
    then raise exception 'Independent approval failed'; end if;
  if not exists(select 1 from public.service360_quality_approvals where organization_id=org and ticket_id=ticket and approved_by=admin_a)
    or (select count(*) from public.service360_audit where organization_id=org and ticket_id=ticket and entity='service360_quality_approvals') <> 1
    then raise exception 'Approval evidence missing or repeated'; end if;
  perform set_config('request.jwt.claim.sub',supervisor::text,true);
  if public.service360_record_quality_review(org,ticket,2,0,0,0) then
    raise exception 'Duplicate or overwriting review accepted';
  end if;
  if not exists (select 1 from public.service360_quality_reviews
    where organization_id=org and ticket_id=ticket and score=80 and rubric_version=1 and ticket_revision=2 and reviewer_id=supervisor) then
    raise exception 'Score or evidence does not match the reviewed version';
  end if;
  if (select count(*) from public.service360_audit
    where organization_id=org and ticket_id=ticket and entity='service360_quality_reviews' and changes->>'score'='80') <> 1 then
    raise exception 'Missing or duplicated quality audit event';
  end if;
  begin
    update public.service360_quality_reviews set clarity=0 where organization_id=org and ticket_id=ticket;
    raise exception 'Review was mutable';
  exception when insufficient_privilege then null;
  end;
  update public.service360_tickets set assigned_to=agent where organization_id=org and id=ticket;
  if public.service360_assign_training(org,ticket,'clarity',agent)
    or public.service360_assign_training(org,ticket,'protocol',supervisor)
    or not public.service360_assign_training(org,ticket,'protocol',agent)
    or not public.service360_assign_training(org,ticket,'protocol',agent)
    or public.service360_complete_training(org,ticket,1,'protocol')
    then raise exception 'Training assignment checks failed'; end if;
  perform set_config('request.jwt.claim.sub',agent::text,true);
  if exists (select 1 from public.service360_quality_reviews) then raise exception 'Agent can see review'; end if;
  begin
    perform public.service360_record_quality_review(org,ticket,2,4,3,2);
    raise exception 'Agent can record review';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.service360_training_assignments) <> 1
    then raise exception 'Agent did not see their assignment'; end if;
  if not public.service360_complete_training(org,ticket,1,'protocol')
    or not public.service360_complete_training(org,ticket,1,'protocol')
    then raise exception 'Agent could not complete their training'; end if;
  if not exists(select 1 from public.service360_training_assignments where completed_at is not null)
    then raise exception 'Completion did not persist'; end if;
  perform set_config('request.jwt.claim.sub',supervisor::text,true);
  if (select count(*) from public.service360_audit where organization_id=org and ticket_id=ticket
    and entity='service360_training_assignments') <> 2 then raise exception 'Duplicate training audit'; end if;
  begin
    perform public.service360_set_quality_weights(org,1,20,30,50);
    raise exception 'Supervisor can configure quality weights';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',admin_a::text,true);
  if public.service360_set_quality_weights(org,1,20,30,49)<>'invalid'
    or public.service360_set_quality_weights(org,1,20,30,50)<>'saved'
    or public.service360_set_quality_weights(org,1,20,30,50)<>'saved'
    or public.service360_set_quality_weights(org,1,50,30,20)<>'conflict'
    then raise exception 'Weight validation, version check or idempotency failed'; end if;
  insert into public.service360_tickets(organization_id,subject,description)
    values(org,'Weighted quality fixture','Fixture') returning id into weighted_ticket;
  update public.service360_tickets set status='resolved' where organization_id=org and id=weighted_ticket;
  perform set_config('request.jwt.claim.sub',supervisor::text,true);
  if public.service360_record_weighted_review(org,weighted_ticket,2,4,3,2,1)
    or not public.service360_record_weighted_review(org,weighted_ticket,2,4,3,2,2)
    then raise exception 'Review accepted an outdated weight version or rejected the active weights'; end if;
  perform set_config('request.jwt.claim.sub',admin_a::text,true);
  if public.service360_set_quality_weights(org,2,50,30,20)<>'saved'
    then raise exception 'Could not change the weight revision again'; end if;
  if not exists(select 1 from public.service360_quality_reviews
      where ticket_id=ticket and score=80 and weight_revision=1 and clarity_weight=40)
    then raise exception 'Default review changed'; end if;
  if not exists(select 1 from public.service360_quality_reviews
      where ticket_id=weighted_ticket and score=68 and weight_revision=2 and protocol_weight=50)
    then raise exception 'Weighted review changed'; end if;
  if (select count(*) from public.service360_audit where organization_id=org and entity='service360_quality_weights')<>2
    then raise exception 'Weight revisions or historical scores were not preserved'; end if;
  if public.service360_save_quality_form(org,3,50,30,20,'{"extra":{"label":"Otro","guidance":""}}')<>'invalid'
    or public.service360_save_quality_form(org,3,50,30,20,custom_criteria)<>'saved'
    then raise exception 'Criterion validation failed'; end if;
  insert into public.service360_tickets(organization_id,subject,description)
    values(org,'Custom quality fixture','Fixture') returning id into custom_ticket;
  update public.service360_tickets set status='resolved' where organization_id=org and id=custom_ticket;
  perform set_config('request.jwt.claim.sub',supervisor::text,true);
  if public.service360_record_weighted_review(org,custom_ticket,2,4,3,2,3)
    or not public.service360_record_weighted_review(org,custom_ticket,2,4,3,2,4)
    then raise exception 'Criterion edit did not invalidate stale forms'; end if;
  perform set_config('request.jwt.claim.sub',admin_a::text,true);
  if public.service360_set_quality_weights(org,4,20,30,50)<>'saved'
    then raise exception 'Legacy weight update failed'; end if;
  if not exists(select 1 from public.service360_quality_weights where organization_id=org and criteria=custom_criteria)
    then raise exception 'Legacy weight update erased custom criteria'; end if;
  if public.service360_save_quality_form(org,5,20,30,50,'{}')<>'saved'
    then raise exception 'Could not restore the default criteria'; end if;
  if not exists(select 1 from public.service360_quality_reviews where ticket_id=custom_ticket
    and weight_revision=4 and criteria=custom_criteria)
    or not exists(select 1 from public.service360_quality_reviews where ticket_id=weighted_ticket and criteria='{}')
    then raise exception 'Changing form altered historical criterion evidence'; end if;
  perform set_config('request.jwt.claim.sub',admin_b::text,true);
  if exists (select 1 from public.service360_quality_reviews) or exists(select 1 from public.service360_training_assignments)
    or exists(select 1 from public.service360_quality_weights)
    or exists(select 1 from public.service360_quality_approvals)
    then raise exception 'Foreign tenant can see review or training'; end if;
  begin
    perform public.service360_record_quality_review(org,ticket,2,4,3,2);
    raise exception 'Foreign tenant can record review';
  exception when insufficient_privilege then null;
  end;
end
$$;
set local role anon;
do $$
begin
  if has_function_privilege('public.service360_record_quality_review(uuid,uuid,integer,integer,integer,integer)', 'EXECUTE')
    or has_table_privilege('public.service360_quality_reviews', 'SELECT') then
    raise exception 'Anonymous role was granted quality review access';
  end if;
end
$$;
rollback;
