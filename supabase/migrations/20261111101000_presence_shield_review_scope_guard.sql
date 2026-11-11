-- Fail-closed identity and manager scope for service-only presence reviews.
create or replace function public.tt_presence_review_decide(p_org uuid,p_check uuid,p_actor uuid,p_action text,p_comment text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.tt_presence_checks%rowtype; subject uuid; reviewer_role text; manager_id uuid; final_status text;
begin
 if p_org is null or p_check is null or p_actor is null or p_action not in ('APPROVE_EXCEPTION','REJECT_EXCEPTION')
   or length(btrim(coalesce(p_comment,''))) not between 10 and 500
 then raise exception 'PRESENCE_REVIEW_INVALID' using errcode='23514'; end if;
 select * into r from public.tt_presence_checks where organization_id=p_org and id=p_check for update;
 if not found then raise exception 'PRESENCE_REVIEW_NOT_FOUND' using errcode='23514'; end if;
 if r.status<>'PENDING_REVIEW' then raise exception 'PRESENCE_ALREADY_REVIEWED' using errcode='23514'; end if;
 select e.user_id into subject from public.tt_employees e
   where e.organization_id=p_org and e.id=r.employee_id;
 if subject=p_actor then raise exception 'PRESENCE_SELF_REVIEW_FORBIDDEN' using errcode='42501';end if;
 select m.role into reviewer_role from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=p_actor and m.active;
 select m.reports_to into manager_id from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=subject and m.active;
 if reviewer_role is null or
   (reviewer_role not in ('owner','admin') and not
     coalesce(reviewer_role in ('manager','supervisor') and manager_id=p_actor,false))
 then raise exception 'PRESENCE_REVIEWER_FORBIDDEN' using errcode='42501';end if;
 final_status:=case when p_action='APPROVE_EXCEPTION' then 'EXCEPTION_APPROVED' else 'REJECTED' end;
 update public.tt_presence_checks set status=final_status,reviewed_by=p_actor,
  reviewed_at=clock_timestamp(),review_comment=btrim(p_comment) where id=p_check;
 insert into public.tt_presence_review_actions(organization_id,check_id,actor_id,decision,reason)
  values(p_org,p_check,p_actor,p_action,btrim(p_comment));
 -- Attendance punches and payable time are immutable evidence; never erase worked hours.
 return jsonb_build_object('checkId',p_check,'status',final_status);
end $$;