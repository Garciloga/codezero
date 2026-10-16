-- CRM-owned on-demand, idempotent follow-up playbooks. No cron and no global notifications.
-- Apply after 20261016150000 in isolated PostgreSQL QA only.
begin;

alter table public.crm_tasks add column automation_key text
  check (automation_key is null or length(automation_key) between 1 and 200);
alter table public.crm_tasks add constraint crm_tasks_automation_unique
  unique (organization_id,automation_key);

-- Normal writers cannot reserve or spoof automation keys via raw Data API inserts.
revoke insert on public.crm_tasks from authenticated;
grant insert(organization_id,account_id,opportunity_id,title,due_on,state,created_by)
  on public.crm_tasks to authenticated;

create function crm_private.generate_playbook_tasks_impl(p_org uuid,p_account uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_signal record;
  v_created integer := 0;
  v_rows integer;
begin
  if v_actor is null or not crm_private.crm_access(p_org,true) then
    raise exception 'CRM_FORBIDDEN' using errcode='42501';
  end if;
  -- Serializes requests for one account while the unique constraint also guards races.
  perform 1 from public.crm_accounts
   where organization_id=p_org and id=p_account for update;
  if not found then
    raise exception 'CRM_ACCOUNT_NOT_FOUND' using errcode='P0002';
  end if;

  select * into v_signal from public.crm_account_signals
    where organization_id=p_org and account_id=p_account;
  if not found then
    raise exception 'CRM_SIGNALS_UNAVAILABLE' using errcode='P0002';
  end if;

  if v_signal.overdue_open_tasks > 0 then
    insert into public.crm_tasks
      (organization_id,account_id,title,due_on,state,created_by,automation_key)
    values
      (p_org,p_account,'Revisar tareas comerciales vencidas',current_date+1,'open',v_actor,
       'overdue:'||p_account::text||':'||to_char(current_date,'YYYY-MM'))
    on conflict (organization_id,automation_key) do nothing;
    get diagnostics v_rows = row_count;
    v_created := v_created+v_rows;
  end if;

  if v_signal.renewal_on is not null
    and v_signal.renewal_on <= current_date+45
    and not v_signal.has_active_renewal_opportunity then
    insert into public.crm_tasks
      (organization_id,account_id,title,due_on,state,created_by,automation_key)
    values
      (p_org,p_account,'Preparar seguimiento de renovación',
       greatest(current_date,least(v_signal.renewal_on,current_date+7)),'open',v_actor,
       'renewal:'||p_account::text||':'||to_char(v_signal.renewal_on,'YYYY-MM-DD'))
    on conflict (organization_id,automation_key) do nothing;
    get diagnostics v_rows = row_count;
    v_created := v_created+v_rows;
  end if;

  if v_signal.last_interaction_at is not null
    and v_signal.last_interaction_at::date <= current_date-30 then
    insert into public.crm_tasks
      (organization_id,account_id,title,due_on,state,created_by,automation_key)
    values
      (p_org,p_account,'Contactar cliente sin interacción reciente',
       current_date+2,'open',v_actor,
       'followup:'||p_account::text||':'||to_char(current_date,'YYYY-MM'))
    on conflict (organization_id,automation_key) do nothing;
    get diagnostics v_rows = row_count;
    v_created := v_created+v_rows;
  end if;
  return v_created;
end $$;
revoke all on function crm_private.generate_playbook_tasks_impl(uuid,uuid)
  from public,anon;
grant execute on function crm_private.generate_playbook_tasks_impl(uuid,uuid)
  to authenticated,service_role;

-- The externally callable wrapper is invoker-only; implementation stays private.
create function public.crm_generate_playbook_tasks(p_org uuid,p_account uuid)
returns integer language sql security invoker set search_path = '' as $$
  select crm_private.generate_playbook_tasks_impl(p_org,p_account);
$$;
revoke all on function public.crm_generate_playbook_tasks(uuid,uuid) from public,anon;
grant execute on function public.crm_generate_playbook_tasks(uuid,uuid) to authenticated,service_role;
commit;
