-- QA only. The final exception rolls back every synthetic row.
do $qa$
declare
 platform_id uuid:=gen_random_uuid();owner_id uuid:=gen_random_uuid();person_id uuid:=gen_random_uuid();foreign_id uuid:=gen_random_uuid();
 org uuid;foreign_org uuid;team uuid;inv uuid;n bigint;ok boolean;results jsonb:='[]'::jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at,aud,role,instance_id,raw_user_meta_data)
 select u,'e2e-lifecycle-'||left(u::text,8)||'@example.invalid',now(),'authenticated','authenticated','00000000-0000-0000-0000-000000000000','{}'::jsonb
 from unnest(array[platform_id,owner_id,person_id,foreign_id]) u;
 insert into public.profiles(id,email,full_name)
 select u,'e2e-lifecycle-'||left(u::text,8)||'@example.invalid','QA lifecycle' from unnest(array[platform_id,owner_id,person_id,foreign_id]) u on conflict(id) do nothing;
 update public.profiles set role='user',status='active',deleted_at=null where id in(platform_id,owner_id,person_id,foreign_id);
 update public.profiles set role='owner' where id=platform_id;
 org:=public.provision_company_contract(platform_id,'QA lifecycle synthetic','e2e-lifecycle-'||left(owner_id::text,8)||'@example.invalid','qa-lifecycle-'||left(owner_id::text,8),4,'starter',now()+interval '1 month');
 foreign_org:=public.provision_company_contract(platform_id,'QA foreign synthetic','e2e-lifecycle-'||left(foreign_id::text,8)||'@example.invalid','qa-foreign-'||left(foreign_id::text,8),4,'starter',now()+interval '1 month');
 insert into codezero_private.qa_organization_seat_limits(organization_id,max_seats) values(org,4),(foreign_org,4);
 team:=public.configure_company_team(org,owner_id,null,'QA team',null,false,false,false);
 inv:=public.create_company_invitation(org,owner_id,'e2e-lifecycle-'||left(person_id::text,8)||'@example.invalid','learner',null,team);
 perform public.accept_workspace_invitation(inv,person_id,'e2e-lifecycle-'||left(person_id::text,8)||'@example.invalid','QA person');
 begin perform public.change_company_member_state(org,foreign_id,person_id,'offboard','QA reason',null);ok:=false;exception when others then ok:=sqlerrm like '%FORBIDDEN%';end;
 results:=results||jsonb_build_object('check','foreign organization owner denied','ok',ok);
 begin perform public.change_company_member_state(org,owner_id,owner_id,'offboard','QA reason',null);ok:=false;exception when others then ok:=sqlerrm like '%LAST_ACTIVE_OWNER%';end;
 results:=results||jsonb_build_object('check','last owner protected','ok',ok);
 begin perform public.change_company_member_state(org,owner_id,person_id,'offboard','x',null);ok:=false;exception when others then ok:=sqlerrm like '%INVALID_LIFECYCLE_INPUT%';end;
 results:=results||jsonb_build_object('check','reason validated by database','ok',ok);
 perform public.change_company_member_state(org,owner_id,person_id,'offboard','QA verified offboard',null);
 select count(*) into n from public.organization_memberships where organization_id=org and user_id=person_id and not active;
 results:=results||jsonb_build_object('check','offboard persisted inside rollback transaction','ok',n=1);
 update public.organization_memberships set can_brand=true where organization_id=org and user_id=person_id;
 insert into public.organization_team_grants(organization_id,team_id,user_id,can_view,can_invite,can_offboard)values(org,team,person_id,true,true,true);
 perform public.change_company_member_state(org,owner_id,person_id,'reactivate','QA verified return',null);
 select count(*) into n from public.organization_memberships where organization_id=org and user_id=person_id and active and not can_brand and last_activated_at is not null;
 results:=results||jsonb_build_object('check','return resets inherited brand permission','ok',n=1);
 select count(*) into n from public.organization_team_grants where organization_id=org and user_id=person_id;
 results:=results||jsonb_build_object('check','return clears inherited granular grants','ok',n=0);
 results:=results||jsonb_build_object('check','academic plan restored','ok',public.company_learning_plan(person_id,org)='starter');
 select count(*) into n from public.organization_audit_log where organization_id=org and actor_id=owner_id and target_id=person_id and action in ('member_offboard','member_reactivate') and metadata->>'reason' like 'QA verified%';
 results:=results||jsonb_build_object('check','reason and actual actor audited','ok',n=2);
 begin perform public.update_workspace_member_details(org,owner_id,person_id,'learner',null,false,'QA role');ok:=false;exception when others then ok:=sqlerrm like '%MEMBER_LIFECYCLE_REQUIRED%';end;
 results:=results||jsonb_build_object('check','legacy details cannot bypass lifecycle','ok',ok);
 perform set_config('request.jwt.claim.sub',person_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',person_id,'role','authenticated')::text,true);
 set local role authenticated;
 select count(*) into n from public.organizations where id=foreign_org;
 results:=results||jsonb_build_object('check','other organization remains invisible under RLS','ok',n=0);
 begin perform public.change_company_member_state(org,person_id,owner_id,'offboard','QA denied',null);ok:=false;exception when insufficient_privilege then ok:=true;end;
 results:=results||jsonb_build_object('check','direct browser RPC denied','ok',ok);
 reset role;
 results:=results||jsonb_build_object('check','RPC service role only','ok',has_function_privilege('service_role','public.change_company_member_state(uuid,uuid,uuid,text,text,uuid)','execute') and not has_function_privilege('anon','public.change_company_member_state(uuid,uuid,uuid,text,text,uuid)','execute'));
 raise exception 'QA_LIFECYCLE_RESULT%',results::text;
end $qa$;
