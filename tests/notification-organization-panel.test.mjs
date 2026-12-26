import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('organization admin is established server-side from the signed-in user, never browser claims',()=>{
 const src=read('lib/notification-org-server.ts');
 assert.match(src,/notificationEmailSandboxEnabled/);
 assert.match(src,/workspaceUser\(\)/);
 assert.match(src,/session\.user\.id/);
 assert.match(src,/canManageNotificationOrganization\(membership\.data,organization\.data\)/);
 assert.match(src,/validNotificationOrganization\(organizationId\)/);
});
test('template mutations require local sandbox, origin, verified owner scope and rate limiting',()=>{
 const src=read('app/api/notifications/organization/[organizationId]/templates/route.ts');
 assert.match(src,/notificationEmailSandboxEnabled/);
 assert.match(src,/trustedWorkspaceMutation/);
 assert.match(src,/supportSession/);
 assert.match(src,/notificationOrganizationAdminContext/);
 assert.match(src,/consumeRateLimit/);
 assert.match(src,/boundedForm\(req,4096\)/);
 assert.match(src,/validateNotificationTemplate/);
 assert.match(src,/organization_id:organizationId/);
 assert.match(src,/updated_by:context\.session\.user\.id/);
});
test('audit history is fetched only through tenant-scoped job identifiers, never globally',()=>{
 const page=read('app/notifications/organization/[organizationId]/page.tsx');
 const list=read('app/notifications/organizations/page.tsx');
 assert.match(page,/\.eq\('organization_id',organizationId\)/);
 assert.match(page,/const jobIds=\(deliveries\.data\?\?\[\]\)/);
 assert.match(page,/\.in\('job_id',jobIds\)/);
 assert.match(page,/notification_email_events/);
 assert.doesNotMatch(page,/select\('[^']*email/);
 assert.match(list,/\.eq\('user_id',session\.user\.id\)/);
 assert.match(list,/\.in\('role',\['owner','admin'\]\)/);
});
test('draft preserves durable schedule, event audit, tenant isolated tables and guarded transitions',()=>{
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(sql,/scheduled_for timestamptz not null default now\(\)/);
 assert.match(sql,/organization_id uuid references public\.organizations/);
 assert.match(sql,/create table if not exists public\.notification_email_templates/);
 assert.match(sql,/create table if not exists public\.notification_email_events/);
 assert.match(sql,/for update skip locked/);
 assert.match(sql,/finish_notification_email_attempt/);
 assert.match(sql,/q\.status='sending' and q\.attempts=p_attempt/);
 assert.match(sql,/grant execute on function public\.claim_notification_email_batch/);
 assert.doesNotMatch(sql,/security definer/i);
});

test('tenant-scoped panel includes read-only queue diagnosis without modifying jobs',()=>{
 const page=read('app/notifications/organization/[organizationId]/page.tsx');
 const health=read('lib/notification-email-health.mjs');
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(page,/summarizeNotificationEmailHealth/);
 assert.match(page,/diagnoseNotificationEmailJob\(row,now\)/);
 assert.match(page,/\.eq\('organization_id',organizationId\)/);
 assert.match(page,/locked_at,created_at/);
 assert.match(page,/No representa toda la cola/);
 assert.match(health,/const LEASE_MS=15\*60\*1000/);
 assert.match(sql,/locked_at<now\(\)-interval '15 minutes'/);
 assert.doesNotMatch(page,/\.update\(/);
 assert.doesNotMatch(page,/\.delete\(/);
});
