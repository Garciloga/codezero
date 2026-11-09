-- Cierre seguro y auditado de expedientes de conciliación. No sobrescribe ledger ni fichajes.
-- Reintentar solo aplica el cambio cuando el procedimiento de ingreso devuelve SAFE.
create or replace function public.hr_process_contract_reconciliation_case(
  p_org uuid,p_case uuid,p_actor uuid,p_resolution text,p_note text
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  case_row public.hr_contract_reconciliation_cases%rowtype;
  role_name text; role_active boolean;
  current_start date;
  preview jsonb;
  applied jsonb;
  next_status text;
  event_action text;
begin
  if p_org is null or p_case is null or p_actor is null
    or p_resolution is null or p_resolution not in ('REJECT','RETRY_SAFE')
    or length(btrim(coalesce(p_note,''))) not between 10 and 500 then
    raise exception 'HR_RECON_ACTION_INVALID' using errcode='23514';
  end if;
  select m.role,m.active into role_name,role_active
  from public.organization_memberships m
  where m.organization_id=p_org and m.user_id=p_actor;
  if not coalesce(role_active,false) or role_name not in ('owner','admin') then
    raise exception 'HR_CONTRACT_ADMIN_REQUIRED' using errcode='42501';
  end if;
  select * into case_row
  from public.hr_contract_reconciliation_cases c
  where c.id=p_case and c.organization_id=p_org
  for update;
  if not found then raise exception 'HR_RECON_NOT_FOUND' using errcode='22023';end if;
  if case_row.status<>'OPEN' then
    return jsonb_build_object('status','ALREADY_CLOSED','caseId',case_row.id);
  end if;
  select c.started_on into current_start
  from public.hr_employee_contracts c
  where c.organization_id=p_org and c.id=case_row.contract_id
    and c.user_id=case_row.employee_user_id for update;
  if not found or current_start is distinct from case_row.old_start then
    return jsonb_build_object('status','START_DATE_CHANGED','caseId',case_row.id);
  end if;
  if p_resolution='RETRY_SAFE' then
    preview:=public.hr_correct_first_contract_start(
      p_org,case_row.contract_id,p_actor,case_row.proposed_start,p_note,true);
    if preview->>'status'<>'SAFE' then
      return jsonb_build_object('status','REVIEW_REQUIRED','caseId',case_row.id,
        'blockers',coalesce(preview->'blockers','{}'::jsonb));
    end if;
    applied:=public.hr_correct_first_contract_start(
      p_org,case_row.contract_id,p_actor,case_row.proposed_start,p_note,false);
    if applied->>'status'<>'APPLIED' then
      raise exception 'HR_RECON_APPLY_FAILED' using errcode='23514';
    end if;
    next_status:='RESOLVED';
    event_action:='RECONCILIATION_APPLIED';
  else
    next_status:='REJECTED';
    event_action:='RECONCILIATION_REJECTED';
  end if;

  update public.hr_contract_reconciliation_cases
    set status=next_status,resolved_by=p_actor,resolved_at=now(),resolution_note=btrim(p_note)
    where organization_id=p_org and id=p_case and status='OPEN';
  if not found then raise exception 'HR_RECON_STATE_CONFLICT' using errcode='23514';end if;
  insert into public.hr_employee_contract_activity
    (organization_id,contract_id,actor_id,action,detail)
  values(p_org,case_row.contract_id,p_actor,event_action,
    jsonb_build_object('caseId',case_row.id,'oldStart',case_row.old_start,
      'proposedStart',case_row.proposed_start,'note',btrim(p_note),
      'applied',next_status='RESOLVED'));
  return jsonb_build_object('status',next_status,'caseId',case_row.id,
    'newStart',case when next_status='RESOLVED'
       then case_row.proposed_start else current_start end);
end $$;
revoke all on function public.hr_process_contract_reconciliation_case(uuid,uuid,uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.hr_process_contract_reconciliation_case(uuid,uuid,uuid,text,text)
  to service_role;

-- The same append-only activity stream used by contract creation records case outcomes.
alter table public.hr_employee_contract_activity
 drop constraint if exists hr_employee_contract_activity_action_check;
alter table public.hr_employee_contract_activity
 add constraint hr_employee_contract_activity_action_check
 check(action in ('CREATED','PROMOTED','CONDITIONS_UPDATED','DOCUMENT_UPLOADED',
   'START_DATE_CORRECTION_REQUESTED','RECONCILIATION_APPLIED','RECONCILIATION_REJECTED'));
