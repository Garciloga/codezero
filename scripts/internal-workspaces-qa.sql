-- Safe against QA or production: all fixture writes roll back.
begin;
do $$ <<internal_workspaces_qa>>
declare owner_id uuid; staff_id uuid; record_id text; deal_id text; ticket_id bigint; stamp text; n bigint; failed boolean;
begin
 select id into strict owner_id from public.profiles where role='owner' and status='active' and deleted_at is null limit 1;
 select id into strict staff_id from public.profiles where role='user' and status='active' and deleted_at is null limit 1;
 insert into public.platform_staff(user_id,role_key,active) values(staff_id,'marketing',true) on conflict(user_id) do update set role_key='marketing',active=true;
 delete from public.platform_permission_overrides where user_id=staff_id;
 delete from public.platform_staff_role_grants where user_id=staff_id;
 assert codezero_private.internal_workspace_allowed(staff_id,'marketing.view');
 assert not codezero_private.internal_workspace_allowed(staff_id,'sales.view');
 assert not codezero_private.internal_workspace_allowed(null,'marketing.view');
 insert into public.platform_staff_role_grants(user_id,role_key) values(staff_id,'sales');
 assert codezero_private.internal_workspace_allowed(staff_id,'sales.view');
 insert into public.platform_permission_overrides(user_id,permission_key,effect) values(staff_id,'sales.view','deny');
 assert not codezero_private.internal_workspace_allowed(staff_id,'sales.view');
 failed:=false;begin perform public.internal_workspace_mutate(staff_id,'sales','create','{"title":"QA denied"}'); exception when others then failed:=SQLERRM='FORBIDDEN';end;assert failed;
 record_id:=public.internal_workspace_mutate(staff_id,'marketing','create','{"title":"QA campaña","channel":"Web","body":"Objetivo de prueba"}');
 select updated_at::text into stamp from public.internal_work_items where id=record_id::uuid;
 perform public.internal_workspace_mutate(staff_id,'marketing','update',jsonb_build_object('id',record_id,'version',stamp,'status','in_progress','body','Seguimiento','outcome','En ejecución'));
 assert (select body='Seguimiento' and status='in_progress' from public.internal_work_items where id=record_id::uuid);
 failed:=false;begin perform public.internal_workspace_mutate(staff_id,'marketing','update',jsonb_build_object('id',record_id,'version',stamp,'status','done'));exception when others then failed:=SQLERRM='CONFLICT';end;assert failed;
 failed:=false;begin perform public.internal_workspace_mutate(owner_id,'cs','update',jsonb_build_object('id',record_id,'version',stamp,'status','done'));exception when others then failed:=SQLERRM='NOT_FOUND';end;assert failed;
 update public.platform_staff set active=false where user_id=staff_id;
 assert not codezero_private.internal_workspace_allowed(staff_id,'marketing.view');
 record_id:=public.internal_workspace_mutate(owner_id,'cs','create','{"title":"QA plan","contact":"Responsable","body":"Acompañamiento"}');
 assert (select count(*)=1 from public.internal_work_items where id=record_id::uuid and module='cs');
 deal_id:=public.internal_workspace_mutate(owner_id,'sales','create','{"title":"QA prospecto","contact":"Persona QA","amount":"100.25","body":"Llamar"}');
 assert (select expected_mxn_cents=10025 from public.crm_accounts where id=deal_id::uuid);
 select updated_at::text into stamp from public.crm_accounts where id=deal_id::uuid;
 failed:=false;begin perform public.internal_workspace_mutate(owner_id,'sales','update',jsonb_build_object('id',deal_id,'version',stamp,'status','won'));exception when others then failed:=SQLERRM='INVALID_TRANSITION';end;assert failed;
 perform public.internal_workspace_mutate(owner_id,'sales','update',jsonb_build_object('id',deal_id,'version',stamp,'status','contacted','next_step','Demo'));
 assert (select stage='contacted' from public.crm_accounts where id=deal_id::uuid);
 insert into public.support_tickets(user_id,subject,description) values(owner_id,'QA ticket','Descripción de prueba interna') returning id into ticket_id;
 select updated_at::text into stamp from public.support_tickets where id=ticket_id;
 perform public.internal_workspace_mutate(owner_id,'support','update',jsonb_build_object('id',ticket_id,'version',stamp,'status','resolved','priority','high','body','Respuesta de prueba'));
 assert (select resolved_at is not null and assigned_to=owner_id from public.support_tickets where id=ticket_id);
 assert (select count(*)=1 from public.support_ticket_messages where support_ticket_messages.ticket_id=internal_workspaces_qa.ticket_id);
 assert exists(select 1 from public.admin_audit_log where target_id=ticket_id::text and action='internal_support_update');
 assert not has_function_privilege('authenticated','public.internal_workspace_mutate(uuid,text,text,jsonb)','execute');
 assert not has_table_privilege('authenticated','public.internal_work_items','select');
end $$;
rollback;

