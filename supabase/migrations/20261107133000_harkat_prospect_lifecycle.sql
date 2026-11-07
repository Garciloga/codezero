-- Harkat: a lead has a lifecycle, not just contacted/lost.
-- Additive extension; existing six stages and all prospect records remain valid.
-- Keep privileged writes server-only; the browser cannot call these RPCs directly.
begin;

alter table public.crm_accounts drop constraint if exists crm_accounts_stage_check;
alter table public.crm_accounts add constraint crm_accounts_stage_check
 check (stage in (
  'lead','contacting','contacted','qualified','demo','proposal','negotiation',
  'nurture','on_hold','won','lost'
 ));

create or replace function public.crm_move_stage_with_followup(
 p_actor uuid,p_account uuid,p_stage text,p_lost_reason text,
 p_organization uuid,p_note text,p_next_step text,p_next_at timestamptz
) returns void
language plpgsql
security invoker
set search_path=''
as $$
declare
 current_stage text;
 clean_note text := nullif(trim(coalesce(p_note,'')),'');
 clean_next text := nullif(trim(coalesce(p_next_step,'')),'');
begin
 if not codezero_private.is_platform_staff(p_actor) then
  raise exception 'FORBIDDEN';
 end if;

 select stage into current_stage from public.crm_accounts
  where id=p_account for update;
 if current_stage is null then raise exception 'UNKNOWN_ACCOUNT'; end if;

 if p_stage not in (
  'lead','contacting','contacted','qualified','demo','proposal','negotiation',
  'nurture','on_hold','won','lost'
 ) then raise exception 'INVALID_STAGE'; end if;

 -- Working stages can be selected directly, even if outreach happened elsewhere.
 -- Closed-won stays immutable; closed-lost only restarts at a new lead cycle.
 if current_stage='won'
  or (current_stage='lost' and p_stage<>'lead')
  or (current_stage=p_stage)
  or (p_stage='won' and current_stage not in ('proposal','negotiation'))
 then raise exception 'INVALID_TRANSITION'; end if;

 if length(coalesce(clean_note,''))>2000 or length(coalesce(clean_next,''))>300 then
  raise exception 'INVALID_TEXT_LENGTH';
 end if;
 if p_stage='lost' and p_lost_reason not in
   ('price','timing','no_budget','competitor','no_response','not_fit','other')
 then raise exception 'INVALID_LOST_REASON'; end if;
 if p_organization is not null and (
  p_stage<>'won' or not exists(
   select 1 from public.organizations where id=p_organization
  )
 ) then raise exception 'INVALID_ORGANIZATION'; end if;

 -- Follow-up and pause aren't lost outcomes; neither can be abandoned unscheduled.
 if p_stage in ('nurture','on_hold') and (clean_next is null or p_next_at is null)
 then raise exception 'FOLLOWUP_REQUIRED'; end if;

 update public.crm_accounts
 set stage=p_stage,updated_at=now(),
  closed_at=case when p_stage in ('won','lost') then now() else null end,
  lost_reason=case when p_stage='lost' then p_lost_reason else null end,
  organization_id=coalesce(p_organization,organization_id),
  next_step=case when p_stage in ('won','lost') then null
    else coalesce(clean_next,next_step) end,
  next_step_at=case when p_stage in ('won','lost') then null
    else coalesce(p_next_at,next_step_at) end
 where id=p_account;

 insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
 values(p_account,p_actor,'stage_change',clean_note,
  jsonb_build_object('from',current_stage,'to',p_stage,
   'lost_reason',case when p_stage='lost' then p_lost_reason end,
   'next_step_at',case when p_stage in ('nurture','on_hold') then p_next_at end));
end;
$$;

revoke all on function public.crm_move_stage_with_followup(
 uuid,uuid,text,text,uuid,text,text,timestamptz
) from public,anon,authenticated;
grant execute on function public.crm_move_stage_with_followup(
 uuid,uuid,text,text,uuid,text,text,timestamptz
) to service_role;

commit;
