-- Reuse existing Business Ops notification inbox; in-app only, no email/push.
-- Never include private employee reasons, certificates or sensitive attachment URLs.
create function codezero_private.leave_enqueue_notice(
 t uuid,recipient uuid,kind_code text,resource uuid,heading text
) returns void language plpgsql security definer set search_path='' as $$
begin
 if t is null or recipient is null or resource is null then return;end if;
 if not exists(select 1 from public.organization_memberships m
  where m.organization_id=t and m.user_id=recipient and m.active)
 then return;end if;
 insert into public.business_ops_notifications(
  organization_id,recipient_id,kind,resource_type,resource_id,title,dedupe_day)
 values(t,recipient,kind_code,'leave_request',resource,heading,current_date)
 on conflict do nothing;
end $$;
revoke all on function codezero_private.leave_enqueue_notice(uuid,uuid,text,uuid,text)
 from public,anon,authenticated,service_role;

create function codezero_private.leave_notification_on_approval_action()
 returns trigger language plpgsql security definer set search_path='' as $$
declare worker_id uuid; req public.leave_requests%rowtype;
 next_step public.leave_approval_steps%rowtype; dst uuid; actor_role text;
begin
 select * into req from public.leave_requests where tenant_id=new.tenant_id and id=new.request_id;
 if not found then return new;end if;
 select e.user_id into worker_id from public.tt_employees e
 where e.organization_id=new.tenant_id and e.id=req.employee_id;
 if req.status='APPROVED' then
  perform codezero_private.leave_enqueue_notice(new.tenant_id,worker_id,
   'leave.approved',new.request_id,'Tu solicitud de ausencia fue aprobada');
 elsif req.status='REJECTED' then
  perform codezero_private.leave_enqueue_notice(new.tenant_id,worker_id,
   'leave.rejected',new.request_id,'Tu solicitud de ausencia fue rechazada');
 else
  perform codezero_private.leave_enqueue_notice(new.tenant_id,worker_id,
   'leave.reviewed',new.request_id,'Tu solicitud avanzó a otra etapa de revisión');
 end if;
 if req.status='PENDING_APPROVAL' then
  select * into next_step from public.leave_approval_steps s
   where s.tenant_id=new.tenant_id and s.request_id=new.request_id
     and s.status='PENDING' order by s.stage_number limit 1;
  if found then
   if next_step.approver_role='DIRECT_MANAGER' then
    dst:=codezero_private.leave_effective_manager(new.tenant_id,next_step.id);
    perform codezero_private.leave_enqueue_notice(new.tenant_id,dst,'leave.todo',
      new.request_id,'Tienes una solicitud de ausencia por revisar');
   else
    for dst in select m.user_id from public.organization_memberships m
      where m.organization_id=new.tenant_id and m.active and m.role in ('admin','owner')
    loop
     if dst is distinct from worker_id then
      perform codezero_private.leave_enqueue_notice(new.tenant_id,dst,'leave.todo',
       new.request_id,'RR. HH.: solicitud de ausencia pendiente');
     end if;
    end loop;
   end if;
  end if;
 end if;
 return new;
end $$;
revoke all on function codezero_private.leave_notification_on_approval_action()
 from public,anon,authenticated,service_role;
create trigger leave_notify_approval_action_after_insert
 after insert on public.leave_approval_actions
 for each row execute function codezero_private.leave_notification_on_approval_action();

create function codezero_private.leave_notification_on_reassignment()
returns trigger language plpgsql security definer set search_path='' as $$
declare worker_id uuid;
begin
 select e.user_id into worker_id from public.leave_requests r
 join public.tt_employees e on e.organization_id=r.tenant_id and e.id=r.employee_id
 where r.tenant_id=new.tenant_id and r.id=new.request_id;
 perform codezero_private.leave_enqueue_notice(new.tenant_id,new.to_actor_id,
  'leave.reassigned',new.request_id,'Te asignaron una solicitud de ausencia pendiente');
 perform codezero_private.leave_enqueue_notice(new.tenant_id,worker_id,
  'leave.manager_changed',new.request_id,'Tu solicitud de ausencia tiene otro responsable');
 return new;
end $$;
revoke all on function codezero_private.leave_notification_on_reassignment()
 from public,anon,authenticated,service_role;
create trigger leave_notify_reassignment_after_insert
 after insert on public.leave_manager_reassignment_events
 for each row execute function codezero_private.leave_notification_on_reassignment();

-- A new request enters an approval queue only after the planning trigger
-- has generated its first step; no notification is sent to the wrong manager.
create function codezero_private.leave_notification_on_request()
 returns trigger language plpgsql security definer set search_path='' as $$
declare dst uuid;step public.leave_approval_steps%rowtype;worker_id uuid;
begin
 if new.status<>'PENDING_APPROVAL' then return new;end if;
 select e.user_id into worker_id from public.tt_employees e
 where e.organization_id=new.tenant_id and e.id=new.employee_id;
 select * into step from public.leave_approval_steps
 where tenant_id=new.tenant_id and request_id=new.id and status='PENDING'
 order by stage_number limit 1;
 if not found then return new;end if;
 if step.approver_role='DIRECT_MANAGER' then
  dst:=codezero_private.leave_effective_manager(new.tenant_id,step.id);
  if dst is distinct from worker_id then
   perform codezero_private.leave_enqueue_notice(new.tenant_id,dst,
    'leave.todo',new.id,'Tienes una solicitud de ausencia por revisar');
  end if;
 else
  for dst in select m.user_id from public.organization_memberships m
   where m.organization_id=new.tenant_id and m.active and m.role in ('admin','owner')
  loop
   if dst is distinct from worker_id then
    perform codezero_private.leave_enqueue_notice(new.tenant_id,dst,
     'leave.todo',new.id,'RR. HH.: solicitud de ausencia pendiente');
   end if;
  end loop;
 end if;
 return new;
end $$;
revoke all on function codezero_private.leave_notification_on_request()
 from public,anon,authenticated,service_role;
create trigger leave_notify_request_after_insert
 after insert on public.leave_requests
 for each row execute function codezero_private.leave_notification_on_request();
