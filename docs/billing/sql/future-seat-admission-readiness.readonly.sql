-- GARCILOGA BILLING F4. Read-only integration probe; no DDL/DML/PII.
-- Run on each existing environment without changing it. Source inspection
-- cannot prove transactional correctness, only discover integration gaps.
with function_bodies as (
 select p.proname,pg_get_functiondef(p.oid) as body
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in
 ('company_seat_usage','create_company_invitation',
  'create_workspace_invitation','accept_workspace_invitation',
  'billing_future_seat_capacity')
),
checks(label,passed) as (
 values
 ('usage_counts_active_members',exists (
  select 1 from function_bodies where proname='company_seat_usage'
  and body ilike '%organization_memberships%' and body ilike '%and active%')),
 ('usage_counts_pending_invitations',exists (
  select 1 from function_bodies where proname='company_seat_usage'
  and body ilike '%organization_invitations%' and body ilike '%accepted_at is null%'
  and body ilike '%revoked_at is null%' and body ilike '%expires_at>now()%')),
 ('company_invites_lock_organization',exists (
  select 1 from function_bodies where proname='create_company_invitation'
  and body ilike '%organizations%' and body ilike '%for update%')),
 ('company_invites_check_occupied_capacity',exists (
  select 1 from function_bodies where proname='create_company_invitation'
  and body ilike '%company_seat_usage%' and body ilike '%seat_limit%')),
 ('workspace_invites_delegate_company_path',exists (
  select 1 from function_bodies where proname='create_workspace_invitation'
  and body ilike '%create_company_invitation%')),
 ('accept_invites_lock_and_check_capacity',exists (
  select 1 from function_bodies where proname='accept_workspace_invitation'
  and body ilike '%for update%' and body ilike '%company_seat_usage%')),
 ('billing_future_capacity_rpc_present',exists (
  select 1 from function_bodies where proname='billing_future_seat_capacity')),
 ('company_invites_check_future_capacity',exists (
  select 1 from function_bodies where proname='create_company_invitation'
  and body ilike '%billing_future_seat_capacity%')),
 ('accept_invites_check_future_capacity',exists (
  select 1 from function_bodies where proname='accept_workspace_invitation'
  and body ilike '%billing_future_seat_capacity%'))
)
select label,passed from checks order by label;