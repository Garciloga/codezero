begin;
do $$
declare a uuid=gen_random_uuid();b uuid=gen_random_uuid();c uuid=gen_random_uuid();org uuid;team uuid;invite uuid;batch uuid;departure uuid;reservation uuid;contract_version timestamptz;n integer;selection uuid[];path text;evidence uuid=gen_random_uuid();ticket bigint;
begin
 insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,aud,role)
 values(a,'block-a-'||a::text||'@example.test',now(),'{"provider":"email","providers":["email"]}','{"full_name":"Fixture admin"}',now(),now(),'authenticated','authenticated'),
 (b,'block-a-'||b::text||'@example.test',now(),'{"provider":"email","providers":["email"]}','{"full_name":"Fixture company owner"}',now(),now(),'authenticated','authenticated'),
 (c,'block-a-'||c::text||'@example.test',now(),'{"provider":"email","providers":["email"]}','{"full_name":"Fixture learner"}',now(),now(),'authenticated','authenticated');
 update public.profiles set role=(case when id=a then 'admin' else 'user' end)::public.user_role,status='active' where id in (a,b,c);
 org=public.provision_company_contract(a,'Fixture Block A','block-a-'||b::text||'@example.test','fixture-'||a::text,7,'starter',now()+interval '1 month');
 -- UUID-based contract references must be non-null.
 if org is null then raise exception 'FIXTURE_SETUP_FAILED';end if;
 insert into codezero_private.qa_organization_seat_limits(organization_id,max_seats) values(org,7);
 team=public.configure_company_team(org,b,null,'Fixture team',null,false,false,false);
 invite=public.create_company_invitation(org,b,'block-a-'||c::text||'@example.test','learner',null,team);
 perform public.accept_workspace_invitation(invite,c,'block-a-'||c::text||'@example.test','Fixture learner');
 batch=public.stage_company_import(org,b,gen_random_uuid(),repeat('a',64),'fixtures.xlsx',(select jsonb_agg(jsonb_build_object('email','row-'||s::text||'-'||a::text||'@example.test','role','learner','team','Fixture team','display_name','Synthetic row')) from generate_series(1,500) s));
 if (select count(*) from public.company_import_rows where batch_id=batch)<>500 or public.company_seat_usage(org)<>2 then raise exception 'STAGING_CHANGED_ACCESS_OR_SEATS';end if;
 select array_agg(id) into selection from (select id from public.company_import_rows where batch_id=batch order by id limit 10) x;
 begin perform public.queue_company_import(org,b,selection);raise exception 'CAPACITY_NOT_ENFORCED';exception when others then if sqlerrm not like '%SEAT_LIMIT%' then raise;end if;end;
 if exists(select 1 from public.company_import_rows where batch_id=batch and state<>'pending') then raise exception 'PARTIAL_QUEUE_COMMIT';end if;
 selection=selection[1:3];n=public.queue_company_import(org,b,selection);if n<>3 then raise exception 'QUEUE_COUNT';end if;
 if public.queue_company_import(org,b,selection)<>0 then raise exception 'QUEUE_REPLAY';end if;
 select updated_at into contract_version from public.organization_contracts where organization_id=org;
 departure=public.schedule_company_departure(org,b,c,b,now()+interval '1 minute','America/Mexico_City','release_at_renewal','',gen_random_uuid(),contract_version);
 update public.company_departures set effective_at=now()-interval '1 second' where id=departure;
 perform set_config('request.jwt.claim.sub',c::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',c,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 select count(*) into n from public.organizations where id=org;if n<>0 then raise exception 'PREVIOUS_TOKEN_RETAINS_COMPANY_ACCESS';end if;
 select count(*) into n from public.profiles where id=c;if n<>1 then raise exception 'PERSONAL_ACCOUNT_LOST';end if;
 execute 'reset role';
 perform public.apply_company_departure(departure);perform public.apply_company_departure(departure);
 if public.company_seat_usage(org)<>5 then raise exception 'PAID_SEAT_NOT_PRESERVED';end if;
 select id into reservation from public.company_reserved_seats where departure_id=departure;
 perform public.change_reserved_company_seat(org,b,reservation,1,'reserve',gen_random_uuid());
 if exists(select 1 from public.organization_memberships where organization_id=org and user_id=c and active) then raise exception 'FORMER_EMPLOYEE_REACTIVATED';end if;
 path=public.stage_private_ticket_evidence(c,evidence,repeat('b',64));
 ticket=public.mutate_support_ticket(c,'create',null,jsonb_build_object('subject','Fixture support','description','Fictional QA incident only','affected_module','android','evidence_id',evidence));
 if not exists(select 1 from public.private_ticket_evidence_registry where storage_path=path and state='linked' and ticket_id=ticket) then raise exception 'REGISTRY_NOT_ATOMIC';end if;
 perform public.import_auth_operation_events('preview');
end$$;
select jsonb_build_object('qa_fixture_rows',500,'staging_without_access',true,'capacity_atomicity',true,'queue_replay',true,'previous_token_cutoff',true,'personal_account_preserved',true,'reserved_seat_preserved',true,'evidence_registry_atomic',true,'all_fixtures_rolled_back',true) evidence;
rollback;
