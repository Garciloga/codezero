import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
export const read = (path) => readFileSync(new URL(path, root), "utf8");
const migrations = "supabase/migrations/";
const commercial = read(migrations + "20261107090000_commercial_modules_entitlements.sql");
const internal = read(migrations + "20261108130000_platform_internal_owner_unrestricted.sql");
const crm = read(migrations + "20261021120000_operations_crm_seats_retention_beta.sql");
const org = read(migrations + "20261007170319_production_workspace_activation.sql");
const notifications = read(migrations + "20261022120000_integrations_notifications.sql");

function definition(source, start) {
  const offset = source.toLowerCase().indexOf(start.toLowerCase());
  if (offset < 0) throw new Error(`Missing dependency: ${start}`);
  const rest = source.slice(offset);
  const body = start.startsWith("create table") ? null : /\bas\s+(\$(?:function)?\$)/i.exec(rest);
  const closing = start.startsWith("create table") ? "\n);" : body ? body[1] + ";" : null;
  const closeAt = closing ? rest.indexOf(closing, body ? body.index + body[0].length : 0) : -1;
  const end = closeAt < 0 ? 0 : closeAt + closing.length;
  if (end < 4) throw new Error(`Incomplete dependency: ${start}`);
  return rest.slice(0, end);
}

export const bootstrap = [
  "create role anon; create role authenticated; create role service_role; create schema auth; create schema codezero_private;",
  "create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);",
  "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;",
  "grant usage on schema auth, codezero_private to authenticated;",
  "create table public.profiles(id uuid primary key, status text not null, role text not null);",
  definition(org, "create table public.organizations"),
  definition(org, "create table public.organization_memberships"),
  definition(crm, "create table public.crm_accounts"),
  "alter table public.crm_accounts enable row level security; revoke all on public.crm_accounts from public, anon, authenticated;",
  definition(commercial, "create table public.commercial_modules"),
  definition(commercial, "create table public.organization_module_entitlements"),
  definition(commercial, "create table public.organization_module_seats"),
  "create table public.platform_internal_organizations(organization_id uuid primary key, internal_key text, enabled boolean, platform_owner_id uuid);",
  definition(commercial, "create function codezero_private.commercial_audit_immutable"),
  definition(commercial, "create function codezero_private.commercial_member"),
  definition(commercial, "create function codezero_private.commercial_admin"),
  definition(internal, "create or replace function codezero_private.platform_internal_org"),
  definition(internal, "create or replace function codezero_private.org_module_access"),
  "create table public.notice_preferences(user_id uuid primary key references public.profiles(id) on delete cascade, disabled_types text[] not null default '{}');",
  "create table public.user_inbox_notifications(id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade, dedupe_key text not null, category text not null, title text not null, href text not null, created_at timestamptz not null default now(), unique(user_id,dedupe_key));",
  "alter table public.user_inbox_notifications enable row level security; grant select on public.user_inbox_notifications to authenticated; create policy user_inbox_notifications_own on public.user_inbox_notifications for select to authenticated using (user_id=(select auth.uid()));",
  definition(notifications, "create function public.notify_in_app"),
  ...Array.from({ length: 6 }, (_, index) =>
    `insert into auth.users(id) values ('20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}');`),
].join("\n");

