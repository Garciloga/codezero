-- Nara CS Autopilot: provenance for internal-only, idempotent, unattended drafts.
-- No new public permissions; no outbound actions or customer-facing changes.
begin;

alter table public.crm_customer_success_drafts
 add column if not exists created_source text not null default 'owner_manual';

do $$
begin
 if not exists (select 1 from pg_constraint
   where conrelid='public.crm_customer_success_drafts'::regclass
    and conname='crm_customer_success_drafts_source_check')
 then
  alter table public.crm_customer_success_drafts
   add constraint crm_customer_success_drafts_source_check
   check(created_source in ('owner_manual','nara_autopilot'));
 end if;
end $$;

create or replace function public.crm_capture_customer_success_autodraft(
 p_account uuid,p_actor uuid,p_key text,p_priority text,p_title text,p_reason text
) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_result jsonb;v_id uuid;
begin
 -- Delegate every owner, won-account, input, monthly uniqueness check
 -- to the already protected manual writer.
 v_result:=public.crm_capture_customer_success_draft(
   p_account,p_actor,p_key,p_priority,p_title,p_reason
 );
 if (v_result->>'created')::boolean then
  v_id:=(v_result->>'draft_id')::uuid;
  update public.crm_customer_success_drafts
   set created_source='nara_autopilot'
  where id=v_id and account_id=p_account and created_by=p_actor and status='draft';
 end if;
 return v_result;
end $$;

revoke all on function public.crm_capture_customer_success_autodraft(
 uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.crm_capture_customer_success_autodraft(
 uuid,uuid,text,text,text,text) to service_role;

commit;
