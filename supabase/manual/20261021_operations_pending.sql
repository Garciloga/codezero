-- Pendiente de aplicar en Supabase producción (SQL Editor → pegar todo → Run).
-- Funciones de baja de asientos (OFF-01/LIC-02) y purga de datos operativos (LIF-01).
-- El conector de Supabase pide confirmación humana para SQL con borrados, por eso no se aplicó solo.
-- Es aditivo: solo crea funciones; no borra nada al ejecutarse.
begin;
-- Learning evidence, certificates and audit history are kept; only access is removed.
create function public.offboard_company_member(p_org uuid,p_actor uuid,p_target uuid,p_successor uuid,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare target public.organization_memberships; heir uuid;
begin
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'ORGANIZATION_UNAVAILABLE';end if;
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 if p_actor=p_target then raise exception 'SELF';end if;
 if p_reason not in ('left_company','role_change','license_reassigned','other') then raise exception 'INVALID_REASON';end if;
 select * into target from public.organization_memberships where organization_id=p_org and user_id=p_target for update;
 if target.user_id is null or not target.active then raise exception 'INACTIVE';end if;
 if target.role='owner' then raise exception 'OWNER';end if;
 if p_successor is not null and (p_successor=p_target or not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_successor and active and role<>'learner')) then raise exception 'SUCCESSOR_INVALID';end if;
 heir=coalesce(p_successor,target.reports_to);
 update public.organization_memberships set reports_to=case when user_id=heir then target.reports_to else heir end
 where organization_id=p_org and reports_to=p_target;
 delete from public.organization_team_grants where organization_id=p_org and user_id=p_target;
 delete from public.organization_team_members where organization_id=p_org and user_id=p_target;
 update public.organization_memberships set active=false,can_brand=false,reports_to=null where organization_id=p_org and user_id=p_target;
 perform public.rebuild_organization_access(p_org);
 insert into public.company_seat_events(organization_id,actor_id,target_id,action,reason) values(p_org,p_actor,p_target,'offboarded',p_reason);
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_target,'member_offboarded',jsonb_build_object('reason',p_reason,'successor',heir));
end $$;

-- LIC-02: the freed seat is handed to a new invitation in the same transaction.
create function public.reassign_company_seat(p_org uuid,p_actor uuid,p_target uuid,p_email text,p_role text,p_team uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare invite uuid;
begin
 perform public.offboard_company_member(p_org,p_actor,p_target,null,'license_reassigned');
 invite=public.create_company_invitation(p_org,p_actor,p_email,p_role,null,p_team);
 insert into public.company_seat_events(organization_id,actor_id,target_id,action,reason,invitation_id) values(p_org,p_actor,p_target,'reassigned','license_reassigned',invite);
 return invite;
end $$;

-- LIF-01: operational records only; windows mirror lib/data-lifecycle.ts.
create function public.purge_operational_data() returns jsonb language plpgsql security invoker set search_path='' as $$
declare a integer; b integer; c integer; d integer;
begin
 delete from public.retention_alerts where resolved_at<now()-interval '180 days';get diagnostics a=row_count;
 delete from public.company_import_batches where created_at<now()-interval '365 days';get diagnostics b=row_count;
 delete from public.crm_activities x using public.crm_accounts y where y.id=x.account_id and y.stage='lost' and y.updated_at<now()-interval '730 days' and x.kind<>'stage_change';get diagnostics c=row_count;
 delete from public.beta_feedback where created_at<now()-interval '365 days';get diagnostics d=row_count;
 return jsonb_build_object('retention_alerts',a,'company_import_batches',b,'crm_activities',c,'beta_feedback',d);
end $$;

revoke all on function public.offboard_company_member(uuid,uuid,uuid,uuid,text),public.reassign_company_seat(uuid,uuid,uuid,text,text,uuid),public.purge_operational_data() from public,anon,authenticated;
grant execute on function public.offboard_company_member(uuid,uuid,uuid,uuid,text),public.reassign_company_seat(uuid,uuid,uuid,text,text,uuid),public.purge_operational_data() to service_role;
commit;
