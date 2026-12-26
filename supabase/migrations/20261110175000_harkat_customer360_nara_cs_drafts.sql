-- Customer Success: private, idempotent OWNER-initiated draft queue.
-- No email/push, billable action, task execution, or background sending.
begin;

create table if not exists public.crm_customer_success_drafts (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.crm_accounts(id) on delete cascade,
 signal_key text not null check(signal_key in (
  'support_critical','contract_expired','seats_overallocated','renewal_due',
  'adoption_critical','support_followup','adoption_followup',
  'customer_feedback_csat','customer_feedback_nps',
  'onboarding_create','onboarding_progress'
 )),
 month_bucket date not null,
 priority text not null check(priority in ('critical','high','medium','info')),
 title text not null check(length(btrim(title)) between 4 and 160),
 reason text not null check(length(btrim(reason)) between 12 and 500),
 status text not null default 'draft' check(status in ('draft','archived')),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 archived_by uuid references public.profiles(id),
 archived_at timestamptz,
 constraint crm_customer_success_draft_unique unique(account_id,signal_key,month_bucket),
 constraint crm_customer_success_draft_archive_consistent
  check((status='draft' and archived_at is null and archived_by is null) or
        (status='archived' and archived_at is not null and archived_by is not null))
);
create index if not exists crm_customer_success_drafts_account_idx
 on public.crm_customer_success_drafts(account_id,status,created_at desc);
alter table public.crm_customer_success_drafts enable row level security;
revoke all on public.crm_customer_success_drafts from public,anon,authenticated;
grant select,insert,update on public.crm_customer_success_drafts to service_role;
comment on table public.crm_customer_success_drafts is
 'Owner-reviewed internal suggestions only. No external communications or automatic task mutations.';

create or replace function public.crm_capture_customer_success_draft(
 p_account uuid,p_actor uuid,p_key text,p_priority text,p_title text,p_reason text
) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_bucket date;v_draft uuid;v_created boolean:=false;
begin
 if not codezero_private.is_platform_staff(p_actor)
 or not exists(select 1 from public.profiles where id=p_actor and role='owner')
 then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from public.crm_accounts
  where id=p_account and stage='won' and organization_id is not null)
 then raise exception 'CUSTOMER_NOT_LINKED'; end if;
 if p_key is null or p_key not in (
  'support_critical','contract_expired','seats_overallocated','renewal_due',
  'adoption_critical','support_followup','adoption_followup',
  'customer_feedback_csat','customer_feedback_nps',
  'onboarding_create','onboarding_progress')
 or p_priority not in ('critical','high','medium','info')
 or p_title is null or length(btrim(p_title)) not between 4 and 160
 or p_reason is null or length(btrim(p_reason)) not between 12 and 500
 then raise exception 'INVALID_DRAFT'; end if;
 v_bucket:=date_trunc('month',now() at time zone 'America/Mexico_City')::date;
 insert into public.crm_customer_success_drafts
  (account_id,signal_key,month_bucket,priority,title,reason,created_by)
 values(p_account,p_key,v_bucket,p_priority,btrim(p_title),btrim(p_reason),p_actor)
 on conflict (account_id,signal_key,month_bucket) do nothing
 returning id into v_draft;
 if v_draft is null then
  select d.id into v_draft from public.crm_customer_success_drafts d
  where d.account_id=p_account and d.signal_key=p_key and d.month_bucket=v_bucket;
 else v_created:=true;
 end if;
 return jsonb_build_object('draft_id',v_draft,'created',v_created,'month_bucket',v_bucket);
end $$;
revoke all on function public.crm_capture_customer_success_draft(uuid,uuid,text,text,text,text)
 from public,anon,authenticated;
grant execute on function public.crm_capture_customer_success_draft(uuid,uuid,text,text,text,text)
 to service_role;

create or replace function public.crm_archive_customer_success_draft(
 p_account uuid,p_actor uuid,p_draft uuid
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_updated uuid;
begin
 if not codezero_private.is_platform_staff(p_actor)
 or not exists(select 1 from public.profiles where id=p_actor and role='owner')
 then raise exception 'FORBIDDEN'; end if;
 update public.crm_customer_success_drafts
 set status='archived',archived_by=p_actor,archived_at=now()
 where id=p_draft and account_id=p_account and status='draft'
 returning id into v_updated;
 if v_updated is null then raise exception 'DRAFT_NOT_FOUND_OR_ARCHIVED'; end if;
 return jsonb_build_object('archived',true,'draft_id',v_updated);
end $$;
revoke all on function public.crm_archive_customer_success_draft(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.crm_archive_customer_success_draft(uuid,uuid,uuid)
 to service_role;

commit;
