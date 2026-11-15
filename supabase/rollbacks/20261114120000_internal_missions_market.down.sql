-- Revierte 20261114120000_internal_missions_market.sql (borrador). Restaura save_organization_challenge de 20261103110000.
drop function if exists public.accept_mission_delivery(uuid,uuid,uuid,uuid);
drop function if exists public.decide_organization_challenge_application(uuid,uuid,uuid,uuid,text);
drop function if exists public.withdraw_organization_challenge_application(uuid,uuid,uuid);
drop function if exists public.apply_organization_challenge(uuid,uuid,uuid,text);
drop function if exists public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz,text,text);
drop function if exists public.mission_active_count(uuid,uuid);
drop table if exists public.organization_challenge_applications;
-- Las filas de auditoría de acciones de misión se eliminan para poder restaurar la restricción original.
delete from public.organization_challenge_audit where action in ('apply','apply_withdraw','select','reject_applicant','accept_delivery');
alter table public.organization_challenge_audit drop constraint if exists organization_challenge_audit_action_check;
alter table public.organization_challenge_audit add constraint organization_challenge_audit_action_check
 check(action in ('create','update','open','close','invite','accept','decline','withdraw','recognize'));
alter table public.organization_challenge_participants
 drop constraint if exists participant_delivery_pair, drop constraint if exists participant_delivery_requires_accepted,
 drop column if exists delivery_accepted_at, drop column if exists delivery_accepted_by;
alter table public.organization_challenges drop constraint if exists organization_challenges_id_org,
 drop column if exists application_mode, drop column if exists real_context;
create function public.save_organization_challenge(p_actor uuid,p_org uuid,p_id uuid,p_expected_revision integer,p_title text,p_brief text,p_requirements text,
 p_activity text,p_competencies text[],p_max integer,p_team_mode boolean,p_due timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r text; a public.learning_activity_catalog; c public.organization_challenges; new_id uuid;
begin
 r:=public.challenge_actor_role(p_org,p_actor);
 if r is null or r not in ('owner','admin','manager','supervisor') then raise exception 'FORBIDDEN';end if;
 select * into a from public.learning_activity_catalog where content_key=p_activity and active;
 if not found or a.kind not in ('deliverable','project','capstone') then raise exception 'INVALID_CHALLENGE_ACTIVITY';end if;
 if not (p_competencies <@ a.competencies) then raise exception 'INVALID_CHALLENGE_COMPETENCIES';end if;
 if p_due is not null and p_due<now() then raise exception 'INVALID_CHALLENGE_DUE';end if;
 if p_id is null then
  insert into public.organization_challenges(organization_id,title,brief,requirements,activity_key,competencies,max_participants,team_mode,due_at,created_by)
  values(p_org,p_title,p_brief,coalesce(p_requirements,''),p_activity,p_competencies,p_max,p_team_mode,p_due,p_actor) returning id into new_id;
  insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(new_id,p_org,p_actor,'create');
  return new_id;
 end if;
 select * into c from public.organization_challenges where id=p_id and organization_id=p_org for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if c.revision<>p_expected_revision then raise exception 'REVISION_CONFLICT';end if;
 if c.status='closed' then raise exception 'CHALLENGE_CLOSED';end if;
 if p_max<(select count(*) from public.organization_challenge_participants where challenge_id=p_id and status in ('invited','accepted')) then raise exception 'CHALLENGE_FULL';end if;
 update public.organization_challenges set title=p_title,brief=p_brief,requirements=coalesce(p_requirements,''),activity_key=p_activity,competencies=p_competencies,
  max_participants=p_max,team_mode=p_team_mode,due_at=p_due,updated_at=now(),revision=revision+1 where id=p_id;
 insert into public.organization_challenge_audit(challenge_id,organization_id,actor_id,action) values(p_id,p_org,p_actor,'update');
 return p_id;
end $$;
revoke all on function public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz) to service_role;
