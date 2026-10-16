-- CRM-only audit enrichment. Stores selected workflow transitions, not PII.
-- Pending isolated QA validation; no changes to global audit/identity/support tables.
begin;

alter table public.crm_audit add column changes jsonb not null default '{}'::jsonb;

create or replace function crm_private.write_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  old_values jsonb;
  new_values jsonb;
  allowed_fields text[];
  change_set jsonb := '{}'::jsonb;
begin
  if TG_OP = 'UPDATE' then
    old_values := to_jsonb(OLD);
    new_values := to_jsonb(NEW);
    allowed_fields := case TG_TABLE_NAME
      when 'crm_accounts' then array['lifecycle','renewal_on','segment']
      when 'crm_leads' then array['status','converted_account_id']
      when 'crm_opportunities' then array['stage','opportunity_type','close_on','amount_cents','currency']
      when 'crm_tasks' then array['state','due_on']
      when 'crm_onboarding_milestones' then array['status','due_on']
      when 'crm_success_plans' then array['status','progress_percent','target_on']
      else array[]::text[]
    end;
    select coalesce(
      jsonb_object_agg(field_name,jsonb_build_object('before',old_values->field_name,'after',new_values->field_name)),
      '{}'::jsonb
    ) into change_set
    from unnest(allowed_fields) as fields(field_name)
    where old_values->field_name is distinct from new_values->field_name;
  end if;

  insert into public.crm_audit(organization_id,actor_id,entity_type,entity_id,event_type,changes)
  values(NEW.organization_id,auth.uid(),TG_TABLE_NAME,NEW.id,TG_OP,change_set);
  return NEW;
end $$;

revoke all on function crm_private.write_audit() from public,anon,authenticated;
commit;
