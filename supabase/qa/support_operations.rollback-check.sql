-- Only garciloga-qa. All synthetic rows are reverted by QA_SUPPORT_RESULT.
do $qa$
declare
 owner_id uuid:=gen_random_uuid(); person_id uuid:=gen_random_uuid(); foreign_id uuid:=gen_random_uuid();
 ticket bigint; req uuid:=gen_random_uuid(); n bigint; before_count bigint; allowed boolean;
 results jsonb:='[]'::jsonb;
begin
 insert into auth.users(id,email,aud,role,instance_id,raw_user_meta_data)
 select u,'e2e-support-'||left(u::text,8)||'@example.invalid','authenticated','authenticated',
 '00000000-0000-0000-0000-000000000000','{}'::jsonb from unnest(array[owner_id,person_id,foreign_id]) u;
 insert into public.profiles(id,email,full_name)
 select u,'e2e-support-'||left(u::text,8)||'@example.invalid','QA synthetic' from unnest(array[owner_id,person_id,foreign_id]) u on conflict(id) do nothing;
 update public.profiles set role='owner',status='active',deleted_at=null where id=owner_id;
 update public.profiles set status='active',deleted_at=null where id in(person_id,foreign_id);
 ticket:=public.mutate_support_ticket(person_id,'create',null,jsonb_build_object('subject','QA support case','description','Synthetic support lifecycle check.','category','tecnico','affected_module','web'));
 select count(*) into n from public.support_tickets where id=ticket and first_response_due_at is not null and resolution_due_at is not null;
 results:=results||jsonb_build_object('check','created ticket has SLA clocks','ok',n=1);
 begin perform public.support_operator_action(foreign_id,ticket,'note','{"body":"Denied"}');allowed:=false;exception when others then allowed:=sqlerrm like '%FORBIDDEN%';end;
 results:=results||jsonb_build_object('check','ordinary user cannot operate another ticket','ok',allowed);
 begin perform public.set_support_ticket_customer_state(foreign_id,ticket,'close');allowed:=false;exception when others then allowed:=sqlerrm like '%TICKET_NOT_FOUND%';end;
 results:=results||jsonb_build_object('check','foreign customer cannot change ticket','ok',allowed);
 update public.profiles set deleted_at=now() where id=owner_id;
 begin perform public.support_operator_action(owner_id,ticket,'note','{"body":"Denied"}');allowed:=false;exception when others then allowed:=sqlerrm like '%FORBIDDEN%';end;
 results:=results||jsonb_build_object('check','deleted operator is rejected','ok',allowed);
 update public.profiles set deleted_at=null where id=owner_id;
 update public.profiles set deleted_at=now() where id=person_id;
 begin perform public.set_support_ticket_customer_state(person_id,ticket,'close');allowed:=false;exception when others then allowed:=sqlerrm like '%FORBIDDEN%';end;
 results:=results||jsonb_build_object('check','deleted customer is rejected','ok',allowed);
 update public.profiles set deleted_at=null where id=person_id;
 perform public.support_operator_action(owner_id,ticket,'assign',jsonb_build_object('assignee_id',owner_id));
 select count(*) into n from public.support_tickets where id=ticket and assigned_to=owner_id;
 results:=results||jsonb_build_object('check','assignment stored','ok',n=1);
 perform public.support_operator_action(owner_id,ticket,'priority','{"priority":"urgent"}');
 select count(*) into n from public.support_ticket_events where ticket_id=ticket and event_type='priority_changed';
 results:=results||jsonb_build_object('check','priority event audited','ok',n=1);
 perform public.support_operator_action(owner_id,ticket,'note','{"body":"Private synthetic note"}');
 select count(*) into before_count from public.support_ticket_messages where ticket_id=ticket;
 perform public.submit_support_action_once(owner_id,ticket,'operator_reply',req,'{"body":"Synthetic reply","status":"waiting_user"}');
 perform public.submit_support_action_once(owner_id,ticket,'operator_reply',req,'{"body":"Synthetic reply","status":"waiting_user"}');
 select count(*) into n from public.support_ticket_messages where ticket_id=ticket;
 results:=results||jsonb_build_object('check','retry stores one reply','ok',n=before_count+1);
 begin perform public.submit_support_action_once(owner_id,ticket,'operator_reply',req,'{"body":"Changed reply","status":"waiting_user"}');allowed:=false;exception when others then allowed:=sqlerrm like '%REQUEST_CONFLICT%';end;
 results:=results||jsonb_build_object('check','changed replay conflicts','ok',allowed);
 perform public.support_operator_action(owner_id,ticket,'resolve','{"body":"Resolution checked in QA"}');
 perform public.support_operator_action(owner_id,ticket,'close','{}');
 perform public.support_operator_action(owner_id,ticket,'reopen','{}');
 select count(*) into n from public.support_tickets where id=ticket and status='open' and reopened_count=1 and first_response_at is not null;
 results:=results||jsonb_build_object('check','resolution close and reopen preserve history','ok',n=1);
 select count(*) into n from public.admin_audit_log where actor_user_id=owner_id and target_id=ticket::text and action like 'support_operator_%';
 results:=results||jsonb_build_object('check','operator actions audited','ok',n>=7);
 perform set_config('request.jwt.claim.sub',person_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',person_id,'role','authenticated')::text,true);
 set local role authenticated;
 select count(*) into n from public.support_ticket_events where ticket_id=ticket;
 results:=results||jsonb_build_object('check','customer reads own public history','ok',n>0);
 begin perform actor_user_id from public.support_ticket_events where ticket_id=ticket;allowed:=false;exception when insufficient_privilege then allowed:=true;end;
 results:=results||jsonb_build_object('check','staff actor identities stay private','ok',allowed);
 begin perform body from public.support_ticket_internal_notes where ticket_id=ticket;allowed:=false;exception when insufficient_privilege then allowed:=true;end;
 results:=results||jsonb_build_object('check','private notes not readable by customer','ok',allowed);
 reset role;
 perform set_config('request.jwt.claim.sub',foreign_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',foreign_id,'role','authenticated')::text,true);
 set local role authenticated;
 select count(*) into n from public.support_ticket_events where ticket_id=ticket;
 results:=results||jsonb_build_object('check','foreign user sees no history','ok',n=0);
 reset role;
 results:=results||jsonb_build_object('check','public cannot execute operator RPC','ok',not has_function_privilege('anon','public.support_operator_action(uuid,bigint,text,jsonb)','execute') and not has_function_privilege('authenticated','public.support_operator_action(uuid,bigint,text,jsonb)','execute'));
 results:=results||jsonb_build_object('check','idempotency RPC is backend only','ok',not has_function_privilege('authenticated','public.submit_support_action_once(uuid,bigint,text,uuid,jsonb)','execute'));
 select count(*) into n from pg_class where relnamespace='public'::regnamespace and relname in('support_ticket_events','support_ticket_internal_notes','support_action_receipts') and relrowsecurity;
 results:=results||jsonb_build_object('check','all advanced tables use RLS','ok',n=3);
 raise exception 'QA_SUPPORT_RESULT%',results::text;
end $qa$;