export const setupPaths = [
  "tests/sql/service360-workforce-source.sql",
  "supabase/migrations/034_add_api_rate_limits.sql",
  "supabase/migrations/20261202233422_service360_foundation.sql",
  "supabase/migrations/20261203001103_service360_external_channel.sql",
  "supabase/migrations/20261203001813_service360_external_deliveries.sql",
  "supabase/migrations/20261203011234_service360_whatsapp.sql",
  "supabase/migrations/20261203013019_service360_resend.sql",
  "supabase/migrations/20261203061250_service360_web_channels.sql",
  "supabase/migrations/20261203062831_service360_customer_directory.sql",
  "supabase/migrations/20261203072258_service360_customer_follow_up.sql",
  "supabase/migrations/20261203080115_service360_ticket_routing.sql",
  "supabase/migrations/20261203082558_service360_quality_reviews.sql",
  "supabase/migrations/20261203082603_service360_routing_eligibility.sql",
  "supabase/migrations/20261203125958_service360_workforce_availability.sql",
  "supabase/migrations/20261203140500_service360_time_off_availability.sql",
  "supabase/migrations/20261203162500_service360_response_metrics.sql",
  "supabase/migrations/20261203173446_service360_customer_portal.sql",
  "supabase/migrations/20261203174000_service360_response_comparison.sql",
  "supabase/migrations/20261203192923_service360_portal_brand.sql",
  "supabase/migrations/20261203193500_service360_metrics_history.sql",
  "supabase/migrations/20261203212406_service360_portal_knowledge.sql",
  "supabase/migrations/20261203212900_service360_sla_metrics.sql",
  "supabase/migrations/20261203213437_service360_portal_article_search.sql",
  "supabase/migrations/20261203214000_service360_sla_alerts.sql",
  "supabase/migrations/20261203225259_service360_portal_documents.sql",
  "supabase/migrations/20261203230000_service360_sla_escalation.sql",
  "supabase/migrations/20261204025427_service360_training_assignments.sql",
  "supabase/migrations/20261204030000_service360_automation.sql",
  "supabase/migrations/20261204130059_service360_web_brand_theme.sql",
  "supabase/migrations/20261204131000_service360_sla_automation.sql",
  "supabase/migrations/20261204140557_service360_workforce_demand.sql",
  "supabase/migrations/20261204140600_service360_quality_approval.sql",
  "supabase/migrations/20261204140830_service360_contract_catalog.sql",
  "supabase/migrations/20261204140929_service360_staff_knowledge.sql",
  "supabase/migrations/20261204141116_service360_ticket_category.sql",
  "supabase/migrations/20261204142000_service360_calls.sql",
  "supabase/migrations/20261204142100_service360_twilio.sql",
  "supabase/migrations/20261204142330_service360_ticket_duplicates.sql",
  "supabase/migrations/20261204142455_service360_customer_portal_status.sql",
  "supabase/migrations/20261204143000_service360_csat.sql",
  "supabase/migrations/20261204144000_service360_sla_reminders.sql",
  "supabase/migrations/20261204145000_service360_duplicate_suggestions.sql",
  "supabase/migrations/20261204150000_service360_sla_calendar.sql",
  "supabase/migrations/20261204151500_service360_sla_closures.sql",
  "supabase/migrations/20261204152500_service360_sla_date_overrides.sql",
  "supabase/migrations/20261204154000_service360_quality_weights.sql",
  "supabase/migrations/20261204155500_service360_quality_criteria.sql",
  "supabase/migrations/20261204170000_service360_web_widget.sql",
  "supabase/migrations/20261204171000_service360_license.sql",
  "supabase/migrations/20261204172000_service360_license_enforcement.sql",
  "supabase/migrations/20261204173000_service360_notifications.sql",
  "supabase/migrations/20261204174000_service360_sla_notifications.sql",
];

export const testPaths = [
  "tests/sql/service360-isolation.sql",
  "tests/sql/service360-external-ingress.sql",
  "tests/sql/service360-external-deliveries.sql",
  "tests/sql/service360-whatsapp.sql",
  "tests/sql/service360-resend.sql",
  "tests/sql/service360-web.sql",
  "tests/sql/service360-web-widget.sql",
  "tests/sql/service360-license.sql",
  "tests/sql/service360-license-enforcement.sql",
  "tests/sql/service360-notifications.sql",
  "tests/sql/service360-sla-notifications.sql",
  "tests/sql/service360-customer-portal.sql",
  "tests/sql/service360-csat.sql",
  "tests/sql/service360-calls.sql",
  "tests/sql/service360-twilio.sql",
  "tests/sql/service360-nara-evidence.sql",
  "tests/sql/service360-customers.sql",
  "tests/sql/service360-customer-follow-up.sql",
  "tests/sql/service360-routing.sql",
  "tests/sql/service360-quality-reviews.sql",
  "tests/sql/service360-routing-eligibility.sql",
  "tests/sql/service360-workforce-availability.sql",
  "tests/sql/service360-time-off-availability.sql",
  "tests/sql/service360-response-metrics.sql",
  "tests/sql/service360-sla-metrics.sql",
  "tests/sql/service360-sla-calendar.sql",
  "tests/sql/service360-sla-closures.sql",
  "tests/sql/service360-sla-date-overrides.sql",
  "tests/sql/service360-sla-alerts.sql",
  "tests/sql/service360-sla-escalation.sql",
  "tests/sql/service360-automation.sql",
  "tests/sql/service360-sla-automation.sql",
  "tests/sql/service360-sla-reminders.sql",
];
